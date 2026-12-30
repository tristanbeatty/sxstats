"""Central configuration, constants, scoring tables, and OEM palette for Supercross."""

from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
PARQUET_DIR = DATA_DIR / "parquet"
OVERRIDES_DIR = DATA_DIR / "overrides"
EXPORTS_DIR = DATA_DIR / "exports"
RAW_CACHE_DIR = DATA_DIR / "raw_cache"

MIN_SEASON = 2023
PARSER_VERSION = "0.2.0"

SERIES_LIST = ["SX"]
SERIES_LABELS = {
    "SX": "AMA Supercross",
}

DIVISIONS = [
    "450SX",
    "250SX-East",
    "250SX-West",
]

EVENT_FORMATS = [
    "standard_sx",
    "triple_crown",
    "east_west_showdown",
]

SESSION_TYPES = [
    "practice",
    "qualifying_1",
    "qualifying_2",
    "combined_qualifying",
    "heat_1",
    "heat_2",
    "lcq",
    "main_event",
    "tc_race_1",
    "tc_race_2",
    "tc_race_3",
    "tc_overall",
]

# Official AMA Supercross points tables (0-indexed: index 0 = P1)
POINTS_SX_2023 = [26, 23, 21, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
POINTS_SX_2024_PLUS = [25, 22, 20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]

# Balanced OEM palette calibrated for legibility on dark #1C1C1E plot surfaces
OEM_COLORS: dict[str, str] = {
    "Honda": "#FF453A",
    "Yamaha": "#409CFF",
    "KTM": "#FF9F0A",
    "Kawasaki": "#30D158",
    "Husqvarna": "#D1D1D6",
    "GASGAS": "#D94646",
    "Suzuki": "#FFD60A",
    "Triumph": "#5AC8FA",
    "Beta": "#FF6482",
    "Ducati": "#E05252",
    "Stark": "#BF5AF2",
    "Other": "#8E8E93",
}

OEM_ALIAS_MAP: dict[str, str] = {
    "hon": "Honda",
    "honda": "Honda",
    "yam": "Yamaha",
    "yamaha": "Yamaha",
    "ktm": "KTM",
    "kaw": "Kawasaki",
    "kawasaki": "Kawasaki",
    "hus": "Husqvarna",
    "hqv": "Husqvarna",
    "husqvarna": "Husqvarna",
    "gas": "GASGAS",
    "gg": "GASGAS",
    "gasgas": "GASGAS",
    "gas gas": "GASGAS",
    "suz": "Suzuki",
    "suzuki": "Suzuki",
    "tri": "Triumph",
    "triumph": "Triumph",
    "bet": "Beta",
    "beta": "Beta",
    "duc": "Ducati",
    "ducati": "Ducati",
    "stk": "Stark",
    "stark": "Stark",
}

DEFAULT_OUTLIER_FACTOR = 1.35
SEGMENT_SUM_TOLERANCE_MS = 250


def default_points_table(series: str, season: int) -> list[int]:
    """Return the official AMA Supercross points scale for a season."""
    _ = series
    if season <= 2023:
        return list(POINTS_SX_2023)
    return list(POINTS_SX_2024_PLUS)


def is_cloud_environment() -> bool:
    """Detect ephemeral cloud deployments (Streamlit Community Cloud / headless CI)."""
    if os.environ.get("SXSTATS_FORCE_LOCAL") == "1":
        return False
    if os.environ.get("SXSTATS_CLOUD_MODE") == "1":
        return True
    if Path("/mount/src").exists():
        return True
    return os.environ.get("STREAMLIT_SHARING_MODE") is not None


def ensure_data_dirs() -> None:
    """Ensure all expected data subdirectories exist."""
    for directory in (PARQUET_DIR, OVERRIDES_DIR, EXPORTS_DIR, RAW_CACHE_DIR):
        directory.mkdir(parents=True, exist_ok=True)
