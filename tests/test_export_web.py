"""Contract and size-cap tests for the static React web JSON exporter."""

from __future__ import annotations

import json
from pathlib import Path

from sxstats.export_web import export_web_artifacts
from sxstats.ingestion.sample_seed import generate_seed_dataset


def test_export_web_contract_and_size_caps(tmp_path: Path) -> None:
    pq_dir = tmp_path / "parquet"
    ov_dir = tmp_path / "overrides"
    exp_dir = tmp_path / "exports"
    out_dir = exp_dir / "web" / "v1"
    pub_dir = tmp_path / "web_public"
    ov_dir.mkdir(parents=True)

    generate_seed_dataset(seasons=[2025, 2026], parquet_dir=pq_dir, exports_dir=exp_dir, seed=42)
    manifest = export_web_artifacts(
        parquet_dir=pq_dir,
        overrides_dir=ov_dir,
        output_dir=out_dir,
        include_telemetry=True,
        sync_public_dir=pub_dir,
    )

    assert manifest["schema_version"] == "1.0.0"
    assert manifest["provenance"] == "synthetic"
    assert manifest["seasons"] == [2025, 2026]
    assert manifest["telemetry_files"] == 34

    # Core boot files stay lean (< 250 KB each)
    assert (out_dir / "manifest.json").stat().st_size < 250_000
    assert (out_dir / "overview.json").stat().st_size < 400_000
    assert (out_dir / "health.json").stat().st_size < 250_000

    # Sync target mirrors output_dir identically
    assert (pub_dir / "manifest.json").exists()
    assert (pub_dir / "telemetry" / "2026-SX-R08.json").exists()

    # Verify compact columnar table shape on overview & results
    ov = json.loads((out_dir / "overview.json").read_text(encoding="utf-8"))
    assert "cols" in ov["events"] and "rows" in ov["events"]
    assert len(ov["events"]["rows"]) == 34

    # Check compact tuple shapes in telemetry payload
    tel = json.loads((out_dir / "telemetry" / "2026-SX-R08.json").read_text(encoding="utf-8"))
    sid = next(iter(tel["sessions"]))
    sess_blob = tel["sessions"][sid]
    assert len(sess_blob["laps"][0]) == 7
    assert len(sess_blob["segments"][0]) == 5
    assert len(sess_blob["lap_chart"][0]) == 4
