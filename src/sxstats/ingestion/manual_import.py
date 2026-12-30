"""Manual import helpers for CSV, Excel (.xlsx), JSON, and PDF uploads."""

from __future__ import annotations

import hashlib
import io
import json
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd

from sxstats.config import OVERRIDES_DIR, PARQUET_DIR, PARSER_VERSION
from sxstats.db import read_parquet_table, write_parquet_table
from sxstats.ingestion.normalizer import (
    make_event_id,
    make_session_id,
    normalize_oem,
    normalize_status,
    parse_time_to_ms,
    resolve_rider_id,
)
from sxstats.ingestion.overrides import load_alias_map
from sxstats.ingestion.pdf_parser import parse_pdf_sheet
from sxstats.ingestion.qa import tag_lap_flags, validate_session_data
from sxstats.ingestion.standings_engine import compute_standings


def load_tabular_upload(filename: str, content: bytes) -> pd.DataFrame:
    """Read CSV, XLSX, or JSON bytes into a pandas DataFrame."""
    ext = Path(filename).suffix.lower()
    if ext == ".csv":
        return pd.read_csv(io.BytesIO(content))
    if ext in {".xlsx", ".xls"}:
        return pd.read_excel(io.BytesIO(content))
    if ext == ".json":
        raw = json.loads(content.decode("utf-8"))
        if isinstance(raw, list):
            return pd.DataFrame(raw)
        if isinstance(raw, dict) and "records" in raw:
            return pd.DataFrame(raw["records"])
        return pd.json_normalize(raw)
    raise ValueError(f"Unsupported file format: {ext}. Use CSV, XLSX, JSON, or PDF.")


def normalize_uploaded_results(
    df: pd.DataFrame,
    season: int,
    series: str,
    round_number: int,
    race_class: str,
    division: str,
    session_type: str,
    overrides_dir: Path = OVERRIDES_DIR,
) -> pd.DataFrame:
    """Map flexible column names from a user CSV/Excel/JSON into the results schema."""
    alias_map = load_alias_map(overrides_dir)
    event_id = make_event_id(season, series, round_number)
    session_id = make_session_id(event_id, race_class, session_type)

    cols_lower = {c.lower().strip(): c for c in df.columns}

    def pick(*names: str) -> str | None:
        for n in names:
            if n in cols_lower:
                return cols_lower[n]
        return None

    c_pos = pick("position", "pos", "finish", "rank", "p")
    c_name = pick("rider_name", "rider", "name", "driver")
    c_num = pick("bike_number", "bike", "number", "num", "#")
    c_oem = pick("oem", "bike_brand", "manufacturer", "make", "brand")
    c_team = pick("team", "sponsor")
    c_status = pick("status", "fin_status")
    c_laps = pick("laps_completed", "laps", "lap_count")
    c_total = pick("total_time", "total_time_ms", "time", "elapsed")
    c_best = pick("best_lap", "best_lap_ms", "fastest_lap")
    c_pts = pick("points_earned", "points", "pts")
    c_hole = pick("holeshot", "hs")
    c_note = pick("penalty_note", "notes", "note", "penalty")

    if not c_name:
        raise ValueError("Uploaded file must contain a rider name column (e.g., 'rider_name' or 'rider').")

    rows = []
    for idx, row in df.iterrows():
        name = str(row[c_name]).strip()
        rid, _ = resolve_rider_id(name, alias_map=alias_map)
        pos = int(pd.to_numeric(row[c_pos], errors="coerce")) if c_pos and pd.notna(row[c_pos]) else idx + 1
        laps = int(pd.to_numeric(row[c_laps], errors="coerce")) if c_laps and pd.notna(row[c_laps]) else 0
        raw_status = str(row[c_status]) if c_status and pd.notna(row[c_status]) else ""
        pts = int(pd.to_numeric(row[c_pts], errors="coerce")) if c_pts and pd.notna(row[c_pts]) else 0
        hs_raw = row[c_hole] if c_hole and pd.notna(row[c_hole]) else False
        hs = str(hs_raw).strip().lower() in {"1", "true", "yes", "y", "x"} if not isinstance(hs_raw, bool) else hs_raw

        rows.append(
            {
                "session_id": session_id,
                "event_id": event_id,
                "season": int(season),
                "series": series.upper(),
                "championship_division": division,
                "rider_id": rid,
                "rider_name": name,
                "position": pos,
                "bike_number": str(row[c_num]).strip() if c_num and pd.notna(row[c_num]) else "",
                "oem": normalize_oem(str(row[c_oem])) if c_oem and pd.notna(row[c_oem]) else "Other",
                "team": str(row[c_team]).strip() if c_team and pd.notna(row[c_team]) else "",
                "status": normalize_status(raw_status, laps_completed=laps),
                "laps_completed": laps,
                "total_time_ms": parse_time_to_ms(row[c_total]) if c_total and pd.notna(row[c_total]) else None,
                "gap_leader_ms": None,
                "interval_ms": None,
                "best_lap_ms": parse_time_to_ms(row[c_best]) if c_best and pd.notna(row[c_best]) else None,
                "best_lap_num": None,
                "avg_lap_ms": None,
                "points_earned": pts,
                "holeshot": hs,
                "holeshot_source": "manual" if hs else "unknown",
                "penalty_note": str(row[c_note]).strip() if c_note and pd.notna(row[c_note]) else "",
                "has_manual_override": True,
                "is_synthetic": False,
            }
        )
    return pd.DataFrame(rows)


