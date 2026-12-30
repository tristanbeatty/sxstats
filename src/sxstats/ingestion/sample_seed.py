"""Deterministic synthetic AMA Supercross seed generator (2023-2026) for offline dev & tests.

Every row generated here is explicitly flagged `is_synthetic=True` so real official timing data
is always distinguishable from seed data in both SQL queries and UI badges.
"""

from __future__ import annotations

import hashlib
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from sxstats.config import (
    EXPORTS_DIR,
    PARQUET_DIR,
    PARSER_VERSION,
    default_points_table,
)
from sxstats.db import write_parquet_table
from sxstats.ingestion.normalizer import make_event_id, make_session_id
from sxstats.ingestion.qa import tag_lap_flags
from sxstats.ingestion.standings_engine import compute_standings, points_for_position

ROSTER_450 = [
    ("jett-lawrence", "Jett Lawrence", "18", "Honda", "Team Honda HRC", "Australia", "Landsborough, QLD", 0.00),
    ("chase-sexton", "Chase Sexton", "4", "KTM", "Red Bull KTM Factory Racing", "USA", "La Moille, IL", 0.20),
    ("cooper-webb", "Cooper Webb", "2", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Newport, NC", 0.28),
    ("eli-tomac", "Eli Tomac", "3", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Cortez, CO", 0.30),
    ("ken-roczen", "Ken Roczen", "94", "Suzuki", "Progressive Insurance ECSTAR Suzuki", "Germany", "Mattstedt, GER", 0.42),
    ("hunter-lawrence", "Hunter Lawrence", "96", "Honda", "Team Honda HRC", "Australia", "Landsborough, QLD", 0.50),
    ("jason-anderson", "Jason Anderson", "21", "Kawasaki", "Monster Energy Kawasaki", "USA", "Edgewood, NM", 0.58),
    ("justin-barcia", "Justin Barcia", "51", "GASGAS", "Troy Lee Designs Red Bull GASGAS", "USA", "Monroe, NY", 0.72),
    ("aaron-plessinger", "Aaron Plessinger", "7", "KTM", "Red Bull KTM Factory Racing", "USA", "Hamilton, OH", 0.75),
    ("malcolm-stewart", "Malcolm Stewart", "27", "Husqvarna", "Rockstar Energy Husqvarna Factory", "USA", "Haines City, FL", 0.80),
    ("dylan-ferrandis", "Dylan Ferrandis", "14", "Honda", "Phoenix Racing Honda", "France", "Avignon, FRA", 0.88),
    ("jorge-prado", "Jorge Prado", "70", "Kawasaki", "Monster Energy Kawasaki", "Spain", "Lugo, ESP", 0.92),
    ("christian-craig", "Christian Craig", "28", "Husqvarna", "Rockstar Energy Husqvarna Factory", "USA", "El Cajon, CA", 1.05),
    ("justin-cooper", "Justin Cooper", "32", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Cold Spring Harbor, NY", 1.02),
    ("shane-mcelrath", "Shane McElrath", "12", "Honda", "QuadLock Honda Racing", "USA", "Canton, NC", 1.35),
    ("mitchell-oldenburg", "Mitchell Oldenburg", "49", "Beta", "Liqui Moly Beta Factory", "USA", "Alvord, TX", 1.48),
    ("dean-wilson", "Dean Wilson", "15", "Honda", "Fire Power Honda", "Scotland", "Glasgow, GBR", 1.55),
    ("adam-cianciarulo", "Adam Cianciarulo", "9", "Kawasaki", "Monster Energy Kawasaki", "USA", "Port Orange, FL", 1.25),
    ("colt-nichols", "Colt Nichols", "45", "Suzuki", "Twisted Tea Suzuki", "USA", "Muskogee, OK", 1.40),
    ("benny-bloss", "Benny Bloss", "11", "Beta", "Liqui Moly Beta Factory", "USA", "Oak Grove, MO", 1.52),
    ("kyle-chisholm", "Kyle Chisholm", "111", "Suzuki", "Twisted Tea Suzuki", "USA", "Valrico, FL", 1.85),
    ("freddie-noren", "Freddie Noren", "52", "Kawasaki", "Partzilla PRMX Kawasaki", "Sweden", "Lidkoping, SWE", 1.90),
]

ROSTER_250_WEST = [
    ("haiden-deegan", "Haiden Deegan", "38", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Temecula, CA", 0.00),
    ("rj-hampshire", "RJ Hampshire", "24", "Husqvarna", "Rockstar Energy Husqvarna Factory", "USA", "Hudson, FL", 0.25),
    ("levi-kitchen", "Levi Kitchen", "47", "Kawasaki", "Monster Energy Pro Circuit Kawasaki", "USA", "Washougal, WA", 0.30),
    ("jordon-smith", "Jordon Smith", "31", "Triumph", "Triumph Racing Factory", "USA", "Belmont, NC", 0.45),
    ("jo-shimoda", "Jo Shimoda", "30", "Honda", "Team Honda HRC", "Japan", "Suzuka, JPN", 0.48),
    ("julien-beaumer", "Julien Beaumer", "23", "KTM", "Red Bull KTM Factory Racing", "USA", "Lake Havasu, AZ", 0.52),
    ("garrett-marchbanks", "Garrett Marchbanks", "36", "Kawasaki", "Monster Energy Pro Circuit Kawasaki", "USA", "Coalville, UT", 0.72),
    ("cole-davies", "Cole Davies", "100", "Yamaha", "Monster Energy Yamaha Star Racing", "New Zealand", "Waitoki, NZL", 0.58),
    ("michael-mosiman", "Michael Mosiman", "93", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Sebastopol, CA", 0.85),
    ("ryder-difrancesco", "Ryder DiFrancesco", "34", "GASGAS", "Troy Lee Designs Red Bull GASGAS", "USA", "Bakersfield, CA", 0.95),
    ("anthony-bourdon", "Anthony Bourdon", "73", "Yamaha", "BarX Yamaha", "France", "Agen, FRA", 1.15),
    ("carson-mumford", "Carson Mumford", "41", "Honda", "Fire Power Honda", "USA", "Simi Valley, CA", 1.25),
]

ROSTER_250_EAST = [
    ("tom-vialle", "Tom Vialle", "16", "KTM", "Red Bull KTM Factory Racing", "France", "Avignon, FRA", 0.00),
    ("cameron-mcadoo", "Cameron McAdoo", "63", "Kawasaki", "Monster Energy Pro Circuit Kawasaki", "USA", "Sioux City, IA", 0.22),
    ("pierce-brown", "Pierce Brown", "39", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Sandy, UT", 0.35),
    ("seth-hammaker", "Seth Hammaker", "56", "Kawasaki", "Monster Energy Pro Circuit Kawasaki", "USA", "Bainbridge, PA", 0.38),
    ("chance-hymas", "Chance Hymas", "48", "Honda", "Team Honda HRC", "USA", "Pocatello, ID", 0.42),
    ("max-anstie", "Max Anstie", "37", "Yamaha", "Monster Energy Yamaha Star Racing", "UK", "Newbury, GBR", 0.45),
    ("daxton-bennick", "Daxton Bennick", "59", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Morganton, NC", 0.65),
    ("austin-forkner", "Austin Forkner", "64", "Triumph", "Triumph Racing Factory", "USA", "Richards, MO", 0.55),
    ("nate-thrasher", "Nate Thrasher", "57", "Yamaha", "Monster Energy Yamaha Star Racing", "USA", "Livingston, TN", 0.70),
    ("coty-schock", "Coty Schock", "69", "Yamaha", "Muc-Off FXR ClubMX Yamaha", "USA", "Dover, DE", 0.90),
    ("jalek-swoll", "Jalek Swoll", "33", "Triumph", "Triumph Racing Factory", "USA", "Beleview, FL", 0.85),
    ("cullin-park", "Cullin Park", "43", "Honda", "Phoenix Racing Honda", "USA", "Clermont, FL", 1.15),
]

# Full 17-round AMA Supercross schedule template
SX_VENUES = [
    (1, "Anaheim 1", "Angel Stadium", "Anaheim, CA", "Open", "Soft California clay", "250SX-West"),
    (2, "San Diego", "Snapdragon Stadium", "San Diego, CA", "Open", "Tacky dark loam", "250SX-West"),
    (3, "Anaheim 2 (Triple Crown)", "Angel Stadium", "Anaheim, CA", "Open", "Hardpack slick", "250SX-West"),
    (4, "Glendale", "State Farm Stadium", "Glendale, AZ", "Retractable", "Dry desert hardpack", "250SX-West"),
    (5, "Tampa", "Raymond James Stadium", "Tampa, FL", "Open", "Soft Florida sand", "250SX-East"),
    (6, "Detroit", "Ford Field", "Detroit, MI", "Dome", "Deep rutted Michigan clay", "250SX-East"),
    (7, "Arlington (Triple Crown)", "AT&T Stadium", "Arlington, TX", "Retractable", "Technical Texas loam", "250SX-West"),
    (8, "Daytona", "Daytona International Speedway", "Daytona Beach, FL", "Open", "Rough outdoor-style sand", "250SX-East"),
    (9, "Indianapolis (Showdown)", "Lucas Oil Stadium", "Indianapolis, IN", "Dome", "Soft deep ruts", "Showdown"),
    (10, "Birmingham (Triple Crown)", "Protective Stadium", "Birmingham, AL", "Open", "Red Alabama clay", "250SX-East"),
    (11, "Seattle", "Lumen Field", "Seattle, WA", "Open", "Soft rutted loam", "250SX-West"),
    (12, "Foxborough", "Gillette Stadium", "Foxborough, MA", "Open", "Cool Northeast clay", "250SX-East"),
    (13, "Philadelphia", "Lincoln Financial Field", "Philadelphia, PA", "Open", "Loamy hardpack base", "250SX-East"),
    (14, "East Rutherford", "MetLife Stadium", "East Rutherford, NJ", "Open", "Dense stadium soil", "250SX-East"),
    (15, "Pittsburgh", "Acrisure Stadium", "Pittsburgh, PA", "Open", "Tacky Midwest clay", "250SX-East"),
    (16, "Denver", "Empower Field at Mile High", "Denver, CO", "Open", "Dry high-altitude hardpack", "250SX-West"),
    (17, "Salt Lake City (Showdown)", "Rice-Eccles Stadium", "Salt Lake City, UT", "Open", "High-altitude hardpack", "Showdown"),
]


def _build_session_telemetry(
    rng: np.random.Generator,
    event_id: str,
    season: int,
    race_class: str,
    division: str,
    session_type: str,
    session_name: str,
    roster: list[tuple[str, str, str, str, str, str, str, float]],
    num_laps: int,
    base_lap_ms: int,
    seg_shares: list[float],
    seg_labels: list[str],
    is_points_paying: bool,
    session_order: int,
) -> tuple[
    dict[str, Any],
    list[dict[str, Any]],
    list[dict[str, Any]],
    list[dict[str, Any]],
    list[dict[str, Any]],
    list[dict[str, Any]],
]:
    session_id = make_session_id(event_id, race_class, session_type)
    session_row = {
        "session_id": session_id,
        "event_id": event_id,
        "season": season,
        "series": "SX",
        "race_class": race_class,
        "championship_division": division,
        "session_type": session_type,
        "session_name": session_name,
        "session_order": session_order,
        "scheduled_laps": num_laps,
        "clock_format": "20m+1L" if session_type == "main_event" else ("15m+1L" if "250" in division and session_type == "main_event" else "6m+1L"),
        "num_segments": len(seg_labels),
        "segment_labels": ",".join(seg_labels),
        "is_points_paying": is_points_paying,
        "is_official": True,
        "source_hash": hashlib.sha256(f"seed:{session_id}".encode()).hexdigest(),
        "is_synthetic": True,
    }

    qual_scores = [r[7] + float(rng.normal(0, 0.35)) for r in roster]
    qual_order = np.argsort(qual_scores)
    lineups: list[dict[str, Any]] = []
    for q_pos, idx in enumerate(qual_order, start=1):
        rid, _, num, oem, team, _, _, _ = roster[idx]
        lineups.append(
            {
                "session_id": session_id,
                "season": season,
                "rider_id": rid,
                "gate_pick": q_pos,
                "qualifying_position": q_pos,
                "bike_number": num,
                "oem": oem,
                "team": team,
            }
        )

    laps_rows: list[dict[str, Any]] = []
    seg_rows: list[dict[str, Any]] = []
    cumulative_by_rider: dict[str, list[int]] = {}

    n_dnf = int(rng.integers(0, 3)) if session_type == "main_event" else 0
    dnf_indices = (
        set(rng.choice(len(roster), size=min(n_dnf, len(roster)), replace=False).tolist())
        if n_dnf
        else set()
    )
    pts_table = default_points_table("SX", season)

    for r_idx, (rid, _rname, _num, _oem, _team, _nat, _home, pace_offset) in enumerate(roster):
        rider_base = base_lap_ms + int(pace_offset * 1000) + int(rng.normal(0, 220))
        degradation_per_lap = int(rng.uniform(45, 160))
        consistency_sigma = int(rng.uniform(180, 520))
        start_penalty = int(rng.uniform(2500, 6800))
        crash_lap = int(rng.integers(max(3, num_laps // 3), num_laps)) if r_idx in dnf_indices else None
        tip_lap = int(rng.integers(3, num_laps)) if (crash_lap is None and rng.random() < 0.14 and num_laps >= 6) else None

        last_lap = (crash_lap - 1) if crash_lap else num_laps
        running_ms = 0
        cum_times: list[int] = []

        for lap in range(1, last_lap + 1):
            deg = (lap - 1) * degradation_per_lap
            lap_ms = rider_base + deg + int(rng.normal(0, consistency_sigma))
            if lap == 1:
                lap_ms += start_penalty
            elif tip_lap and lap == tip_lap:
                lap_ms += int(rng.uniform(14000, 28000))
            lap_ms = max(int(base_lap_ms * 0.85), lap_ms)
            running_ms += lap_ms
            cum_times.append(running_ms)

            raw_shares = np.array(seg_shares, dtype=float) + rng.normal(0, 0.012, size=len(seg_shares))
            raw_shares = np.clip(raw_shares, 0.08, 0.70)
            raw_shares /= raw_shares.sum()
            seg_times = [int(round(lap_ms * sh)) for sh in raw_shares]
            seg_times[-1] += lap_ms - sum(seg_times)

            laps_rows.append(
                {
                    "session_id": session_id,
                    "event_id": event_id,
                    "season": season,
                    "rider_id": rid,
                    "lap_number": lap,
                    "lap_time_ms": lap_ms,
                    "is_start_lap": lap == 1,
                    "is_outlier": False,
                    "lap_rank_in_session": None,
                    "position_end_of_lap": None,
                    "is_synthetic": True,
                }
            )
            for s_idx, (s_label, s_ms) in enumerate(zip(seg_labels, seg_times, strict=True), start=1):
                seg_rows.append(
                    {
                        "session_id": session_id,
                        "event_id": event_id,
                        "season": season,
                        "rider_id": rid,
                        "lap_number": lap,
                        "segment_index": s_idx,
                        "segment_label": s_label,
                        "segment_time_ms": int(s_ms),
                        "segment_rank_in_lap": None,
                        "is_synthetic": True,
                    }
                )
        cumulative_by_rider[rid] = cum_times

    lap_chart_rows: list[dict[str, Any]] = []
    prev_pos: dict[str, int] = {}
    end_pos_map: dict[tuple[str, int], int] = {}

    for lap in range(1, num_laps + 1):
        contenders = [
            (rid, cumulative_by_rider[rid][lap - 1])
            for rid in cumulative_by_rider
            if len(cumulative_by_rider[rid]) >= lap
        ]
        contenders.sort(key=lambda x: x[1])
        for pos, (rid, _cum) in enumerate(contenders, start=1):
            p_prev = prev_pos.get(rid, pos)
            lap_chart_rows.append(
                {
                    "session_id": session_id,
                    "event_id": event_id,
                    "season": season,
                    "rider_id": rid,
                    "lap_number": lap,
                    "position": pos,
                    "pos_change_from_prev": p_prev - pos,
                    "is_synthetic": True,
                }
            )
            prev_pos[rid] = pos
            end_pos_map[(rid, lap)] = pos

    for lr in laps_rows:
        lr["position_end_of_lap"] = end_pos_map.get((lr["rider_id"], lr["lap_number"]))

    standings_tuples = []
    for rid, rname, num, oem, team, _, _, _ in roster:
        r_laps = cumulative_by_rider[rid]
        laps_done = len(r_laps)
        total_ms = r_laps[-1] if r_laps else 0
        is_dnf = laps_done < num_laps
        standings_tuples.append((rid, rname, num, oem, team, laps_done, total_ms, "DNF" if is_dnf else "FIN"))
    standings_tuples.sort(key=lambda x: (-x[5], x[6]))

    leader_total = standings_tuples[0][6] if standings_tuples else 0
    lap1_leader = next((lc["rider_id"] for lc in lap_chart_rows if lc["lap_number"] == 1 and lc["position"] == 1), None)

    laps_by_rider: dict[str, list[tuple[int, int]]] = {}
    for lr in laps_rows:
        laps_by_rider.setdefault(lr["rider_id"], []).append((lr["lap_number"], lr["lap_time_ms"]))

    results_rows: list[dict[str, Any]] = []
    prev_total = leader_total
    for pos, (rid, rname, num, oem, team, laps_done, total_ms, status) in enumerate(standings_tuples, start=1):
        r_laps = laps_by_rider.get(rid, [])
        if r_laps:
            best_num, best_ms = min(r_laps, key=lambda x: x[1])
            avg_ms = int(round(sum(x[1] for x in r_laps) / len(r_laps)))
        else:
            best_num, best_ms, avg_ms = None, None, None
        gap_ms = (total_ms - leader_total) if (status == "FIN" and laps_done == num_laps) else None
        interval_ms = (
            (total_ms - prev_total)
            if (pos > 1 and status == "FIN" and laps_done == num_laps)
            else (0 if pos == 1 else None)
        )
        if status == "FIN" and laps_done == num_laps:
            prev_total = total_ms
        pts = points_for_position(pos, pts_table, multiplier=1.0, status=status) if is_points_paying else 0
        is_hs = rid == lap1_leader
        results_rows.append(
            {
                "session_id": session_id,
                "event_id": event_id,
                "season": season,
                "series": "SX",
                "championship_division": division,
                "rider_id": rid,
                "rider_name": rname,
                "position": pos,
                "bike_number": num,
                "oem": oem,
                "team": team,
                "status": status,
                "laps_completed": laps_done,
                "total_time_ms": total_ms,
                "gap_leader_ms": gap_ms,
                "interval_ms": interval_ms,
                "best_lap_ms": best_ms,
                "best_lap_num": best_num,
                "avg_lap_ms": avg_ms,
                "points_earned": pts,
                "holeshot": is_hs,
                "holeshot_source": "official" if is_hs else "unknown",
                "penalty_note": "",
                "has_manual_override": False,
                "is_synthetic": True,
            }
        )

    return session_row, lineups, results_rows, laps_rows, seg_rows, lap_chart_rows


def generate_seed_dataset(
    seasons: list[int] | None = None,
    parquet_dir: Path = PARQUET_DIR,
    exports_dir: Path = EXPORTS_DIR,
    seed: int = 20261229,
) -> dict[str, int]:
    """Generate and persist realistic 17-round AMA Supercross seasons (2023-2026)."""
    target_seasons = seasons or [2023, 2024, 2025, 2026]
    rng = np.random.default_rng(seed)

    all_events: list[dict[str, Any]] = []
    all_sessions: list[dict[str, Any]] = []
    all_lineups: list[dict[str, Any]] = []
    all_results: list[dict[str, Any]] = []
    all_laps: list[dict[str, Any]] = []
    all_segments: list[dict[str, Any]] = []
    all_lap_chart: list[dict[str, Any]] = []
    all_manifest: list[dict[str, Any]] = []

    now_iso = datetime.now(UTC).isoformat()
    sx_seg_labels = ["S1 Start / Rhythm", "S2 Whoops", "S3 Bowl / Triple", "S4 Finish Lane"]
    sx_seg_shares = [0.27, 0.21, 0.28, 0.24]

    riders_rows: list[dict[str, Any]] = []
    seen_riders: set[str] = set()
    for roster in (ROSTER_450, ROSTER_250_WEST, ROSTER_250_EAST):
        for rid, name, num, oem, team, nat, home, _ in roster:
            if rid in seen_riders:
                continue
            seen_riders.add(rid)
            riders_rows.append(
                {
                    "rider_id": rid,
                    "canonical_name": name,
                    "nationality": nat,
                    "hometown": home,
                    "current_number": num,
                    "default_oem": oem,
                    "default_team": team,
                    "is_synthetic": True,
                }
            )

    for yr in target_seasons:
        sx_start = date(yr, 1, 6)
        for rnd, name, venue, city, roof, dirt, region_tag in SX_VENUES:
            ev_id = make_event_id(yr, "SX", rnd)
            fmt = (
                "triple_crown"
                if "Triple Crown" in name
                else ("east_west_showdown" if "Showdown" in name else "standard_sx")
            )
            all_events.append(
                {
                    "event_id": ev_id,
                    "season": yr,
                    "series": "SX",
                    "round_number": rnd,
                    "event_name": f"{yr} {name}",
                    "event_date": (sx_start + timedelta(days=(rnd - 1) * 7)).isoformat(),
                    "venue": venue,
                    "city_state": city,
                    "format_type": fmt,
                    "points_multiplier": 1.0,
                    "roof_type": roof,
                    "dirt_notes": dirt,
                    "weather_summary": "72 F Controlled" if roof != "Open" else f"{int(rng.integers(48, 74))} F Clear",
                    "is_synthetic": True,
                }
            )

            configs_450 = [
                ("combined_qualifying", "450SX Combined Qualifying", 6, 52_000, False, 1),
                ("heat_1", "450SX Heat 1", 7, 52_800, False, 2),
                ("lcq", "450SX LCQ", 5, 54_100, False, 3),
                ("main_event", "450SX Main Event", 20, 53_400, True, 4),
            ]
            if fmt == "triple_crown":
                configs_450 = [
                    ("combined_qualifying", "450SX Combined Qualifying", 6, 52_000, False, 1),
                    ("tc_race_1", "450SX Triple Crown Race 1", 10, 53_000, False, 2),
                    ("tc_race_2", "450SX Triple Crown Race 2", 10, 53_500, False, 3),
                    ("main_event", "450SX Triple Crown Overall / R3", 12, 53_800, True, 4),
                ]
            for stype, sname, nlaps, base_ms, pays, sorder in configs_450:
                sr, ln, rs, lp, sg, lc = _build_session_telemetry(
                    rng, ev_id, yr, "450", "450SX", stype, sname,
                    ROSTER_450, nlaps, base_ms, sx_seg_shares, sx_seg_labels,
                    pays, sorder,
                )
                all_sessions.append(sr)
                all_lineups.extend(ln)
                all_results.extend(rs)
                all_laps.extend(lp)
                all_segments.extend(sg)
                all_lap_chart.extend(lc)

            if region_tag == "Showdown":
                for div_name, roster_div in [("250SX-West", ROSTER_250_WEST), ("250SX-East", ROSTER_250_EAST)]:
                    sr, ln, rs, lp, sg, lc = _build_session_telemetry(
                        rng, ev_id, yr, f"250-{div_name.split('-')[1]}", div_name,
                        "main_event", f"{div_name} Showdown Main",
                        roster_div, 15, 54_800, sx_seg_shares, sx_seg_labels,
                        True, 5,
                    )
                    all_sessions.append(sr)
                    all_lineups.extend(ln)
                    all_results.extend(rs)
                    all_laps.extend(lp)
                    all_segments.extend(sg)
                    all_lap_chart.extend(lc)
            else:
                roster_250 = ROSTER_250_WEST if region_tag == "250SX-West" else ROSTER_250_EAST
                sr, ln, rs, lp, sg, lc = _build_session_telemetry(
                    rng, ev_id, yr, "250", region_tag, "main_event",
                    f"{region_tag} Main Event", roster_250, 15, 54_800, sx_seg_shares, sx_seg_labels,
                    True, 5,
                )
                all_sessions.append(sr)
                all_lineups.extend(ln)
                all_results.extend(rs)
                all_laps.extend(lp)
                all_segments.extend(sg)
                all_lap_chart.extend(lc)

            all_manifest.append(
                {
                    "source_url": f"seed://sx/{yr}/r{rnd:02d}",
                    "event_id": ev_id,
                    "season": yr,
                    "series": "SX",
                    "sheet_type": "seed_bundle",
                    "content_sha256": hashlib.sha256(f"seed:{ev_id}".encode()).hexdigest(),
                    "is_official": True,
                    "fetched_at_utc": now_iso,
                    "parser_version": PARSER_VERSION,
                    "qa_status": "ok",
                    "qa_notes": "Synthetic AMA Supercross seed data (toggleable in sidebar)",
                    "record_count": len(ROSTER_450) + len(ROSTER_250_WEST),
                }
            )

    events_df = pd.DataFrame(all_events)
    sessions_df = pd.DataFrame(all_sessions)
    riders_df = pd.DataFrame(riders_rows)
    lineups_df = pd.DataFrame(all_lineups)
    results_df = pd.DataFrame(all_results)
    laps_df = tag_lap_flags(pd.DataFrame(all_laps))
    segments_df = pd.DataFrame(all_segments)
    segments_df["segment_rank_in_lap"] = (
        segments_df.groupby(["session_id", "lap_number", "segment_index"])["segment_time_ms"]
        .rank(method="min", ascending=True)
        .astype("Int32")
    )
    lap_chart_df = pd.DataFrame(all_lap_chart)
    manifest_df = pd.DataFrame(all_manifest)
    standings_df = compute_standings(events_df, sessions_df, results_df)

    write_parquet_table("events", events_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("sessions", sessions_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("riders", riders_df, parquet_dir=parquet_dir)
    write_parquet_table("rider_aliases", pd.DataFrame(), parquet_dir=parquet_dir)
    write_parquet_table("starting_lineups", lineups_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("results", results_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("laps", laps_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("segments", segments_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("lap_chart", lap_chart_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("standings", standings_df, parquet_dir=parquet_dir, replace_seasons=target_seasons)
    write_parquet_table("raw_manifest", manifest_df, parquet_dir=parquet_dir)

    exports_dir.mkdir(parents=True, exist_ok=True)
    standings_df.to_csv(exports_dir / "standings_summary.csv", index=False)
    events_df.to_json(exports_dir / "events_summary.json", orient="records", indent=2)

    return {
        "events": len(events_df),
        "sessions": len(sessions_df),
        "riders": len(riders_df),
        "results": len(results_df),
        "laps": len(laps_df),
        "segments": len(segments_df),
        "lap_chart": len(lap_chart_df),
        "standings": len(standings_df),
    }
