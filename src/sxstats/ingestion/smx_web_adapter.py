"""Real AMA Supercross scraper for supermotocross.com + results.supermotocross.com (LiveTime).

Covers all 17-round seasons from 2023 onward with official results, Holeshot badges,
per-round teams/OEMs, starting lineups/gate picks, lap-by-lap times, running positions,
and (for 2025+) full LiveTime S1..S8 sector/segment splits.
"""

from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import pandas as pd
from bs4 import BeautifulSoup

from sxstats.config import (
    EXPORTS_DIR,
    OVERRIDES_DIR,
    PARQUET_DIR,
    PARSER_VERSION,
    default_points_table,
)
from sxstats.db import read_parquet_table, write_parquet_table
from sxstats.ingestion.http_client import PoliteHTTPClient
from sxstats.ingestion.normalizer import (
    make_event_id,
    make_session_id,
    normalize_oem,
    normalize_status,
    normalize_text,
    parse_time_to_ms,
    resolve_rider_id,
)
from sxstats.ingestion.overrides import load_alias_map
from sxstats.ingestion.qa import tag_lap_flags, validate_session_data
from sxstats.ingestion.standings_engine import compute_standings, points_for_position

SMX_BASE = "https://www.supermotocross.com"
LT_BASE = "https://results.supermotocross.com"
LT_EVENTS_URL = f"{LT_BASE}/events/"

_OUTDOOR_OR_PLAYOFF_TOKENS = (
    "national",
    "hangtown",
    "redbud",
    "red-bud",
    "southwick",
    "wick-338",
    "spring-creek",
    "washougal",
    "unadilla",
    "budds-creek",
    "ironman",
    "fox-raceway",
    "thunder-valley",
    "high-point",
    "smx-playoff",
    "smx-final",
    "smx-world",
    "monster-energy-smx",
)

_ORDINAL_RE = re.compile(r"^(\d{1,2})(?:st|nd|rd|th)$", re.IGNORECASE)
_BEST_LAP_RE = re.compile(r"(\d{1,2}:\d{2}\.\d{1,3}|\d{1,2}\.\d{1,3})\s*(?:\((\d{1,2})\))?")
_LAP_IDX_RE = re.compile(r"^(\d{1,2})\)$")
_SECTOR_TOKEN_RE = re.compile(r"S(\d+)\s*:\s*(\d{1,2}:\d{2}\.\d{1,3}|\d{1,2}\.\d{1,3}|---+)")
_LT_EVENT_ID_RE = re.compile(r"event_files/\d+/(\d+)/|view_event&(?:amp;)?id=(\d+)")
_RACE_RESULT_ID_RE = re.compile(r"view_race_result&(?:amp;)?id=(\d+)")

# Known 2023-2026 city/state normalizer hints for matching LiveTime events reliably
_SLUG_SYNONYMS = {
    "anaheim-i": "anaheim-1",
    "anaheim-ii": "anaheim-2",
    "st-louis": "st-louis",
    "daytona": "daytona-beach",
    "east-rutherford": "east-rutherford",
    "salt-lake-city": "salt-lake-city",
}


def _norm_city_key(text: str) -> str:
    low = normalize_text(text).lower().replace(".", "").replace(",", " ")
    low = re.sub(r"\s+", "-", low.strip())
    low = low.replace("-ii", "-2").replace("-i-", "-1-").replace("anaheim-i", "anaheim-1")
    if low == "daytona":
        low = "daytona-beach"
    return _SLUG_SYNONYMS.get(low, low)