def commit_manual_table(
    table_name: str,
    new_df: pd.DataFrame,
    source_label: str,
    raw_bytes: bytes,
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
) -> str:
    """Merge manually imported rows into Parquet, run QA, log manifest, rebuild standings."""
    if new_df.empty:
        raise ValueError("Nothing to import: DataFrame is empty.")
    season = int(new_df["season"].iloc[0])
    event_id = str(new_df["event_id"].iloc[0])
    series = str(new_df["series"].iloc[0]) if "series" in new_df.columns else "SX"

    if table_name == "laps":
        new_df = tag_lap_flags(new_df)

    existing = read_parquet_table(table_name, parquet_dir=parquet_dir, seasons=[season], apply_overrides=False)
    if table_name == "results":
        key_cols = ["session_id", "rider_id"]
    elif table_name == "laps":
        key_cols = ["session_id", "rider_id", "lap_number"]
    elif table_name == "segments":
        key_cols = ["session_id", "rider_id", "lap_number", "segment_index"]
    elif table_name == "lap_chart":
        key_cols = ["session_id", "rider_id", "lap_number"]
    else:
        key_cols = []

    merged = pd.concat([existing, new_df], ignore_index=True)
    if key_cols:
        merged = merged.drop_duplicates(subset=key_cols, keep="last")
    write_parquet_table(table_name, merged, parquet_dir=parquet_dir, replace_seasons=[season])

    qa = validate_session_data(
        results_df=new_df if table_name == "results" else None,
        laps_df=new_df if table_name == "laps" else None,
        segments_df=new_df if table_name == "segments" else None,
        lap_chart_df=new_df if table_name == "lap_chart" else None,
    )

    manifest = read_parquet_table("raw_manifest", parquet_dir=parquet_dir, apply_overrides=False)
    sha = hashlib.sha256(raw_bytes).hexdigest()
    new_row = pd.DataFrame(
        [
            {
                "source_url": f"manual://{source_label}",
                "event_id": event_id,
                "season": season,
                "series": series,
                "sheet_type": table_name,
                "content_sha256": sha,
                "is_official": True,
                "fetched_at_utc": datetime.now(UTC).isoformat(),
                "parser_version": PARSER_VERSION,
                "qa_status": qa.status,
                "qa_notes": qa.summary(),
                "record_count": int(len(new_df)),
            }
        ]
    )
    manifest = pd.concat([manifest, new_row], ignore_index=True).drop_duplicates(
        subset=["source_url"], keep="last"
    )
    write_parquet_table("raw_manifest", manifest, parquet_dir=parquet_dir)

    # Rebuild season standings when results change
    if table_name == "results":
        ev = read_parquet_table("events", parquet_dir=parquet_dir, seasons=[season], apply_overrides=False)
        sess = read_parquet_table("sessions", parquet_dir=parquet_dir, seasons=[season], apply_overrides=False)
        res = read_parquet_table("results", parquet_dir=parquet_dir, seasons=[season], apply_overrides=False)
        st = compute_standings(ev, sess, res)
        if not st.empty:
            write_parquet_table("standings", st, parquet_dir=parquet_dir, replace_seasons=[season])

    return qa.summary()


def parse_uploaded_pdf(
    content: bytes,
    season: int,
    series: str,
    round_number: int,
    race_class: str,
    division: str,
    session_type: str,
    sheet_type: str | None = None,
    overrides_dir: Path = OVERRIDES_DIR,
) -> tuple[str, pd.DataFrame]:
    """Convenience wrapper to parse a user-uploaded PDF inside Data Studio."""
    event_id = make_event_id(season, series, round_number)
    session_id = make_session_id(event_id, race_class, session_type)
    alias_map = load_alias_map(overrides_dir)
    return parse_pdf_sheet(
        pdf_source=content,
        sheet_type=sheet_type or None,
        session_id=session_id,
        event_id=event_id,
        season=season,
        series=series,
        championship_division=division,
        alias_map=alias_map,
    )
