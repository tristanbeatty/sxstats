"""Coordinate-aware PDF parsers for AMA Supercross, Pro Motocross, and LiveTime sheets.

PDF libraries (`pymupdf` / `pdfplumber`) are lazy-imported so Streamlit analytics pages
never pay extra memory overhead on Streamlit Community Cloud.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pandas as pd

from sxstats.ingestion.normalizer import (
    normalize_oem,
    normalize_status,
    normalize_text,
    parse_time_to_ms,
    resolve_rider_id,
)

_RESULT_ROW_RE = re.compile(
    r"^\s*(\d{1,2})\s+(\d{1,3}[A-Za-z]?)\s+([A-Za-z][A-Za-z'\-\.\s]{2,30}?)\s+"
    r"(HON|YAM|KTM|KAW|HUS|HQV|GAS|GG|SUZ|TRI|BET|DUC|Honda|Yamaha|KTM|Kawasaki|Husqvarna|GASGAS|Suzuki|Triumph|Beta|Ducati)\b(.*)$",
    re.IGNORECASE,
)
_TIME_TOKEN_RE = re.compile(r"\b(?:\d{1,2}:\d{2}\.\d{1,3}|\d{2}\.\d{2,3})\b")
_LAP_NUM_TIME_RE = re.compile(r"\b(\d{1,2})\s+(\d{1,2}:\d{2}\.\d{1,3}|\d{1,2}\.\d{2,3})\b")


def extract_pdf_text(pdf_source: bytes | Path) -> str:
    """Extract layout-preserving text from a PDF using PyMuPDF, falling back to pdfplumber."""
    try:
        import fitz  # pymupdf

        if isinstance(pdf_source, Path):
            doc = fitz.open(str(pdf_source))
        else:
            doc = fitz.open(stream=pdf_source, filetype="pdf")
        try:
            pages = [page.get_text("text") for page in doc]
            return "\n\n".join(pages)
        finally:
            doc.close()
    except Exception:
        import io

        import pdfplumber

        handle = pdf_source if isinstance(pdf_source, Path) else io.BytesIO(pdf_source)
        with pdfplumber.open(handle) as pdf:
            return "\n\n".join((p.extract_text() or "") for p in pdf.pages)


def detect_sheet_type(text: str) -> str:
    """Classify an AMA / LiveTime PDF sheet from header text."""
    head = text[:1500].lower()
    if "individual segment" in head or "segment times" in head or "sector times" in head:
        return "segments"
    if "individual lap times" in head or "lap times" in head:
        return "laps"
    if "lap chart" in head:
        return "lap_chart"
    if "starting lineup" in head or "gate pick" in head:
        return "starting_lineup"
    return "results"


def parse_results_text(
    text: str,
    session_id: str,
    event_id: str,
    season: int,
    series: str,
    championship_division: str,
    alias_map: dict[str, str] | None = None,
) -> pd.DataFrame:
    """Parse Official/Provisional Results lines into normalized results rows."""
    rows: list[dict[str, Any]] = []
    for raw_line in text.splitlines():
        line = normalize_text(raw_line)
        if not line:
            continue
        match = _RESULT_ROW_RE.match(line)
        if not match:
            continue
        pos = int(match.group(1))
        bike_num = match.group(2)
        rider_name = normalize_text(match.group(3))
        oem = normalize_oem(match.group(4))
        tail = match.group(5).strip()
        rider_id, _ = resolve_rider_id(rider_name, alias_map=alias_map)

        times = _TIME_TOKEN_RE.findall(tail)
        total_ms = parse_time_to_ms(times[0]) if len(times) >= 1 else None
        best_ms = parse_time_to_ms(times[-1]) if len(times) >= 2 else None
        status = normalize_status(tail)
        laps_match = re.search(r"\b(\d{1,2})\b", tail)
        laps_completed = int(laps_match.group(1)) if laps_match else 0

        # Extract integer points if present at the very end of the line
        pts_match = re.search(r"\s(\d{1,2})$", tail)
        points_earned = int(pts_match.group(1)) if pts_match and status == "FIN" else 0

        rows.append(
            {
                "session_id": session_id,
                "event_id": event_id,
                "season": int(season),
                "series": series.upper(),
                "championship_division": championship_division,
                "rider_id": rider_id,
                "rider_name": rider_name,
                "position": pos,
                "bike_number": bike_num,
                "oem": oem,
                "team": "",
                "status": status,
                "laps_completed": laps_completed,
                "total_time_ms": total_ms,
                "gap_leader_ms": None,
                "interval_ms": None,
                "best_lap_ms": best_ms,
                "best_lap_num": None,
                "avg_lap_ms": None,
                "points_earned": points_earned,
                "holeshot": False,
                "holeshot_source": "unknown",
                "penalty_note": "",
                "has_manual_override": False,
                "is_synthetic": False,
            }
        )
    return pd.DataFrame(rows)


def parse_individual_laps_text(
    text: str,
    session_id: str,
    event_id: str,
    season: int,
    alias_map: dict[str, str] | None = None,
) -> pd.DataFrame:
    """Parse AMA/LiveTime Individual Lap Times sheets into long-form lap rows.

    Expects blocks introduced by `#<num> <Rider Name>` or `<Pos> - #<num> <Name>`
    followed by `<lap_num> <M:SS.mmm>` pairs.
    """
    header_re = re.compile(r"(?:^\d+\s*-\s*)?#?(\d{1,3}[A-Za-z]?)\s+([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,3})\b")
    current_rider_id: str | None = None
    rows: list[dict[str, Any]] = []

    for raw_line in text.splitlines():
        line = normalize_text(raw_line)
        if not line:
            continue
        pairs = _LAP_NUM_TIME_RE.findall(line)
        if current_rider_id and pairs:
            for lap_str, time_str in pairs:
                lap_num = int(lap_str)
                lap_ms = parse_time_to_ms(time_str)
                if 1 <= lap_num <= 60 and lap_ms and 15_000 <= lap_ms <= 600_000:
                    rows.append(
                        {
                            "session_id": session_id,
                            "event_id": event_id,
                            "season": int(season),
                            "rider_id": current_rider_id,
                            "lap_number": lap_num,
                            "lap_time_ms": lap_ms,
                            "is_start_lap": lap_num == 1,
                            "is_outlier": False,
                            "lap_rank_in_session": None,
                            "position_end_of_lap": None,
                            "is_synthetic": False,
                        }
                    )
            continue

        hm = header_re.match(line)
        if hm and not any(tok in line.lower() for tok in ("individual lap", "min", "max", "avg", "page ")):
            current_rider_id, _ = resolve_rider_id(hm.group(2), alias_map=alias_map)

    if not rows:
        return pd.DataFrame()
    return pd.DataFrame(rows).drop_duplicates(subset=["session_id", "rider_id", "lap_number"])


def parse_segments_text(
    text: str,
    session_id: str,
    event_id: str,
    season: int,
    alias_map: dict[str, str] | None = None,
) -> pd.DataFrame:
    """Parse Individual Segment/Sector Times rows (`<lap> <S1> <S2> <S3> [<S4>] [<total>]`)."""
    header_re = re.compile(r"(?:^\d+\s*-\s*)?#?(\d{1,3}[A-Za-z]?)\s+([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,3})\b")
    seg_line_re = re.compile(r"^(\d{1,2})\s+((?:\d{1,2}:\d{2}\.\d{1,3}|\d{1,2}\.\d{1,3})\s+){2,6}(\d{1,2}:\d{2}\.\d{1,3}|\d{1,2}\.\d{1,3})$")
    current_rider_id: str | None = None
    rows: list[dict[str, Any]] = []

    for raw_line in text.splitlines():
        line = normalize_text(raw_line)
        if not line:
            continue
        sm = seg_line_re.match(line)
        if current_rider_id and sm:
            tokens = line.split()
            lap_num = int(tokens[0])
            splits = [parse_time_to_ms(t) for t in tokens[1:]]
            # If the final column equals sum(previous columns) ±250ms, exclude it as the lap total
            if len(splits) >= 3 and all(v is not None for v in splits):
                prev_sum = sum(v for v in splits[:-1] if v is not None)
                if abs(prev_sum - (splits[-1] or 0)) <= 250:
                    splits = splits[:-1]
            for idx, seg_ms in enumerate(splits, start=1):
                if seg_ms is not None and 1_000 <= seg_ms <= 120_000:
                    rows.append(
                        {
                            "session_id": session_id,
                            "event_id": event_id,
                            "season": int(season),
                            "rider_id": current_rider_id,
                            "lap_number": lap_num,
                            "segment_index": idx,
                            "segment_label": f"S{idx}",
                            "segment_time_ms": seg_ms,
                            "segment_rank_in_lap": None,
                            "is_synthetic": False,
                        }
                    )
            continue

        hm = header_re.match(line)
        if hm and not any(tok in line.lower() for tok in ("segment", "sector", "page ", "fastest")):
            current_rider_id, _ = resolve_rider_id(hm.group(2), alias_map=alias_map)

    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).drop_duplicates(
        subset=["session_id", "rider_id", "lap_number", "segment_index"]
    )
    df["segment_rank_in_lap"] = (
        df.groupby(["session_id", "lap_number", "segment_index"])["segment_time_ms"]
        .rank(method="min", ascending=True)
        .astype("Int32")
    )
    return df


def parse_lap_chart_text(
    text: str,
    session_id: str,
    event_id: str,
    season: int,
    number_to_rider_id: dict[str, str] | None = None,
) -> pd.DataFrame:
    """Parse AMA Lap Chart grids (`LAP 1  18  4  2 ...`) into position-by-lap rows."""
    rows: list[dict[str, Any]] = []
    lap_row_re = re.compile(r"^(?:LAP\s+)?(\d{1,2})\s+((?:\d{1,3}[A-Za-z]?\s*)+)$", re.IGNORECASE)
    for raw_line in text.splitlines():
        line = normalize_text(raw_line)
        m = lap_row_re.match(line)
        if not m:
            continue
        lap_num = int(m.group(1))
        if not (1 <= lap_num <= 60):
            continue
        nums = m.group(2).split()
        if len(nums) < 5:
            continue
        for pos, bike_num in enumerate(nums, start=1):
            rid = (
                number_to_rider_id.get(bike_num, f"num-{bike_num.lower()}")
                if number_to_rider_id
                else f"num-{bike_num.lower()}"
            )
            rows.append(
                {
                    "session_id": session_id,
                    "event_id": event_id,
                    "season": int(season),
                    "rider_id": rid,
                    "lap_number": lap_num,
                    "position": pos,
                    "pos_change_from_prev": 0,
                    "is_synthetic": False,
                }
            )
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).sort_values(["rider_id", "lap_number"])
    df["pos_change_from_prev"] = (
        df.groupby(["session_id", "rider_id"])["position"].shift(1) - df["position"]
    ).fillna(0).astype(int)
    return df


def parse_pdf_sheet(
    pdf_source: bytes | Path,
    sheet_type: str | None,
    session_id: str,
    event_id: str,
    season: int,
    series: str,
    championship_division: str,
    alias_map: dict[str, str] | None = None,
    number_to_rider_id: dict[str, str] | None = None,
) -> tuple[str, pd.DataFrame]:
    """Extract PDF text, auto-detect sheet type if omitted, and return (sheet_type, df)."""
    text = extract_pdf_text(pdf_source)
    resolved = sheet_type or detect_sheet_type(text)
    if resolved == "results":
        return resolved, parse_results_text(
            text, session_id, event_id, season, series, championship_division, alias_map=alias_map
        )
    if resolved == "laps":
        return resolved, parse_individual_laps_text(
            text, session_id, event_id, season, alias_map=alias_map
        )
    if resolved == "segments":
        return resolved, parse_segments_text(
            text, session_id, event_id, season, alias_map=alias_map
        )
    if resolved == "lap_chart":
        return resolved, parse_lap_chart_text(
            text, session_id, event_id, season, number_to_rider_id=number_to_rider_id
        )
    return resolved, pd.DataFrame()