def _parse_date_to_iso(raw_date: str) -> str:
    cleaned = normalize_text(raw_date)
    for fmt in ("%b %d, %Y", "%B %d, %Y", "%Y-%m-%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(cleaned, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return ""


def fetch_livetime_events_index(client: PoliteHTTPClient) -> dict[tuple[int, str], dict[str, Any]]:
    """Map (season, normalized_city_slug) -> {lt_event_id, event_date, city_name} for 2025+."""
    mapping: dict[tuple[int, str], dict[str, Any]] = {}
    try:
        asset = client.fetch(LT_EVENTS_URL)
    except Exception:
        return mapping
    soup = BeautifulSoup(asset.content, "lxml")
    for tr in soup.find_all("tr"):
        a = tr.find("a", href=True)
        if not a or "view_event" not in a["href"]:
            continue
        cols = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
        if len(cols) < 2:
            continue
        name = cols[0]
        if any(k in name.lower() for k in ("national", "playoff", "final", "classic", "wick")):
            continue
        iso = _parse_date_to_iso(cols[1])
        if not iso:
            continue
        season = int(iso[:4])
        m = re.search(r"id=(\d+)", a["href"])
        if not m:
            continue
        key = (season, _norm_city_key(name))
        mapping[key] = {
            "lt_event_id": m.group(1),
            "event_date": iso,
            "city_name": name,
        }
    return mapping


def discover_sx_events(
    client: PoliteHTTPClient,
    seasons: list[int],
    lt_index: dict[tuple[int, str], dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Discover real 17-round AMA Supercross events from supermotocross.com/results/{year}/."""
    events: list[dict[str, Any]] = []
    lt_map = lt_index if lt_index is not None else fetch_livetime_events_index(client)

    for yr in sorted({int(y) for y in seasons}):
        index_url = f"{SMX_BASE}/results/{yr}/"
        try:
            asset = client.fetch(index_url)
        except Exception:
            continue
        soup = BeautifulSoup(asset.content, "lxml")
        # supermotocross.com lists rounds in reverse chronological order (R17..R1)
        ordered_urls: list[tuple[str, str]] = []
        seen_urls: set[str] = set()
        for a in soup.find_all("a", href=True):
            href = urljoin(index_url, a["href"])
            if f"/results/{yr}/" not in href or "#" in href or href.rstrip("/").count("/") != 5:
                continue
            low = href.lower()
            if any(tok in low for tok in _OUTDOOR_OR_PLAYOFF_TOKENS):
                continue
            if href in seen_urls:
                continue
            seen_urls.add(href)
            label = normalize_text(a.get_text(" ", strip=True))
            # Extract clean city label from anchor or slug
            slug = href.rstrip("/").rsplit("/", 1)[-1]
            if not label or label.lower() in {"view results", "results"}:
                label = slug.replace("-", " ").title()
            ordered_urls.append((label, href))

        # Reverse so Anaheim 1 = Round 1, Salt Lake City = Round 17
        ordered_urls.reverse()
        for rnd, (label, href) in enumerate(ordered_urls, start=1):
            slug = href.rstrip("/").rsplit("/", 1)[-1]
            lt_info = lt_map.get((yr, _norm_city_key(slug))) or lt_map.get((yr, _norm_city_key(label)))
            ev_date = lt_info["event_date"] if lt_info else f"{yr}-01-01"
            # Clean trailing date/label clutter if present
            city_name = lt_info["city_name"] if lt_info else slug.replace("-", " ").title()
            ev_id = make_event_id(yr, "SX", rnd)
            events.append(
                {
                    "event_id": ev_id,
                    "season": yr,
                    "series": "SX",
                    "round_number": rnd,
                    "event_name": f"{yr} {city_name}",
                    "event_date": ev_date,
                    "venue": "",
                    "city_state": city_name,
                    "format_type": "standard_sx",
                    "points_multiplier": 1.0,
                    "roof_type": "",
                    "dirt_notes": "",
                    "weather_summary": "",
                    "is_synthetic": False,
                    "index_url": href,
                    "slug": slug,
                    "lt_event_id": lt_info["lt_event_id"] if lt_info else "",
                }
            )
    return events


def _classify_session_link(url: str) -> tuple[str, str, bool, int] | None:
    """Map a supermotocross.com session URL to (race_class, session_type, is_points_paying, order)."""
    slug = url.rstrip("/").rsplit("/", 1)[-1].lower()
    if any(skip in slug for skip in ("smx-next", "ktm-jr", "futures", "supermini", "entries", "pre-entries", "standings", "lineup")):
        return None
    if slug in {"450-main-event", "450-main"}:
        return ("450", "main_event", True, 10)
    if slug in {"250-main-event", "250-main"}:
        return ("250", "main_event", True, 11)
    if "250" in slug and "showdown" in slug:
        return ("250", "main_event", True, 11)
    if slug in {"450-race-1", "450-main-event-1", "450-main-1"}:
        return ("450", "tc_race_1", False, 7)
    if slug in {"450-race-2", "450-main-event-2", "450-main-2"}:
        return ("450", "tc_race_2", False, 8)
    if slug in {"450-race-3", "450-main-event-3", "450-main-3"}:
        return ("450", "tc_race_3", False, 9)
    if slug in {"250-race-1", "250-main-event-1", "250-main-1"}:
        return ("250", "tc_race_1", False, 12)
    if slug in {"250-race-2", "250-main-event-2", "250-main-2"}:
        return ("250", "tc_race_2", False, 13)
    if slug in {"250-race-3", "250-main-event-3", "250-main-3"}:
        return ("250", "tc_race_3", False, 14)
    if slug == "450-heat-1":
        return ("450", "heat_1", False, 3)
    if slug == "450-heat-2":
        return ("450", "heat_2", False, 4)
    if slug == "450-lcq":
        return ("450", "lcq", False, 5)
    if slug == "250-heat-1" or slug == "250-west-heat":
        return ("250", "heat_1", False, 15)
    if slug == "250-heat-2" or slug == "250-east-heat":
        return ("250", "heat_2", False, 16)
    if slug == "250-lcq":
        return ("250", "lcq", False, 17)
    if "/combined/450" in url.lower():
        return ("450", "combined_qualifying", False, 1)
    if "/combined/250" in url.lower():
        return ("250", "combined_qualifying", False, 2)
    if "/overall/450" in url.lower():
        return ("450", "tc_overall", True, 10)
    if "/overall/250" in url.lower():
        return ("250", "tc_overall", True, 11)
    return None


def _parse_smx_results_table(
    soup: BeautifulSoup,
    session_id: str,
    event_id: str,
    season: int,
    division: str,
    is_points_paying: bool,
    alias_map: dict[str, str],
    division_by_rider: dict[str, str] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, dict[str, str]]]:
    """Parse the primary classification table (.smx-race-row) from a session page."""
    results: list[dict[str, Any]] = []
    rider_extras: dict[str, dict[str, str]] = {}
    pts_table = default_points_table("SX", season)

    t0 = soup.find("table")
    if not t0:
        return results, rider_extras

    header_cells = [normalize_text(th.get_text(" ", strip=True)).lower() for th in t0.find_all("tr")[0].find_all(["th", "td"])]
    is_combined = "best" in " ".join(header_cells) and "laps" not in " ".join(header_cells)
    is_overall = "result" in header_cells and "laps" not in header_cells

    for tr in t0.find_all("tr")[1:]:
        tds = tr.find_all(["td", "th"])
        if len(tds) < 4:
            continue
        pos_txt = normalize_text(tds[0].get_text(" ", strip=True))
        if not pos_txt.isdigit():
            continue
        pos = int(pos_txt)
        bike_num = normalize_text(tds[1].get_text(" ", strip=True))

        # Extract clean rider name, hometown, and official Holeshot badge
        rider_td = tds[2]
        name_el = rider_td.select_one(".smx-rider-name")
        home_el = rider_td.select_one(".smx-rider-hometown")
        hs_el = rider_td.select_one(".smx-holeshot-badge")
        if name_el:
            rider_name = normalize_text(name_el.get_text(" ", strip=True))
        else:
            rider_name = normalize_text(rider_td.get_text(" ", strip=True))
        hometown = normalize_text(home_el.get_text(" ", strip=True)) if home_el else ""
        is_hs = hs_el is not None

        mfr_td = tds[3]
        img = mfr_td.find("img", alt=True)
        mfr_txt = img["alt"] if img and img["alt"] else mfr_td.get_text(" ", strip=True)
        oem = normalize_oem(mfr_txt)

        rider_id, _ = resolve_rider_id(rider_name, alias_map=alias_map)
        eff_div = division_by_rider.get(rider_id, division) if division_by_rider else division

        laps_done = 0
        total_ms: int | None = None
        interval_ms: int | None = None
        best_ms: int | None = None
        best_num: int | None = None
        team = ""
        status = "FIN"

        if is_combined:
            # Combined qualifying tables omit laps/total race time
            best_txt = normalize_text(tds[4].get_text(" ", strip=True)) if len(tds) > 4 else ""
            bm = _BEST_LAP_RE.search(best_txt)
            if bm:
                best_ms = parse_time_to_ms(bm.group(1))
                best_num = int(bm.group(2)) if bm.group(2) else None
            team = normalize_text(tds[-1].get_text(" ", strip=True)) if len(tds) >= 6 else ""
        elif is_overall:
            # Triple Crown Overall table: [Pos, #, Rider, Mfr, Result (e.g. 4-2-3), Team]
            score_txt = normalize_text(tds[4].get_text(" ", strip=True)) if len(tds) > 4 else ""
            team = normalize_text(tds[5].get_text(" ", strip=True)) if len(tds) > 5 else ""
            status = normalize_status(score_txt, laps_completed=1)
        else:
            laps_txt = normalize_text(tds[4].get_text(" ", strip=True)) if len(tds) > 4 else "0"
            laps_done = int(laps_txt) if laps_txt.isdigit() else 0
            time_txt = normalize_text(tds[5].get_text(" ", strip=True)) if len(tds) > 5 else ""
            int_txt = normalize_text(tds[6].get_text(" ", strip=True)) if len(tds) > 6 else ""
            best_txt = normalize_text(tds[7].get_text(" ", strip=True)) if len(tds) > 7 else ""
            team = normalize_text(tds[8].get_text(" ", strip=True)) if len(tds) > 8 else ""

            status = normalize_status(f"{time_txt} {int_txt}", laps_completed=laps_done)
            total_ms = parse_time_to_ms(time_txt)
            interval_ms = 0 if pos == 1 else parse_time_to_ms(int_txt)
            bm = _BEST_LAP_RE.search(best_txt)
            if bm:
                best_ms = parse_time_to_ms(bm.group(1))
                best_num = int(bm.group(2)) if bm.group(2) else None

        rider_extras[rider_id] = {
            "rider_name": rider_name,
            "hometown": hometown,
            "bike_number": bike_num,
            "oem": oem,
            "team": team,
        }

        pts = (
            points_for_position(pos, pts_table, multiplier=1.0, status=status)
            if is_points_paying
            else 0
        )
        results.append(
            {
                "session_id": session_id,
                "event_id": event_id,
                "season": season,
                "series": "SX",
                "championship_division": eff_div,
                "rider_id": rider_id,
                "rider_name": rider_name,
                "position": pos,
                "bike_number": bike_num,
                "oem": oem,
                "team": team,
                "status": status,
                "laps_completed": laps_done,
                "total_time_ms": total_ms,
                "gap_leader_ms": None,
                "interval_ms": interval_ms,
                "best_lap_ms": best_ms,
                "best_lap_num": best_num,
                "avg_lap_ms": None,
                "points_earned": pts,
                "holeshot": is_hs,
                "holeshot_source": "official" if is_hs else "unknown",
                "penalty_note": "",
                "has_manual_override": False,
                "is_synthetic": False,
            }
        )

    # Compute gap_leader_ms cleanly from P1 total time when finishing on lead lap
    if results and not is_combined and not is_overall:
        leader_laps = results[0]["laps_completed"]
        leader_total = results[0]["total_time_ms"]
        for r in results:
            if r["position"] == 1:
                r["gap_leader_ms"] = 0
            elif r["status"] == "FIN" and r["laps_completed"] == leader_laps and leader_total and r["total_time_ms"]:
                r["gap_leader_ms"] = int(r["total_time_ms"] - leader_total)
    return results, rider_extras


def _parse_smx_laps_and_chart(
    soup: BeautifulSoup,
    session_id: str,
    event_id: str,
    season: int,
    num_to_rider_id: dict[str, str],
    alias_map: dict[str, str],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, int]]:
    """Parse per-rider individual lap times (.smx-rider-laps-col) + running positions."""
    laps_rows: list[dict[str, Any]] = []
    chart_rows: list[dict[str, Any]] = []
    avg_by_rider: dict[str, int] = {}

    # 1. Compute avg lap from the Detailed Lap Times matrix table if present
    for table in reversed(soup.find_all("table")):
        trs = table.find_all("tr")
        if not trs:
            continue
        hdr = [normalize_text(x.get_text(" ", strip=True)).lower() for x in trs[0].find_all(["th", "td"])]
        if len(hdr) >= 5 and hdr[0] == "#" and "avg" in hdr:
            for tr in trs[1:]:
                tds = [normalize_text(x.get_text(" ", strip=True)) for x in tr.find_all(["td", "th"])]
                if len(tds) >= 4:
                    rid = num_to_rider_id.get(tds[0]) or resolve_rider_id(tds[1], alias_map)[0]
                    avg_ms = parse_time_to_ms(tds[2])
                    if avg_ms:
                        avg_by_rider[rid] = avg_ms
            break

    # 2. Parse .smx-rider-laps-col blocks for exact lap time + official end-of-lap pos
    cols = soup.select(".smx-rider-laps-col")
    cumulative: dict[str, list[tuple[int, int]]] = {}
    has_official_pos = False

    for col in cols:
        header_txt = normalize_text(
            (col.find(["div", "h4", "h5", "p", "span"]) or col).get_text(" ", strip=True)
        )
        hm = re.search(r"#(\d{1,3}[A-Za-z]?)\s+([A-Za-z'\-\.\s]+)", header_txt)
        if not hm:
            continue
        bnum = hm.group(1)
        rid = num_to_rider_id.get(bnum)
        if not rid:
            rid, _ = resolve_rider_id(hm.group(2), alias_map=alias_map)
        table = col.find("table")
        if not table:
            continue
        running_ms = 0
        rider_cum: list[tuple[int, int]] = []
        for tr in table.find_all("tr"):
            tds = [normalize_text(x.get_text(" ", strip=True)) for x in tr.find_all(["td", "th"])]
            if len(tds) < 2:
                continue
            lm = _LAP_IDX_RE.match(tds[0])
            if not lm:
                continue
            lap_num = int(lm.group(1))
            if lap_num <= 0:
                continue
            lap_ms = parse_time_to_ms(tds[1])
            if not lap_ms or lap_ms <= 0:
                continue
            running_ms += lap_ms
            rider_cum.append((lap_num, running_ms))
            pos_val: int | None = None
            if len(tds) >= 3:
                om = _ORDINAL_RE.match(tds[2])
                if om:
                    pos_val = int(om.group(1))
                    has_official_pos = True

            laps_rows.append(
                {
                    "session_id": session_id,
                    "event_id": event_id,
                    "season": season,
                    "rider_id": rid,
                    "lap_number": lap_num,
                    "lap_time_ms": lap_ms,
                    "is_start_lap": lap_num == 1,
                    "is_outlier": False,
                    "lap_rank_in_session": None,
                    "position_end_of_lap": pos_val,
                    "is_synthetic": False,
                }
            )
            if pos_val is not None:
                chart_rows.append(
                    {
                        "session_id": session_id,
                        "event_id": event_id,
                        "season": season,
                        "rider_id": rid,
                        "lap_number": lap_num,
                        "position": pos_val,
                        "pos_change_from_prev": 0,
                        "is_synthetic": False,
                    }
                )
        cumulative[rid] = rider_cum

    # Fallback: build lap chart from cumulative race elapsed time when official ordinals are absent (2023-2024)
    if not has_official_pos and cumulative:
        max_lap = max((pairs[-1][0] for pairs in cumulative.values() if pairs), default=0)
        cum_lookup = {rid: dict(pairs) for rid, pairs in cumulative.items()}
        for lap in range(1, max_lap + 1):
            contenders = [(rid, cum_lookup[rid][lap]) for rid in cum_lookup if lap in cum_lookup[rid]]
            contenders.sort(key=lambda x: x[1])
            for pos, (rid, _elapsed) in enumerate(contenders, start=1):
                chart_rows.append(
                    {
                        "session_id": session_id,
                        "event_id": event_id,
                        "season": season,
                        "rider_id": rid,
                        "lap_number": lap,
                        "position": pos,
                        "pos_change_from_prev": 0,
                        "is_synthetic": False,
                    }
                )

    if chart_rows:
        lc_df = pd.DataFrame(chart_rows).drop_duplicates(["session_id", "rider_id", "lap_number"]).sort_values(["rider_id", "lap_number"])
        lc_df["pos_change_from_prev"] = (
            lc_df.groupby(["session_id", "rider_id"])["position"].shift(1) - lc_df["position"]
        ).fillna(0).astype(int)
        chart_rows = lc_df.to_dict("records")
        pos_map = {(r["rider_id"], r["lap_number"]): r["position"] for r in chart_rows}
        for lr in laps_rows:
            if lr["position_end_of_lap"] is None:
                lr["position_end_of_lap"] = pos_map.get((lr["rider_id"], lr["lap_number"]))

    return laps_rows, chart_rows, avg_by_rider


def _parse_smx_lineup(
    soup: BeautifulSoup,
    session_id: str,
    season: int,
    alias_map: dict[str, str],
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    t0 = soup.find("table")
    if not t0:
        return rows
    for tr in t0.find_all("tr")[1:]:
        tds = tr.find_all(["td", "th"])
        if len(tds) < 4:
            continue
        gate_txt = normalize_text(tds[0].get_text(" ", strip=True))
        if not gate_txt.isdigit():
            continue
        gate = int(gate_txt)
        bike_num = normalize_text(tds[1].get_text(" ", strip=True))
        name_el = tds[2].select_one(".smx-rider-name")
        rname = normalize_text(name_el.get_text(" ", strip=True) if name_el else tds[2].get_text(" ", strip=True))
        rid, _ = resolve_rider_id(rname, alias_map=alias_map)
        img = tds[3].find("img", alt=True)
        oem = normalize_oem(img["alt"] if img and img["alt"] else tds[3].get_text(" ", strip=True))
        team = normalize_text(tds[5].get_text(" ", strip=True)) if len(tds) > 5 else ""
        rows.append(
            {
                "session_id": session_id,
                "season": season,
                "rider_id": rid,
                "gate_pick": gate,
                "qualifying_position": gate,
                "bike_number": bike_num,
                "oem": oem,
                "team": team,
            }
        )
    return rows


def _parse_livetime_sectors(
    client: PoliteHTTPClient,
    lt_event_id: str,
    event_id: str,
    season: int,
    target_sessions: dict[tuple[str, str], str],
    alias_map: dict[str, str],
) -> tuple[list[dict[str, Any]], int]:
    """Fetch LiveTime view_event -> view_race_result pages and parse S1..Sn sectors."""
    seg_rows: list[dict[str, Any]] = []
    fetched = 0
    if not lt_event_id:
        return seg_rows, fetched

    try:
        ev_asset = client.fetch(f"{LT_BASE}/results/?p=view_event&id={lt_event_id}")
    except Exception:
        return seg_rows, fetched

    ev_soup = BeautifulSoup(ev_asset.content, "lxml")
    race_links: list[tuple[str, str]] = []
    for a in ev_soup.find_all("a", href=True):
        href = a["href"]
        if "view_race_result" not in href:
            continue
        label = normalize_text(a.get_text(" ", strip=True)).lower()
        rm = _RACE_RESULT_ID_RE.search(href)
        if not rm:
            continue
        rclass = "450" if "450" in label else ("250" if "250" in label else "")
        stype = ""
        if "main event" in label:
            stype = "main_event"
        elif "race 1" in label:
            stype = "tc_race_1"
        elif "race 2" in label:
            stype = "tc_race_2"
        elif "race 3" in label:
            stype = "tc_race_3"
        if rclass and stype and (rclass, stype) in target_sessions:
            race_links.append((target_sessions[(rclass, stype)], rm.group(1)))

    seen_sids: set[str] = set()
    for session_id, lt_race_id in race_links:
        if session_id in seen_sids:
            continue
        seen_sids.add(session_id)
        try:
            rr_asset = client.fetch(f"{LT_BASE}/results/?p=view_race_result&id={lt_race_id}")
            fetched += 1
        except Exception:
            continue
        rs = BeautifulSoup(rr_asset.content, "lxml")
        t0 = rs.find("table")
        if not t0:
            continue
        for tr in t0.find_all("tr", class_="driver_details_link"):
            driver_id = tr.get("data-driver-id")
            if not driver_id:
                continue
            tds = tr.find_all("td")
            if len(tds) < 4:
                continue
            rname = normalize_text(tds[3].get_text(" ", strip=True))
            rid, _ = resolve_rider_id(rname, alias_map=alias_map)
            detail_tr = rs.find("tr", id=f"driver_details_{driver_id}")
            if not detail_tr:
                continue
            sec_table = detail_tr.find("table")
            if not sec_table:
                continue
            for str_row in sec_table.find_all("tr")[1:]:
                stds = [normalize_text(x.get_text(" ", strip=True)) for x in str_row.find_all(["td", "th"])]
                if len(stds) < 3 or not stds[0].isdigit():
                    continue
                lap_num = int(stds[0])
                sec_blob = stds[2]
                for s_idx_str, s_time_str in _SECTOR_TOKEN_RE.findall(sec_blob):
                    if "---" in s_time_str:
                        continue
                    s_ms = parse_time_to_ms(s_time_str)
                    if s_ms and s_ms > 0:
                        s_idx = int(s_idx_str)
                        seg_rows.append(
                            {
                                "session_id": session_id,
                                "event_id": event_id,
                                "season": season,
                                "rider_id": rid,
                                "lap_number": lap_num,
                                "segment_index": s_idx,
                                "segment_label": f"S{s_idx}",
                                "segment_time_ms": s_ms,
                                "segment_rank_in_lap": None,
                                "is_synthetic": False,
                            }
                        )
    return seg_rows, fetched


def _infer_250_division(event_soup: BeautifulSoup, city_name: str, round_number: int) -> str:
    """Detect whether a round is 250SX-West, 250SX-East, or East/West Showdown."""
    txt = normalize_text(event_soup.get_text(" ", strip=True)).lower()
    if "east/west showdown" in txt or "east-west showdown" in txt or "east & west" in txt:
        return "Showdown"
    west_hits = txt.count("250 west") + txt.count("250sx west")
    east_hits = txt.count("250 east") + txt.count("250sx east")
    if west_hits > east_hits and west_hits > 0:
        return "250SX-West"
    if east_hits > west_hits and east_hits > 0:
        return "250SX-East"
    # Geographic fallback only if page copy omits region explicitly
    east_cities = {
        "tampa", "detroit", "daytona", "indianapolis", "birmingham", "foxborough",
        "philadelphia", "east rutherford", "pittsburgh", "nashville", "atlanta",
        "cleveland", "houston", "arlington", "st. louis", "st louis",
    }
    if any(ec in city_name.lower() for ec in east_cities):
        return "250SX-East"
    return "250SX-West" if round_number <= 6 or round_number in {11, 16} else "250SX-East"


def ingest_live_supercross(
    seasons: list[int],
    round_filter: int | None = None,
    include_sectors: bool = True,
    include_support_sessions: bool = True,
    replace_synthetic: bool = False,
    force_refresh: bool = False,
    min_interval_sec: float = 0.25,
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
    exports_dir: Path = EXPORTS_DIR,
) -> dict[str, Any]:
    """Fetch, normalize, QA-check, and persist real AMA Supercross data (2023+)."""
    alias_map = load_alias_map(overrides_dir)
    now_iso = datetime.now(UTC).isoformat()

    events_out: list[dict[str, Any]] = []
    sessions_out: list[dict[str, Any]] = []
    lineups_out: list[dict[str, Any]] = []
    results_out: list[dict[str, Any]] = []
    laps_out: list[dict[str, Any]] = []
    segments_out: list[dict[str, Any]] = []
    chart_out: list[dict[str, Any]] = []
    manifest_out: list[dict[str, Any]] = []
    riders_acc: dict[str, dict[str, Any]] = {}
    errors: list[str] = []

    with PoliteHTTPClient(min_interval_sec=min_interval_sec) as client:
        lt_index = fetch_livetime_events_index(client)
        discovered = discover_sx_events(client, seasons=seasons, lt_index=lt_index)
        if round_filter is not None:
            discovered = [e for e in discovered if e["round_number"] == round_filter]

        for ev in discovered:
            ev_url = ev["index_url"]
            try:
                ev_asset = client.fetch(ev_url, force_refresh=force_refresh)
            except Exception as exc:
                errors.append(f"{ev_url}: {exc}")
                continue
            ev_soup = BeautifulSoup(ev_asset.content, "lxml")

            # Enrich LiveTime event_id if embedded directly on supermotocross.com page
            lt_ev_id = ev.get("lt_event_id") or ""
            if not lt_ev_id:
                em = _LT_EVENT_ID_RE.search(ev_asset.content.decode("utf-8", errors="ignore"))
                if em:
                    lt_ev_id = em.group(1) or em.group(2) or ""

            # Discover session URLs strictly belonging to this event page
            session_links: list[tuple[str, str, str, bool, int]] = []
            seen_sids: set[str] = set()
            ev_prefix = ev_url.rstrip("/") + "/"
            for a in ev_soup.find_all("a", href=True):
                href = urljoin(ev_url, a["href"])
                if not href.startswith(ev_prefix):
                    continue
                cls = _classify_session_link(href)
                if not cls:
                    continue
                rclass, stype, is_pay, sorder = cls
                if not include_support_sessions and stype in {"heat_1", "heat_2", "lcq"}:
                    continue
                sid = make_session_id(ev["event_id"], rclass, stype)
                if sid in seen_sids:
                    continue
                seen_sids.add(sid)
                session_links.append((href, rclass, stype, is_pay, sorder))

            is_triple_crown = any(st in {"tc_race_1", "tc_race_2", "tc_race_3"} for _, _, st, _, _ in session_links)
            is_showdown = any("showdown" in u.lower() for u, _, _, _, _ in session_links)
            # Only keep tc_overall on actual Triple Crown rounds (avoid double-counting standard Main Event)
            if not is_triple_crown:
                session_links = [item for item in session_links if item[2] != "tc_overall"]
            else:
                # On Triple Crown rounds, points pay once via tc_overall (not individual Race 1/2/3)
                session_links = [
                    (u, rc, st, (st == "tc_overall"), so) for u, rc, st, _pay, so in session_links
                ]

            fmt_type = "triple_crown" if is_triple_crown else ("east_west_showdown" if is_showdown else "standard_sx")
            div_250_default = "Showdown" if is_showdown else _infer_250_division(ev_soup, ev["city_state"], ev["round_number"])

            ev_row = {
                "event_id": ev["event_id"],
                "season": ev["season"],
                "series": "SX",
                "round_number": ev["round_number"],
                "event_name": ev["event_name"],
                "event_date": ev["event_date"],
                "venue": ev["venue"] or ev["city_state"],
                "city_state": ev["city_state"],
                "format_type": fmt_type,
                "points_multiplier": 1.0,
                "roof_type": "",
                "dirt_notes": "",
                "weather_summary": "",
                "is_synthetic": False,
            }
            events_out.append(ev_row)

            # Map (rclass, stype) -> session_id for LiveTime sector attachment
            lt_target_sessions: dict[tuple[str, str], str] = {}
            max_segs_seen: dict[str, int] = {}

            for href, rclass, stype, is_pay, sorder in sorted(session_links, key=lambda x: x[4]):
                sid = make_session_id(ev["event_id"], rclass, stype)
                try:
                    s_asset = client.fetch(href, force_refresh=force_refresh)
                except Exception as exc:
                    errors.append(f"{href}: {exc}")
                    manifest_out.append(
                        {
                            "source_url": href,
                            "event_id": ev["event_id"],
                            "season": ev["season"],
                            "series": "SX",
                            "sheet_type": stype,
                            "content_sha256": "",
                            "is_official": True,
                            "fetched_at_utc": now_iso,
                            "parser_version": PARSER_VERSION,
                            "qa_status": "fetch_failed",
                            "qa_notes": str(exc),
                            "record_count": 0,
                        }
                    )
                    continue
                s_soup = BeautifulSoup(s_asset.content, "lxml")
                div = "450SX" if rclass == "450" else ("250SX-West" if div_250_default == "Showdown" else div_250_default)
                res_rows, r_extras = _parse_smx_results_table(
                    s_soup, sid, ev["event_id"], ev["season"], div, is_pay, alias_map
                )
                if not res_rows:
                    continue

                num_to_rid = {r["bike_number"]: r["rider_id"] for r in res_rows if r["bike_number"]}
                l_rows, lc_rows, avg_map = _parse_smx_laps_and_chart(
                    s_soup, sid, ev["event_id"], ev["season"], num_to_rid, alias_map
                )
                for r in res_rows:
                    if r["rider_id"] in avg_map:
                        r["avg_lap_ms"] = avg_map[r["rider_id"]]
                    ex = r_extras.get(r["rider_id"], {})
                    prev_r = riders_acc.get(r["rider_id"], {})
                    eff_team = ex.get("team") or r["team"] or prev_r.get("default_team", "")
                    if not r["team"] and eff_team:
                        r["team"] = eff_team
                    riders_acc[r["rider_id"]] = {
                        "rider_id": r["rider_id"],
                        "canonical_name": ex.get("rider_name", r["rider_name"]),
                        "nationality": "",
                        "hometown": ex.get("hometown", "") or prev_r.get("hometown", ""),
                        "current_number": ex.get("bike_number", r["bike_number"]),
                        "default_oem": ex.get("oem", r["oem"]),
                        "default_team": eff_team,
                        "is_synthetic": False,
                    }

                # Fetch starting lineup / gate picks for mains and Triple Crown races
                if stype in {"main_event", "tc_race_1", "tc_race_2", "tc_race_3"}:
                    lu_url = href.rstrip("/") + "/lineup/"
                    try:
                        lu_asset = client.fetch(lu_url, force_refresh=force_refresh)
                        lu_rows = _parse_smx_lineup(BeautifulSoup(lu_asset.content, "lxml"), sid, ev["season"], alias_map)
                        lineups_out.extend(lu_rows)
                    except Exception:
                        pass
                    lt_target_sessions[(rclass, stype)] = sid

                sched_laps = max((lr["lap_number"] for lr in l_rows), default=max((r["laps_completed"] for r in res_rows), default=0))
                sname = f"{rclass}SX {stype.replace('_', ' ').title()}"
                sessions_out.append(
                    {
                        "session_id": sid,
                        "event_id": ev["event_id"],
                        "season": ev["season"],
                        "series": "SX",
                        "race_class": rclass,
                        "championship_division": div,
                        "session_type": stype,
                        "session_name": sname,
                        "session_order": sorder,
                        "scheduled_laps": sched_laps,
                        "clock_format": "20m+1L" if (rclass == "450" and stype == "main_event") else ("15m+1L" if stype == "main_event" else ""),
                        "num_segments": 0,
                        "segment_labels": "",
                        "is_points_paying": is_pay,
                        "is_official": True,
                        "source_hash": s_asset.content_sha256,
                        "is_synthetic": False,
                    }
                )
                results_out.extend(res_rows)
                laps_out.extend(l_rows)
                chart_out.extend(lc_rows)

                qa = validate_session_data(
                    results_df=pd.DataFrame(res_rows),
                    laps_df=pd.DataFrame(l_rows) if l_rows else None,
                    lap_chart_df=pd.DataFrame(lc_rows) if lc_rows else None,
                )
                manifest_out.append(
                    {
                        "source_url": href,
                        "event_id": ev["event_id"],
                        "season": ev["season"],
                        "series": "SX",
                        "sheet_type": stype,
                        "content_sha256": s_asset.content_sha256,
                        "is_official": True,
                        "fetched_at_utc": now_iso,
                        "parser_version": PARSER_VERSION,
                        "qa_status": qa.status,
                        "qa_notes": qa.summary(),
                        "record_count": len(res_rows) + len(l_rows),
                    }
                )

            # Attach official 8-sector LiveTime splits (2025+ rounds)
            if include_sectors and lt_ev_id and lt_target_sessions:
                seg_rows, lt_fetched = _parse_livetime_sectors(
                    client, lt_ev_id, ev["event_id"], ev["season"], lt_target_sessions, alias_map
                )
                if seg_rows:
                    segments_out.extend(seg_rows)
                    for sr in seg_rows:
                        max_segs_seen[sr["session_id"]] = max(max_segs_seen.get(sr["session_id"], 0), sr["segment_index"])
                    manifest_out.append(
                        {
                            "source_url": f"{LT_BASE}/results/?p=view_event&id={lt_ev_id}",
                            "event_id": ev["event_id"],
                            "season": ev["season"],
                            "series": "SX",
                            "sheet_type": "livetime_sectors",
                            "content_sha256": hashlib.sha256(f"lt:{lt_ev_id}:{len(seg_rows)}".encode()).hexdigest(),
                            "is_official": True,
                            "fetched_at_utc": now_iso,
                            "parser_version": PARSER_VERSION,
                            "qa_status": "ok",
                            "qa_notes": f"Parsed {len(seg_rows)} official LiveTime sector splits across {lt_fetched} races",
                            "record_count": len(seg_rows),
                        }
                    )

            for srow in sessions_out:
                if srow["event_id"] == ev["event_id"] and srow["session_id"] in max_segs_seen:
                    n = max_segs_seen[srow["session_id"]]
                    srow["num_segments"] = n
                    srow["segment_labels"] = ",".join(f"S{i}" for i in range(1, n + 1))

    if not events_out:
        return {"events": 0, "results": 0, "errors": errors}

    # Build DataFrames & QA-tag laps/segments
    new_events = pd.DataFrame(events_out)
    new_sessions = pd.DataFrame(sessions_out)
    new_riders = pd.DataFrame(list(riders_acc.values()))
    new_lineups = pd.DataFrame(lineups_out) if lineups_out else pd.DataFrame()
    new_results = pd.DataFrame(results_out)
    new_laps = tag_lap_flags(pd.DataFrame(laps_out)) if laps_out else pd.DataFrame()
    new_segments = pd.DataFrame(segments_out) if segments_out else pd.DataFrame()
    if not new_segments.empty:
        new_segments["segment_rank_in_lap"] = (
            new_segments.groupby(["session_id", "lap_number", "segment_index"])["segment_time_ms"]
            .rank(method="min", ascending=True)
            .astype("Int32")
        )
    new_chart = pd.DataFrame(chart_out) if chart_out else pd.DataFrame()
    new_manifest = pd.DataFrame(manifest_out) if manifest_out else pd.DataFrame()

    touched_seasons = sorted({int(s) for s in new_events["season"].unique()})

    def _merge_write(table_name: str, new_df: pd.DataFrame, keys: list[str], seasonal: bool = True) -> None:
        if new_df.empty and not replace_synthetic:
            return
        if seasonal:
            existing = read_parquet_table(table_name, parquet_dir=parquet_dir, seasons=touched_seasons, apply_overrides=False)
            if replace_synthetic and not existing.empty and "is_synthetic" in existing.columns:
                existing = existing[~existing["is_synthetic"].fillna(False)]
            merged = pd.concat([existing, new_df], ignore_index=True) if not new_df.empty else existing
            if keys and not merged.empty:
                merged = merged.drop_duplicates(subset=keys, keep="last")
            write_parquet_table(table_name, merged, parquet_dir=parquet_dir, replace_seasons=touched_seasons)
        else:
            existing = read_parquet_table(table_name, parquet_dir=parquet_dir, apply_overrides=False)
            if replace_synthetic and not existing.empty and "is_synthetic" in existing.columns:
                existing = existing[~existing["is_synthetic"].fillna(False)]
            merged = pd.concat([existing, new_df], ignore_index=True) if not new_df.empty else existing
            if keys and not merged.empty:
                merged = merged.drop_duplicates(subset=keys, keep="last")
            write_parquet_table(table_name, merged, parquet_dir=parquet_dir)

    _merge_write("events", new_events, ["event_id"])
    _merge_write("sessions", new_sessions, ["session_id"])
    _merge_write("riders", new_riders, ["rider_id"], seasonal=False)
    _merge_write("starting_lineups", new_lineups, ["session_id", "rider_id"])
    _merge_write("results", new_results, ["session_id", "rider_id"])
    _merge_write("laps", new_laps, ["session_id", "rider_id", "lap_number"])
    _merge_write("segments", new_segments, ["session_id", "rider_id", "lap_number", "segment_index"])
    _merge_write("lap_chart", new_chart, ["session_id", "rider_id", "lap_number"])

    # Manifest cleanup if replacing synthetic seed entries
    ex_m = read_parquet_table("raw_manifest", parquet_dir=parquet_dir, apply_overrides=False)
    if replace_synthetic and not ex_m.empty:
        ex_m = ex_m[~ex_m["source_url"].fillna("").str.startswith("seed://")]
    merged_m = pd.concat([ex_m, new_manifest], ignore_index=True).drop_duplicates(subset=["source_url"], keep="last")
    write_parquet_table("raw_manifest", merged_m, parquet_dir=parquet_dir)

    # Recompute cumulative standings from ALL persisted real rows for touched seasons
    ev_all = read_parquet_table("events", parquet_dir=parquet_dir, seasons=touched_seasons, apply_overrides=False)
    sess_all = read_parquet_table("sessions", parquet_dir=parquet_dir, seasons=touched_seasons, apply_overrides=False)
    res_all = read_parquet_table("results", parquet_dir=parquet_dir, seasons=touched_seasons, apply_overrides=False)
    st_df = compute_standings(ev_all, sess_all, res_all)
    if not st_df.empty:
        write_parquet_table("standings", st_df, parquet_dir=parquet_dir, replace_seasons=touched_seasons)

    # Update lightweight summary exports
    exports_dir.mkdir(parents=True, exist_ok=True)
    all_st = read_parquet_table("standings", parquet_dir=parquet_dir, apply_overrides=True)
    all_ev = read_parquet_table("events", parquet_dir=parquet_dir, apply_overrides=True)
    if not all_st.empty:
        all_st.to_csv(exports_dir / "standings_summary.csv", index=False)
    if not all_ev.empty:
        all_ev.to_json(exports_dir / "events_summary.json", orient="records", indent=2)

    return {
        "seasons": touched_seasons,
        "events": len(new_events),
        "sessions": len(new_sessions),
        "riders": len(new_riders),
        "lineups": len(new_lineups),
        "results": len(new_results),
        "laps": len(new_laps),
        "segments": len(new_segments),
        "lap_chart": len(new_chart),
        "errors": errors,
    }
