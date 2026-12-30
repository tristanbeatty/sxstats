"""Export curated Parquet + override views into lightweight chunked JSON for the React app.

Contract (`data/exports/web/v1/`):
- Committed lightweight JSONs: manifest.json, overview.json, health.json,
  overrides_snapshot.json, standings/{season}.json, results/{season}.json,
  analytics/{season}.json.
- Heavy per-round slices (`telemetry/{event_id}.json`): gitignored by default and
  generated locally + inside GitHub Actions right before Vite builds.
"""

from __future__ import annotations

import json
import math
import shutil
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from sxstats.analytics.constructor_metrics import (
    compute_oem_segment_dominance,
    compute_oem_summary,
    compute_team_summary,
)
from sxstats.analytics.race_metrics import compute_holeshot_conversion
from sxstats.analytics.rider_metrics import (
    compute_qualifying_to_main_delta,
    compute_rider_career_summary,
)
from sxstats.config import (
    DIVISIONS,
    EXPORTS_DIR,
    OEM_COLORS,
    OVERRIDES_DIR,
    PARQUET_DIR,
    ROOT_DIR,
)
from sxstats.db import read_parquet_table
from sxstats.ingestion.overrides import (
    load_alias_entries,
    load_event_metadata,
    load_result_patches,
    load_scoring_presets,
)

WEB_EXPORT_SCHEMA_VERSION = "1.0.0"
DEFAULT_WEB_EXPORT_DIR = EXPORTS_DIR / "web" / "v1"
DEFAULT_WEB_PUBLIC_DIR = ROOT_DIR / "web" / "public" / "data" / "v1"


def _clean_val(val: Any) -> Any:
    """Convert numpy/pandas scalars and NaN/NA into strict JSON-safe Python values."""
    if val is None:
        return None
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, str)):
        return val
    if isinstance(val, float):
        if math.isnan(val) or math.isinf(val):
            return None
        return round(val, 4) if not val.is_integer() else int(val)
    if pd.isna(val):
        return None
    if hasattr(val, "item"):
        return _clean_val(val.item())
    return val


def _df_to_table(df: pd.DataFrame) -> dict[str, Any]:
    """Compact columnar table format (`cols` + `rows` arrays) — ~4x smaller than dicts."""
    if df.empty:
        return {"cols": list(df.columns), "rows": []}
    cols = list(df.columns)
    rows = [[_clean_val(v) for v in row] for row in df.itertuples(index=False, name=None)]
    return {"cols": cols, "rows": rows}


