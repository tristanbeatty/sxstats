"""Adapter for 2023-2024 legacy AMA Supercross PDF archives."""

from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from sxstats.ingestion.base import BaseSourceAdapter, EventDescriptor, ParseResult, SheetDescriptor
from sxstats.ingestion.http_client import PoliteHTTPClient
from sxstats.ingestion.normalizer import make_event_id, make_session_id
from sxstats.ingestion.pdf_parser import parse_pdf_sheet

LEGACY_SX_INDEX_URL = "https://allfiles.amaproracing.com/results/pdf/index.html?class=sx"


class AMALegacyAdapter(BaseSourceAdapter):
    """Discovers and parses 2023-2024 legacy AMA Supercross PDF archive sheets."""

    name = "ama_legacy_sx_pdf"

    def __init__(self, http_client: PoliteHTTPClient | None = None) -> None:
        self._owns_client = http_client is None
        self.client = http_client or PoliteHTTPClient()

    def supports_season(self, season: int, series: str) -> bool:
        return series.upper() == "SX" and 2023 <= season <= 2024

    def discover_events(
        self,
        seasons: list[int],
        series_filter: list[str] | None = None,
    ) -> list[EventDescriptor]:
        if series_filter and "SX" not in {s.upper() for s in series_filter}:
            return []
        target_seasons = [y for y in seasons if self.supports_season(y, "SX")]
        if not target_seasons:
            return []

        try:
            asset = self.client.fetch(LEGACY_SX_INDEX_URL)
        except Exception:
            return []

        events: list[EventDescriptor] = []
        soup = BeautifulSoup(asset.content, "lxml")
        for a_tag in soup.find_all("a", href=True):
            href = urljoin(LEGACY_SX_INDEX_URL, a_tag["href"])
            label = " ".join(a_tag.get_text(" ", strip=True).split())
            for yr in target_seasons:
                if str(yr) in href or str(yr) in label:
                    rm = re.search(r"(?:round|rd|r)[\s\-_]*0?(\d{1,2})", f"{label} {href}", re.IGNORECASE)
                    rnd = int(rm.group(1)) if rm else 0
                    if rnd <= 0:
                        continue
                    ev_id = make_event_id(yr, "SX", rnd)
                    if any(e.event_id == ev_id for e in events):
                        continue
                    low = f"{label} {href}".lower()
                    fmt = "triple_crown" if "triple" in low else ("east_west_showdown" if "showdown" in low else "standard_sx")
                    events.append(
                        EventDescriptor(
                            event_id=ev_id,
                            season=yr,
                            series="SX",
                            round_number=rnd,
                            event_name=label or f"{yr} SX Round {rnd}",
                            event_date=f"{yr}-01-01",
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
            if not href.lower().split("?")[0].endswith(".pdf"):
                continue
            label = " ".join(a_tag.get_text(" ", strip=True).split())
            combined = f"{label} {href}".lower()
            race_class = "250" if "250" in combined else "450"
            div = "450SX" if race_class == "450" else ("250SX-East" if "east" in combined else "250SX-West")

            if "segment" in combined:
                sheet_type = "segments"
            elif "lap chart" in combined or "chart" in combined:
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
            elif "heat 1" in combined or "h1" in combined:
                session_type = "heat_1"
            elif "heat 2" in combined or "h2" in combined:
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
