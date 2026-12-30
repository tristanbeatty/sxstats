"""Contracts for pluggable SMX/AMA/Pro Motocross source adapters."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

import pandas as pd


@dataclass(frozen=True)
class EventDescriptor:
    """Metadata describing a discoverable race weekend."""

    event_id: str
    season: int
    series: str  # SX | MX | SMX
    round_number: int
    event_name: str
    event_date: str  # ISO YYYY-MM-DD
    venue: str = ""
    city_state: str = ""
    format_type: str = "standard_sx"
    points_multiplier: float = 1.0
    index_url: str = ""
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class SheetDescriptor:
    """Metadata describing a single timing sheet/PDF/feed for a session."""

    source_url: str
    event_id: str
    season: int
    series: str
    race_class: str  # "450" | "250"
    championship_division: str  # "450SX" | "250SX-East" | ...
    session_type: str
    session_name: str
    sheet_type: str  # results | laps | segments | lap_chart | starting_lineup
    is_official: bool = False
    is_points_paying: bool = False
    session_id: str = ""
    session_order: int = 1


@dataclass
class ParseResult:
    """Parsed tables returned by a sheet parser or adapter."""

    sheet: SheetDescriptor
    content_sha256: str
    tables: dict[str, pd.DataFrame] = field(default_factory=dict)
    qa_status: str = "ok"  # ok | warning | partial | fetch_failed | parse_failed
    qa_notes: str = ""


class BaseSourceAdapter(ABC):
    """Abstract interface implemented by era/portal-specific adapters."""

    name: str = "base"

    @abstractmethod
    def supports_season(self, season: int, series: str) -> bool:
        """Return True if this adapter handles the given season and series."""

    @abstractmethod
    def discover_events(self, seasons: list[int], series_filter: list[str] | None = None) -> list[EventDescriptor]:
        """Discover available events for the requested seasons."""

    @abstractmethod
    def list_sheets(self, event: EventDescriptor) -> list[SheetDescriptor]:
        """List downloadable timing sheets for a discovered event."""

    @abstractmethod
    def fetch_and_parse(self, sheet: SheetDescriptor, force: bool = False) -> ParseResult:
        """Download (or read cached) sheet, hash it, and parse into structured DataFrames."""
