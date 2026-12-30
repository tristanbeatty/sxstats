"""Adapter for 2025+ SupercrossLive / LiveTime PDF feeds."""

from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from sxstats.ingestion.base import BaseSourceAdapter, EventDescriptor, ParseResult, SheetDescriptor
from sxstats.ingestion.http_client import PoliteHTTPClient
from sxstats.ingestion.normalizer import make_event_id, make_session_id
from sxstats.ingestion.pdf_parser import parse_pdf_sheet

SX_RESULTS_HUBS = [
    "https://www.supercrosslive.com/results/",
    "https://results.supermotocross.com/",
]


class SMXPortalAdapter(BaseSourceAdapter):
    """Discovers LiveTime Scoring Engine Supercross PDFs for 2025+ seasons."""

    name = "sx_portal_2025_plus"

    def __init__(self, http_client: PoliteHTTPClient | None = None) -> None:
        self.client = http_client or PoliteHTTPClient()

    def supports_season(self, season: int, series: str) -> bool:
        return season >= 2025 and series.upper() == "SX"

    def discover_events(
        self,
        seasons: list[int],
        series_filter: list[str] | None = None,
    ) -> list[EventDescriptor]:
        if series_filter and "SX" not in {s.upper() for s in series_filter}:
            return []
        target_seasons = {int(y) for y in seasons if y >= 2025}
        if not target_seasons:
            return []

        events: list[EventDescriptor] = []
        seen: set[str] = set()

        for hub_url in SX_RESULTS_HUBS:
            try:
                asset = self.client.fetch(hub_url)
            except Exception:
                continue
            soup = BeautifulSoup(asset.content, "lxml")
            for a_tag in soup.find_all("a", href=True):
                href = urljoin(hub_url, a_tag["href"])
                text = " ".join(a_tag.get_text(" ", strip=True).split())
                combined = f"{text} {href}".lower()
                # Skip outdoor motocross or playoff links while scoped to Supercross
                if any(skip in combined for skip in ("motocross", "promx", "playoff", "national")):
                    continue
                if not any(tok in combined for tok in ("round", "results", "supercross", "sx")):
                    continue
                ym = re.search(r"(202[5-9]|203\d)", combined)
                if not ym:
                    continue
                season = int(ym.group(1))
                if season not in target_seasons:
                    continue
                rm = re.search(r"(?:round|rd|r)[\s\-_]*0?(\d{1,2})", combined)
                if not rm:
                    continue
                rnd = int(rm.group(1))
                ev_id = make_event_id(season, "SX", rnd)
                if ev_id in seen:
                    continue
                seen.add(ev_id)
                fmt = "triple_crown" if "triple" in combined else ("east_west_showdown" if "showdown" in combined else "standard_sx")
                events.append(
                    EventDescriptor(
                        event_id=ev_id,
                        season=season,
                        series="SX",
                        round_number=rnd,
                        event_name=text or f"{season} SX Round {rnd}",
                        event_date=f"{season}-01-01",
                        format_type=fmt,
                        points_multiplier=1.0,
                        index_url=href,
                    )
                )
        return sorted(events, key=lambda e: (e.season, e.round_number))

    def list_sheets(self, event: EventDescriptor) -> list[SheetDescriptor]:
        if not event.index_url:
            return []
        try:
            asset = self.client.fetch(event.index_url)
        except Exception:
            return []
        soup = BeautifulSoup(asset.content, "lxml")
        sheets: list[SheetDescriptor] = []
        for a_tag in soup.find_all("a", href=True):
            href = urljoin(event.index_url, a_tag["href"])
            if ".pdf" not in href.lower():
                continue
            label = " ".join(a_tag.get_text(" ", strip=True).split())
            combined = f"{label} {href}".lower()
            race_class = "250" if "250" in combined else "450"
            div = "450SX" if race_class == "450" else ("250SX-East" if "east" in combined else "250SX-West")

            if "segment" in combined or "sector" in combined:
                sheet_type = "segments"
            elif "chart" in combined:
                sheet_type = "lap_chart"
            elif "lap" in combined:
                sheet_type = "laps"
            elif "lineup" in combined or "gate" in combined:
                sheet_type = "starting_lineup"
            else:
                sheet_type = "results"

            session_type = "main_event"
            if "qual" in combined:
                session_type = "combined_qualifying"
            elif "heat 1" in combined:
                session_type = "heat_1"
            elif "heat 2" in combined:
                session_type = "heat_2"
            elif "lcq" in combined:
                session_type = "lcq"
            elif "race 1" in combined:
                session_type = "tc_race_1"
            elif "race 2" in combined:
                session_type = "tc_race_2"
            elif "race 3" in combined:
                session_type = "tc_race_3"

            sid = make_session_id(event.event_id, race_class, session_type)
            sheets.append(
                SheetDescriptor(
                    source_url=href,
                    event_id=event.event_id,
                    season=event.season,
                    series="SX",
                    race_class=race_class,
                    championship_division=div,
                    session_type=session_type,
                    session_name=label or session_type.replace("_", " ").title(),
                    sheet_type=sheet_type,
                    is_official="official" in combined,
                    is_points_paying=session_type in {"main_event", "tc_overall"},
                    session_id=sid,
                )
            )
        return sheets

    def fetch_and_parse(self, sheet: SheetDescriptor, force: bool = False) -> ParseResult:
        try:
            asset = self.client.fetch(sheet.source_url, force_refresh=force)
        except Exception as exc:
            return ParseResult(
                sheet=sheet,
                content_sha256="",
                qa_status="fetch_failed",
                qa_notes=str(exc),
            )
        try:
            resolved_type, df = parse_pdf_sheet(
                pdf_source=asset.content,
                sheet_type=sheet.sheet_type,
                session_id=sheet.session_id,
                event_id=sheet.event_id,
                season=sheet.season,
                series="SX",
                championship_division=sheet.championship_division,
            )
            status = "ok" if not df.empty else "partial"
            notes = "" if not df.empty else f"No rows extracted for sheet_type={resolved_type}"
            return ParseResult(
                sheet=sheet,
                content_sha256=asset.content_sha256,
                tables={resolved_type: df} if not df.empty else {},
                qa_status=status,
                qa_notes=notes,
            )
        except Exception as exc:
            return ParseResult(
                sheet=sheet,
                content_sha256=asset.content_sha256,
                qa_status="parse_failed",
                qa_notes=str(exc),
            )