def _write_json(path: Path, payload: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    path.write_bytes(raw)
    return len(raw)


def export_web_artifacts(
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
    output_dir: Path = DEFAULT_WEB_EXPORT_DIR,
    include_telemetry: bool = True,
    sync_public_dir: Path | None = None,
) -> dict[str, Any]:
    """Generate the versioned chunked JSON contract under `data/exports/web/v1/`."""
    events = read_parquet_table("events", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    sessions = read_parquet_table("sessions", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    riders = read_parquet_table("riders", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    lineups = read_parquet_table("starting_lineups", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    results = read_parquet_table("results", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    standings = read_parquet_table("standings", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    laps = read_parquet_table("laps", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    segments = read_parquet_table("segments", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    lap_chart = read_parquet_table("lap_chart", parquet_dir=parquet_dir, apply_overrides=True, overrides_dir=overrides_dir)
    manifest_df = read_parquet_table("raw_manifest", parquet_dir=parquet_dir, apply_overrides=False, overrides_dir=overrides_dir)

    # Filter strictly to Supercross
    if not events.empty and "series" in events.columns:
        events = events[events["series"] == "SX"].copy()
    if not sessions.empty and "series" in sessions.columns:
        sessions = sessions[sessions["series"] == "SX"].copy()
    if not results.empty and "series" in results.columns:
        results = results[results["series"] == "SX"].copy()
    if not standings.empty and "series" in standings.columns:
        standings = standings[standings["series"] == "SX"].copy()

    # Determine provenance across dataset
    synth_events = int(events["is_synthetic"].fillna(False).sum()) if (not events.empty and "is_synthetic" in events.columns) else 0
    total_events = len(events)
    if total_events == 0:
        provenance = "empty"
    elif synth_events == 0:
        provenance = "official"
    elif synth_events == total_events:
        provenance = "synthetic"
    else:
        provenance = "mixed"

    seasons = sorted({int(s) for s in events["season"].dropna().unique()}) if not events.empty else []

    # Clean output subfolders before writing so deleted events never leave stale files
    output_dir.mkdir(parents=True, exist_ok=True)
    for sub in ("standings", "results", "analytics"):
        sub_dir = output_dir / sub
        if sub_dir.exists():
            shutil.rmtree(sub_dir)
        sub_dir.mkdir(parents=True, exist_ok=True)
    if include_telemetry:
        tel_dir = output_dir / "telemetry"
        if tel_dir.exists():
            shutil.rmtree(tel_dir)
        tel_dir.mkdir(parents=True, exist_ok=True)

    # Compute which events/seasons have real sector splits
    events_with_sectors = set(segments["event_id"].dropna().unique()) if not segments.empty else set()
    has_sectors_by_season = {
        str(yr): bool(not segments.empty and (segments["season"] == yr).any())
        for yr in seasons
    }

    sizes: dict[str, int] = {}

    # 1. overrides_snapshot.json
    patches = load_result_patches(overrides_dir)
    ev_meta = load_event_metadata(overrides_dir)
    aliases = load_alias_entries(overrides_dir)
    sizes["overrides_snapshot.json"] = _write_json(
        output_dir / "overrides_snapshot.json",
        {
            "result_patches": patches,
            "event_metadata": ev_meta,
            "rider_aliases": aliases,
        },
    )

    # 2. overview.json (boot payload — zero lap arrays!)
    events_sorted = events.sort_values(["season", "round_number"]) if not events.empty else events
    sessions_sorted = sessions.sort_values(["season", "event_id", "session_order"]) if not sessions.empty else sessions
    latest_event_id = str(events_sorted.sort_values(["season", "event_date", "round_number"]).iloc[-1]["event_id"]) if not events_sorted.empty else ""
    sizes["overview.json"] = _write_json(
        output_dir / "overview.json",
        {
            "events": _df_to_table(events_sorted),
            "sessions": _df_to_table(
                sessions_sorted[[c for c in sessions_sorted.columns if c != "source_hash"]]
            ) if not sessions_sorted.empty else {"cols": [], "rows": []},
            "riders": _df_to_table(riders.sort_values("canonical_name")) if not riders.empty else {"cols": [], "rows": []},
            "oem_colors": OEM_COLORS,
            "scoring_presets": load_scoring_presets(overrides_dir),
            "latest_event_id": latest_event_id,
        },
    )

    # 3. Season-partitioned standings, results, and precomputed Python analytics
    standings_bytes = 0
    results_bytes = 0
    analytics_bytes = 0
    for yr in seasons:
        st_yr = standings[standings["season"] == yr].sort_values(["championship_division", "round_number", "rank"]) if not standings.empty else pd.DataFrame()
        standings_bytes += _write_json(
            output_dir / "standings" / f"{yr}.json",
            {"season": yr, "table": _df_to_table(st_yr)},
        )

        res_yr = results[results["season"] == yr].sort_values(["event_id", "session_id", "position"]) if not results.empty else pd.DataFrame()
        lu_yr = lineups[lineups["season"] == yr].sort_values(["session_id", "gate_pick"]) if not lineups.empty else pd.DataFrame()
        results_bytes += _write_json(
            output_dir / "results" / f"{yr}.json",
            {
                "season": yr,
                "results": _df_to_table(res_yr),
                "lineups": _df_to_table(lu_yr),
            },
        )

        sess_yr = sessions[sessions["season"] == yr] if not sessions.empty else pd.DataFrame()
        laps_yr = laps[laps["season"] == yr] if not laps.empty else pd.DataFrame()
        segs_yr = segments[segments["season"] == yr] if not segments.empty else pd.DataFrame()

        career_yr = compute_rider_career_summary(res_yr, sess_yr)
        oem_yr = compute_oem_summary(res_yr, sess_yr)
        team_yr = compute_team_summary(res_yr, sess_yr)
        q2m_yr = compute_qualifying_to_main_delta(sess_yr, res_yr)
        hs_yr = compute_holeshot_conversion(res_yr, sess_yr)
        oem_seg_yr = compute_oem_segment_dominance(segs_yr, res_yr, laps_yr, clean_only=True) if not segs_yr.empty else pd.DataFrame()

        analytics_bytes += _write_json(
            output_dir / "analytics" / f"{yr}.json",
            {
                "season": yr,
                "career_summary": _df_to_table(career_yr),
                "oem_summary": _df_to_table(oem_yr),
                "team_summary": _df_to_table(team_yr),
                "qual_to_main": _df_to_table(q2m_yr),
                "holeshot_conversion": hs_yr,
                "oem_segment_dominance": _df_to_table(oem_seg_yr),
            },
        )

    sizes["standings/*"] = standings_bytes
    sizes["results/*"] = results_bytes
    sizes["analytics/*"] = analytics_bytes

    # 4. Lazy per-round telemetry slices (compact tuple arrays; gitignored by default)
    tel_bytes = 0
    tel_count = 0
    if include_telemetry and not events_sorted.empty:
        laps_by_ev = {k: v for k, v in laps.groupby("event_id")} if not laps.empty else {}
        segs_by_ev = {k: v for k, v in segments.groupby("event_id")} if not segments.empty else {}
        lc_by_ev = {k: v for k, v in lap_chart.groupby("event_id")} if not lap_chart.empty else {}

        for ev_row in events_sorted.itertuples(index=False):
            ev_id = str(ev_row.event_id)
            ev_laps = laps_by_ev.get(ev_id, pd.DataFrame())
            ev_segs = segs_by_ev.get(ev_id, pd.DataFrame())
            ev_lc = lc_by_ev.get(ev_id, pd.DataFrame())

            sess_payload: dict[str, Any] = {}
            ev_sids = set()
            if not ev_laps.empty:
                ev_sids.update(ev_laps["session_id"].unique())
            if not ev_segs.empty:
                ev_sids.update(ev_segs["session_id"].unique())
            if not ev_lc.empty:
                ev_sids.update(ev_lc["session_id"].unique())

            for sid in sorted(ev_sids):
                sl = ev_laps[ev_laps["session_id"] == sid] if not ev_laps.empty else pd.DataFrame()
                ss = ev_segs[ev_segs["session_id"] == sid] if not ev_segs.empty else pd.DataFrame()
                sc = ev_lc[ev_lc["session_id"] == sid] if not ev_lc.empty else pd.DataFrame()

                seg_labels: list[str] = []
                if not ss.empty:
                    lbl_map = (
                        ss[["segment_index", "segment_label"]]
                        .drop_duplicates()
                        .sort_values("segment_index")
                    )
                    seg_labels = [str(x) for x in lbl_map["segment_label"].tolist()]

                # Compact tuple format cuts payload ~4x over repeated object keys
                # laps:      [rider_id, lap_number, lap_time_ms, is_start_lap, is_outlier, lap_rank, pos_end]
                # segments:  [rider_id, lap_number, segment_index, segment_time_ms, segment_rank]
                # lap_chart: [rider_id, lap_number, position, pos_change]
                laps_arr = [
                    [
                        str(r.rider_id),
                        int(r.lap_number),
                        _clean_val(r.lap_time_ms),
                        1 if bool(r.is_start_lap) else 0,
                        1 if bool(r.is_outlier) else 0,
                        _clean_val(r.lap_rank_in_session),
                        _clean_val(r.position_end_of_lap),
                    ]
                    for r in sl.sort_values(["rider_id", "lap_number"]).itertuples(index=False)
                ] if not sl.empty else []

                segs_arr = [
                    [
                        str(r.rider_id),
                        int(r.lap_number),
                        int(r.segment_index),
                        _clean_val(r.segment_time_ms),
                        _clean_val(r.segment_rank_in_lap),
                    ]
                    for r in ss.sort_values(["rider_id", "lap_number", "segment_index"]).itertuples(index=False)
                ] if not ss.empty else []

                lc_arr = [
                    [
                        str(r.rider_id),
                        int(r.lap_number),
                        int(r.position),
                        int(r.pos_change_from_prev),
                    ]
                    for r in sc.sort_values(["rider_id", "lap_number"]).itertuples(index=False)
                ] if not sc.empty else []

                sess_payload[str(sid)] = {
                    "laps": laps_arr,
                    "seg_labels": seg_labels,
                    "segments": segs_arr,
                    "lap_chart": lc_arr,
                }

            tel_bytes += _write_json(
                output_dir / "telemetry" / f"{ev_id}.json",
                {"event_id": ev_id, "season": int(ev_row.season), "sessions": sess_payload},
            )
            tel_count += 1

    sizes["telemetry/*"] = tel_bytes

    # 5. health.json (QA monitor + season coverage)
    coverage_rows: list[dict[str, Any]] = []
    for yr in seasons:
        coverage_rows.append(
            {
                "season": yr,
                "rounds": int((events["season"] == yr).sum()) if not events.empty else 0,
                "sessions": int((sessions["season"] == yr).sum()) if not sessions.empty else 0,
                "results_rows": int((results["season"] == yr).sum()) if not results.empty else 0,
                "lap_rows": int((laps["season"] == yr).sum()) if not laps.empty else 0,
                "segment_rows": int((segments["season"] == yr).sum()) if not segments.empty else 0,
                "has_sectors": bool(not segments.empty and (segments["season"] == yr).any()),
            }
        )
    ok_n = int((manifest_df["qa_status"] == "ok").sum()) if not manifest_df.empty else 0
    warn_n = int((manifest_df["qa_status"].isin(["warning", "partial"])).sum()) if not manifest_df.empty else 0
    err_n = int((manifest_df["qa_status"].isin(["error", "fetch_failed", "parse_failed"])).sum()) if not manifest_df.empty else 0
    official_n = int(manifest_df["is_official"].fillna(False).sum()) if not manifest_df.empty else 0

    sizes["health.json"] = _write_json(
        output_dir / "health.json",
        {
            "summary": {
                "manifest_sheets": len(manifest_df),
                "official_sheets": official_n,
                "ok": ok_n,
                "warning": warn_n,
                "error": err_n,
            },
            "coverage": coverage_rows,
            "manifest": _df_to_table(
                manifest_df.sort_values("fetched_at_utc", ascending=False)
            ) if not manifest_df.empty else {"cols": [], "rows": []},
        },
    )

    # 6. manifest.json (lightweight contract index)
    event_index = [
        {
            "event_id": str(r.event_id),
            "season": int(r.season),
            "round_number": int(r.round_number),
            "event_name": str(r.event_name),
            "event_date": str(r.event_date),
            "format_type": str(r.format_type),
            "has_sectors": str(r.event_id) in events_with_sectors,
            "is_synthetic": bool(r.is_synthetic),
        }
        for r in events_sorted.itertuples(index=False)
    ] if not events_sorted.empty else []

    manifest_payload = {
        "schema_version": WEB_EXPORT_SCHEMA_VERSION,
        "generated_at_utc": datetime.now(UTC).isoformat(),
        "provenance": provenance,
        "seasons": seasons,
        "divisions": DIVISIONS,
        "has_sectors_by_season": has_sectors_by_season,
        "overrides_count": len(patches) + len(ev_meta) + len(aliases),
        "telemetry_exported": include_telemetry,
        "telemetry_files": tel_count,
        "row_counts": {
            "events": len(events),
            "sessions": len(sessions),
            "riders": len(riders),
            "lineups": len(lineups),
            "results": len(results),
            "laps": len(laps),
            "segments": len(segments),
            "lap_chart": len(lap_chart),
            "standings": len(standings),
        },
        "sizes_bytes": sizes,
        "event_index": event_index,
    }
    sizes["manifest.json"] = _write_json(output_dir / "manifest.json", manifest_payload)

    # Optional copy into web/public/data/v1 for Vite dev & static builds
    if sync_public_dir is not None:
        if sync_public_dir.exists():
            shutil.rmtree(sync_public_dir)
        shutil.copytree(output_dir, sync_public_dir)

    return manifest_payload
