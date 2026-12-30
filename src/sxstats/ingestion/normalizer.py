"""Normalization helpers: timing strings, rider slugs, OEM/team names, statuses."""

from __future__ import annotations

import re
import unicodedata

from sxstats.config import OEM_ALIAS_MAP

_TIME_MS_RE = re.compile(r"^(?:(\d+):)?(\d{1,2})(?:\.(\d{1,3}))?$")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")
_LAP_GAP_RE = re.compile(r"^\+?\s*(\d+)\s*laps?$", re.IGNORECASE)
_STATUS_TOKENS = {"dnf", "dns", "dq", "dsq", "exc", "nc", "ret", "wd", "inj"}


def normalize_text(value: str | None) -> str:
    """Fold unicode accents, strip punctuation noise, collapse whitespace."""
    if not value:
        return ""
    text = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode("ascii")
    return " ".join(text.strip().split())


def slugify_rider_id(name: str | None) -> str:
    """Generate a stable canonical slug rider_id (e.g. 'Jett Lawrence' -> 'jett-lawrence')."""
    norm = normalize_text(name).lower()
    slug = _NON_ALNUM_RE.sub("-", norm).strip("-")
    return slug or "unknown-rider"


def normalize_alias_key(name: str | None) -> str:
    """Produce a normalized lookup key for rider alias matching."""
    return _NON_ALNUM_RE.sub("", normalize_text(name).lower())


def resolve_rider_id(
    raw_name: str,
    alias_map: dict[str, str] | None = None,
) -> tuple[str, str]:
    """Resolve raw rider name via alias overrides, returning (rider_id, match_source)."""
    cleaned = normalize_text(raw_name)
    key = normalize_alias_key(cleaned)
    if alias_map and key in alias_map:
        return alias_map[key], "alias"
    return slugify_rider_id(cleaned), "slug"


def normalize_oem(raw_oem: str | None) -> str:
    """Normalize manufacturer abbreviations and spellings to canonical OEM names."""
    text = normalize_text(raw_oem).lower()
    if not text:
        return "Other"
    if text in OEM_ALIAS_MAP:
        return OEM_ALIAS_MAP[text]
    for token, canonical in OEM_ALIAS_MAP.items():
        if len(token) >= 3 and token in text:
            return canonical
    return text.title()


def normalize_status(raw_status: str | None, laps_completed: int | None = None) -> str:
    """Normalize session finish status codes (FIN, DNF, DNS, DQ)."""
    text = normalize_text(raw_status).upper()
    if not text:
        return "FIN" if (laps_completed is None or laps_completed > 0) else "DNS"
    if text in {"DSQ", "DQ", "EXC", "EX"} or "DISQUAL" in text:
        return "DQ"
    if "DNS" in text or "DID NOT START" in text:
        return "DNS"
    if "DNF" in text or "RET" in text or "DID NOT FINISH" in text or text == "NC":
        return "DNF"
    if "WD" in text or "WITHDR" in text:
        return "DNS"
    return "FIN"


def parse_time_to_ms(value: str | int | float | None) -> int | None:
    """Parse timing strings ('1:02.345', '54.12', '+0.412') into integer milliseconds.

    Returns None for blanks, placeholders ('--.---', 'N/A', 'DNS'), or lap gaps ('+1 Lap').
    """
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if value != value or value < 0:  # NaN or negative guard
            return None
        # Values already large integers (>= 10000) are assumed ms when explicitly typed,
        # otherwise floats represent seconds.
        if isinstance(value, int) and value >= 10_000:
            return int(value)
        return int(round(float(value) * 1000))

    raw = normalize_text(value).lstrip("+").strip()
    if not raw:
        return None
    low = raw.lower()
    if low in _STATUS_TOKENS or low in {"n/a", "na", "none", "null", "-", "--", "--.---", "-:--.---"}:
        return None
    if _LAP_GAP_RE.match(raw):
        return None
    # Strip trailing marker chars used in AMA sheets (* for best lap, P for pit, etc.)
    raw = raw.rstrip("*pP ").strip()

    match = _TIME_MS_RE.match(raw)
    if not match:
        return None
    mins = int(match.group(1)) if match.group(1) else 0
    secs = int(match.group(2))
    frac_str = match.group(3) or "0"
    # Right-pad fractional digits to milliseconds ("5" -> 500, "12" -> 120, "345" -> 345)
    ms = int(frac_str.ljust(3, "0")[:3])
    total_ms = (mins * 60 + secs) * 1000 + ms
    return total_ms if total_ms >= 0 else None


def format_ms(ms: int | float | None, include_minutes: bool = True) -> str:
    """Format milliseconds to human-readable 'M:SS.mmm' or 'SS.mmm'."""
    if ms is None:
        return "—"
    try:
        val = int(round(float(ms)))
    except (ValueError, TypeError):
        return "—"
    if val < 0:
        sign = "-"
        val = abs(val)
    else:
        sign = ""
    mins, rem = divmod(val, 60_000)
    secs, millis = divmod(rem, 1000)
    if include_minutes and mins > 0:
        return f"{sign}{mins}:{secs:02d}.{millis:03d}"
    total_secs = mins * 60 + secs
    return f"{sign}{total_secs}.{millis:03d}"


def make_event_id(season: int, series: str, round_number: int) -> str:
    """Build deterministic event primary key (e.g. '2025-SX-R01')."""
    return f"{int(season)}-{series.upper()}-R{int(round_number):02d}"


def make_session_id(event_id: str, race_class: str, session_type: str) -> str:
    """Build deterministic session primary key (e.g. '2025-SX-R01-450-main_event')."""
    return f"{event_id}-{race_class}-{session_type}"
