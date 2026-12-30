"""CLI entrypoint for live Supercross ingestion, seeding, and GitHub Actions automation."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from sxstats.config import ensure_data_dirs  # noqa: E402
from sxstats.export_web import DEFAULT_WEB_PUBLIC_DIR, export_web_artifacts  # noqa: E402
from sxstats.ingestion.pipeline import run_ingestion_pipeline  # noqa: E402
from sxstats.ingestion.sample_seed import generate_seed_dataset  # noqa: E402
from sxstats.ingestion.smx_web_adapter import ingest_live_supercross  # noqa: E402


def _parse_seasons(raw: str | None) -> list[int] | None:
    if not raw or not raw.strip():
        return None
    return [int(tok.strip()) for tok in raw.split(",") if tok.strip()]


def main() -> int:
    parser = argparse.ArgumentParser(description="Run sxstats Supercross ingestion or seed generation.")
    parser.add_argument(
        "--mode",
        choices=["incremental", "backfill", "single-round", "seed", "legacy-pdf", "export-web"],
        default="incremental",
        help="Execution mode.",
    )
    parser.add_argument("--no-telemetry", action="store_true", help="Skip heavy per-round telemetry JSON slices.")
    parser.add_argument("--sync-web-public", action="store_true", help="Copy exported JSONs into web/public/data/v1.")
    parser.add_argument("--season", type=str, default=os.environ.get("SXSTATS_SEASONS", ""))
    parser.add_argument("--series", type=str, default="SX", help="Series code (Supercross: SX).")
    parser.add_argument("--round", type=int, default=None, help="Round number for single-round mode.")
    parser.add_argument("--no-sectors", action="store_true", help="Skip LiveTime S1..S8 sector fetch.")
    parser.add_argument("--mains-only", action="store_true", help="Skip heats/LCQ to speed up bulk runs.")
    parser.add_argument(
        "--replace-synthetic",
        action="store_true",
        help="Purge is_synthetic=True rows for the touched seasons while keeping real data and overrides.",
    )
    parser.add_argument(
        "--force-reparse",
        action="store_true",
        default=os.environ.get("SXSTATS_FORCE_REPARSE", "").lower() in {"1", "true", "yes"},
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    ensure_data_dirs()

    if args.mode == "export-web":
        sync_target = DEFAULT_WEB_PUBLIC_DIR if args.sync_web_public else None
        manifest = export_web_artifacts(
            include_telemetry=not args.no_telemetry,
            sync_public_dir=sync_target,
        )
        print(json.dumps({
            "mode": "export-web",
            "provenance": manifest["provenance"],
            "seasons": manifest["seasons"],
            "telemetry_files": manifest["telemetry_files"],
            "sizes_bytes": manifest["sizes_bytes"],
        }, indent=2))
        return 0

    if args.mode == "seed":
        seasons = _parse_seasons(args.season) or [2023, 2024, 2025, 2026]
        counts = generate_seed_dataset(seasons=seasons)
        print(json.dumps({"mode": "seed", "seasons": seasons, "counts": counts}, indent=2))
        return 0

    if args.mode == "legacy-pdf":
        seasons = _parse_seasons(args.season)
        series_filter = [args.series.upper()] if args.series.strip() else None
        result = run_ingestion_pipeline(
            seasons=seasons,
            series_filter=series_filter,
            round_filter=args.round,
            force_reparse=args.force_reparse,
            dry_run=args.dry_run,
        )
        print(json.dumps(result, indent=2))
        return 0

    # Live Supercross ingestion (supermotocross.com + LiveTime S1..S8 sectors)
    if args.mode == "backfill":
        seasons = _parse_seasons(args.season) or [2023, 2024, 2025, 2026]
    elif args.mode == "single-round":
        seasons = _parse_seasons(args.season) or [2026]
    else:
        from datetime import UTC, datetime

        seasons = _parse_seasons(args.season) or [datetime.now(UTC).year]

    if args.dry_run:
        from sxstats.ingestion.http_client import PoliteHTTPClient
        from sxstats.ingestion.smx_web_adapter import discover_sx_events

        with PoliteHTTPClient(min_interval_sec=0.2) as client:
            evs = discover_sx_events(client, seasons=seasons)
            if args.round is not None:
                evs = [e for e in evs if e["round_number"] == args.round]
        print(json.dumps({"dry_run": True, "seasons": seasons, "events_discovered": len(evs), "sample": evs[:5]}, indent=2))
        return 0

    result = ingest_live_supercross(
        seasons=seasons,
        round_filter=args.round,
        include_sectors=not args.no_sectors,
        include_support_sessions=not args.mains_only,
        replace_synthetic=args.replace_synthetic,
        force_refresh=args.force_reparse,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
