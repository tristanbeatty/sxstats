"""Pipeline orchestrator: discover -> SHA-256 hash-diff -> parse -> QA -> Parquet + exports."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from sxstats.config import EXPORTS_DIR, MIN_SEASON, OVERRIDES_DIR, PARQUET_DIR, PARSER_VERSION
from sxstats.db import read_parquet_table, write_parquet_table
from sxstats.ingestion.ama_legacy_adapter import AMALegacyAdapter
from sxstats.ingestion.base import BaseSourceAdapter, EventDescriptor
from sxstats.ingestion.http_client import PoliteHTTPClient
from sxstats.ingestion.qa import tag_lap_flags, validate_session_data
from sxstats.ingestion.smx_portal_adapter import SMXPortalAdapter
from sxstats.ingestion.standings_engine import compute_standings


def default_adapters(http_client: PoliteHTTPClient | None = None) -> list[BaseSourceAdapter]:
    client = http_client or PoliteHTTPClient()
    return [AMALegacyAdapter(http_client=client), SMXPortalAdapter(http_client=client)]


def should_fetch_sheet(
    source_url: str,
    new_sha256: str | None,
    manifest_df: pd.DataFrame,
    force_reparse: bool = False,
) -> bool:
    """Return True if a sheet is new, revised (different SHA-256), or parser upgraded."""
    if force_reparse or manifest_df.empty:
        return True
    hit = manifest_df[manifest_df["source_url"] == source_url]
    if hit.empty:
        return True
    if new_sha256 and str(hit["content_sha256"].iloc[-1]) != new_sha256:
        return True
    if str(hit["parser_version"].iloc[-1]) != PARSER_VERSION:
        return True
    return False


def export_lightweight_snapshots(
    parquet_dir: Path = PARQUET_DIR,
    exports_dir: Path = EXPORTS_DIR,
) -> None:
    """Write small, GitHub-friendly CSV/JSON summaries alongside Parquet datasets."""
    exports_dir.mkdir(parents=True, exist_ok=True)
    standings = read_parquet_table("standings", parquet_dir=parquet_dir, apply_overrides=True)
    events = read_parquet_table("events", parquet_dir=parquet_dir, apply_overrides=True)
    if not standings.empty:
        standings.to_csv(exports_dir / "standings_summary.csv", index=False)
    if not events.empty:
        events.to_json(exports_dir / "events_summary.json", orient="records", indent=2)


def run_ingestion_pipeline(
    seasons: list[int] | None = None,
    series_filter: list[str] | None = None,
    round_filter: int | None = None,
    force_reparse: bool = False,
    dry_run: bool = False,
    parquet_dir: Path = PARQUET_DIR,
    overrides_dir: Path = OVERRIDES_DIR,
    exports_dir: Path = EXPORTS_DIR,
    adapters: list[BaseSourceAdapter] | None = None,
) -> dict[str, Any]:
    """Run incremental live discovery & ingestion across configured source adapters.

    Never modifies `data/overrides/`. Safe for daily GitHub Actions cron execution.
    """
    current_year = datetime.now(UTC).year
    target_seasons = sorted({int(y) for y in (seasons or [current_year]) if int(y) >= MIN_SEASON})
    if not target_seasons:
        target_seasons = [current_year]

    active_adapters = adapters if adapters is not None else default_adapters()
    manifest_df = read_parquet_table("raw_manifest", parquet_dir=parquet_dir, apply_overrides=False)

    summary: dict[str, Any] = {
        "seasons": target_seasons,
        "events_discovered": 0,
        "sheets_seen": 0,
        "sheets_updated": 0,
        "sheets_skipped": 0,
        "sheets_failed": 0,
        "dry_run": dry_run,
        "errors": [],
    }

    discovered_events: list[EventDescriptor] = []
    new_manifest_rows: list[dict[str, Any]] = []
    parsed_buckets: dict[str, list[pd.DataFrame]] = {
        "results": [],
        "laps": [],
        "segments": [],
        "lap_chart": [],
    }

    series_filter = [s.upper() for s in (series_filter or ["SX"])]
    for adapter in active_adapters:
        evs = adapter.discover_events(target_seasons, series_filter=series_filter)
        if round_filter is not None:
            evs = [e for e in evs if e.round_number == round_filter]
        discovered_events.extend(evs)

        for ev in evs:
            sheets = adapter.list_sheets(ev)
            for sheet in sheets:
                summary["sheets_seen"] += 1
                if not force_reparse and not should_fetch_sheet(sheet.source_url, None, manifest_df):
                    summary["sheets_skipped"] += 1
                    continue
                if dry_run:
                    continue

                pr = adapter.fetch_and_parse(sheet, force=force_reparse)
                if pr.qa_status in {"fetch_failed", "parse_failed"}:
                    summary["sheets_failed"] += 1
                    summary["errors"].append(f"{sheet.source_url}: {pr.qa_notes}")
                else:
                    # Only treat as updated if content SHA changed or newly seen
                    if not should_fetch_sheet(sheet.source_url, pr.content_sha256, manifest_df, force_reparse=force_reparse):
                        summary["sheets_skipped"] += 1
                        continue
                    summary["sheets_updated"] += 1

                rec_count = 0
                for tname, df in pr.tables.items():
                    if tname in parsed_buckets and not df.empty:
                        parsed_buckets[tname].append(df)
                        rec_count += len(df)

                qa = validate_session_data(
                    results_df=pr.tables.get("results"),
                    laps_df=pr.tables.get("laps"),
                    segments_df=pr.tables.get("segments"),
                    lap_chart_df=pr.tables.get("lap_chart"),
                )
                qa_status = pr.qa_status if pr.qa_status != "ok" else qa.status
                qa_notes = pr.qa_notes or qa.summary()

                new_manifest_rows.append(
                    {
                        "source_url": sheet.source_url,
                        "event_id": ev.event_id,
                        "season": ev.season,
                        "series": ev.series,
                        "sheet_type": sheet.sheet_type,
                        "content_sha256": pr.content_sha256,
                        "is_official": sheet.is_official,
                        "fetched_at_utc": datetime.now(UTC).isoformat(),
                        "parser_version": PARSER_VERSION,
                        "qa_status": qa_status,
                        "qa_notes": qa_notes,
                        "record_count": rec_count,
                    }
                )

    summary["events_discovered"] = len(discovered_events)

    if dry_run:
        return summary

    # Persist any updated tables cleanly, merging by natural keys & keeping manual_overrides intact
    touched_seasons: set[int] = set()
    key_map = {
        "results": ["session_id", "rider_id"],
        "laps": ["session_id", "rider_id", "lap_number"],
        "segments": ["session_id", "rider_id", "lap_number", "segment_index"],
        "lap_chart": ["session_id", "rider_id", "lap_number"],
    }
    for tname, frames in parsed_buckets.items():
        if not frames:
            continue
        new_df = pd.concat(frames, ignore_index=True)
        if tname == "laps":
            new_df = tag_lap_flags(new_df)
        seasons_in_new = sorted({int(s) for s in new_df["season"].dropna().unique()})
        touched_seasons.update(seasons_in_new)
        existing = read_parquet_table(tname, parquet_dir=parquet_dir, seasons=seasons_in_new, apply_overrides=False)
        merged = pd.concat([existing, new_df], ignore_index=True).drop_duplicates(
            subset=key_map[tname], keep="last"
        )
        write_parquet_table(tname, merged, parquet_dir=parquet_dir, replace_seasons=seasons_in_new)

    if new_manifest_rows:
        m_df = pd.concat([manifest_df, pd.DataFrame(new_manifest_rows)], ignore_index=True)
        m_df = m_df.drop_duplicates(subset=["source_url"], keep="last")
        write_parquet_table("raw_manifest", m_df, parquet_dir=parquet_dir)

    if touched_seasons:
        ts_list = sorted(touched_seasons)
        ev_all = read_parquet_table("events", parquet_dir=parquet_dir, seasons=ts_list, apply_overrides=False)
        sess_all = read_parquet_table("sessions", parquet_dir=parquet_dir, seasons=ts_list, apply_overrides=False)
        res_all = read_parquet_table("results", parquet_dir=parquet_dir, seasons=ts_list, apply_overrides=False)
        st_df = compute_standings(ev_all, sess_all, res_all)
        if not st_df.empty:
            write_parquet_table("standings", st_df, parquet_dir=parquet_dir, replace_seasons=ts_list)
        export_lightweight_snapshots(parquet_dir=parquet_dir, exports_dir=exports_dir)

    return summary
