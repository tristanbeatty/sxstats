"""Tests SHA-256 skip logic and revision overwriting via a fake source adapter."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from sxstats.ingestion.base import BaseSourceAdapter, EventDescriptor, ParseResult, SheetDescriptor
from sxstats.ingestion.pipeline import run_ingestion_pipeline


class FakeAdapter(BaseSourceAdapter):
    name = "fake"

    def __init__(self, sha: str, df: pd.DataFrame) -> None:
        self.sha = sha
        self.df = df
        self.fetch_calls = 0

    def supports_season(self, season: int, series: str) -> bool:
        return season == 2025

    def discover_events(self, seasons: list[int], series_filter: list[str] | None = None) -> list[EventDescriptor]:
        return [
            EventDescriptor(
                event_id="2025-SX-R01",
                season=2025,
                series="SX",
                round_number=1,
                event_name="2025 Anaheim 1",
                event_date="2025-01-11",
            )
        ]

    def list_sheets(self, event: EventDescriptor) -> list[SheetDescriptor]:
        return [
            SheetDescriptor(
                source_url="https://example.invalid/a1_results.pdf",
                event_id=event.event_id,
                season=event.season,
                series=event.series,
                race_class="450",
                championship_division="450SX",
                session_type="main_event",
                session_name="450SX Main Event",
                sheet_type="results",
                is_official=False,
                is_points_paying=True,
                session_id="2025-SX-R01-450-main_event",
            )
        ]

    def fetch_and_parse(self, sheet: SheetDescriptor, force: bool = False) -> ParseResult:
        self.fetch_calls += 1
        return ParseResult(
            sheet=sheet,
            content_sha256=self.sha,
            tables={"results": self.df.copy()},
            qa_status="ok",
        )


def test_pipeline_skips_unchanged_and_updates_revision(tmp_path: Path, sample_results_df: pd.DataFrame) -> None:
    pq_dir = tmp_path / "parquet"
    ov_dir = tmp_path / "overrides"
    exp_dir = tmp_path / "exports"
    ov_dir.mkdir()

    # Run 1: new sheet -> ingested
    a1 = FakeAdapter(sha="hash_v1", df=sample_results_df)
    s1 = run_ingestion_pipeline(
        seasons=[2025], parquet_dir=pq_dir, overrides_dir=ov_dir, exports_dir=exp_dir, adapters=[a1]
    )
    assert s1["sheets_updated"] == 1
    assert s1["sheets_skipped"] == 0

    # Run 2: same URL & manifest already recorded -> skipped with zero re-fetch
    a2 = FakeAdapter(sha="hash_v1", df=sample_results_df)
    s2 = run_ingestion_pipeline(
        seasons=[2025], parquet_dir=pq_dir, overrides_dir=ov_dir, exports_dir=exp_dir, adapters=[a2]
    )
    assert s2["sheets_updated"] == 0
    assert s2["sheets_skipped"] == 1
    assert a2.fetch_calls == 0

    # Run 3: force_reparse with revised official SHA-256 -> updates cleanly
    rev_df = sample_results_df.copy()
    rev_df.loc[0, "penalty_note"] = "Official revision"
    a3 = FakeAdapter(sha="hash_v2", df=rev_df)
    s3 = run_ingestion_pipeline(
        seasons=[2025],
        force_reparse=True,
        parquet_dir=pq_dir,
        overrides_dir=ov_dir,
        exports_dir=exp_dir,
        adapters=[a3],
    )
    assert s3["sheets_updated"] == 1
    assert a3.fetch_calls == 1
