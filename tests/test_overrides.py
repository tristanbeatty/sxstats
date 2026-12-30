"""Verifies manual overrides survive full raw Parquet rewrites/re-ingestion."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from sxstats.db import read_parquet_table, write_parquet_table
from sxstats.ingestion.overrides import save_alias_entry, upsert_event_metadata, upsert_result_patch


def test_overrides_persist_across_raw_reingestion(tmp_path: Path, sample_results_df: pd.DataFrame) -> None:
    pq_dir = tmp_path / "parquet"
    ov_dir = tmp_path / "overrides"
    ov_dir.mkdir(parents=True)

    # 1. Write initial raw Parquet
    write_parquet_table("results", sample_results_df, parquet_dir=pq_dir, replace_seasons=[2025])

    # 2. Save manual override: Jett awarded holeshot + penalty note
    upsert_result_patch(
        "2025-SX-R01-450-main_event",
        "jett-lawrence",
        {"holeshot": True, "holeshot_source": "manual", "penalty_note": "Confirmed on broadcast"},
        reason="Broadcast review",
        overrides_dir=ov_dir,
    )

    # 3. Simulate full raw re-ingestion overwriting season=2025 Parquet (holeshot=False again in raw!)
    raw_reingest = sample_results_df.copy()
    raw_reingest.loc[raw_reingest["rider_id"] == "jett-lawrence", "holeshot"] = False
    raw_reingest.loc[raw_reingest["rider_id"] == "jett-lawrence", "penalty_note"] = ""
    write_parquet_table("results", raw_reingest, parquet_dir=pq_dir, replace_seasons=[2025])

    # 4. Raw read shows original unpatched data; curated read ALWAYS preserves the override
    raw_df = read_parquet_table("results", parquet_dir=pq_dir, seasons=[2025], apply_overrides=False, overrides_dir=ov_dir)
    cur_df = read_parquet_table("results", parquet_dir=pq_dir, seasons=[2025], apply_overrides=True, overrides_dir=ov_dir)

    assert bool(raw_df[raw_df["rider_id"] == "jett-lawrence"]["holeshot"].iloc[0]) is False
    jett_cur = cur_df[cur_df["rider_id"] == "jett-lawrence"].iloc[0]
    assert bool(jett_cur["holeshot"]) is True
    assert jett_cur["holeshot_source"] == "manual"
    assert jett_cur["penalty_note"] == "Confirmed on broadcast"
    assert bool(jett_cur["has_manual_override"]) is True


def test_event_metadata_and_alias_overrides(tmp_path: Path, sample_results_df: pd.DataFrame) -> None:
    pq_dir = tmp_path / "parquet"
    ov_dir = tmp_path / "overrides"
    ov_dir.mkdir(parents=True)

    events = pd.DataFrame(
        [
            {
                "event_id": "2025-SX-R01",
                "season": 2025,
                "series": "SX",
                "round_number": 1,
                "event_name": "2025 Anaheim 1",
                "event_date": "2025-01-11",
                "venue": "Angel Stadium",
                "city_state": "Anaheim, CA",
                "format_type": "standard_sx",
                "points_multiplier": 1.0,
                "roof_type": "Open",
                "dirt_notes": "",
                "weather_summary": "",
                "is_synthetic": False,
            }
        ]
    )
    write_parquet_table("events", events, parquet_dir=pq_dir, replace_seasons=[2025])
    upsert_event_metadata("2025-SX-R01", {"dirt_notes": "Deep rutted clay", "weather_summary": "58F Mudder"}, overrides_dir=ov_dir)

    res = sample_results_df.copy()
    res.loc[0, "rider_name"] = "J. Lawrence"
    res.loc[0, "rider_id"] = "j-lawrence"
    write_parquet_table("results", res, parquet_dir=pq_dir, replace_seasons=[2025])
    save_alias_entry("J. Lawrence", "jett-lawrence", overrides_dir=ov_dir)

    ev_cur = read_parquet_table("events", parquet_dir=pq_dir, seasons=[2025], apply_overrides=True, overrides_dir=ov_dir)
    assert ev_cur.loc[0, "dirt_notes"] == "Deep rutted clay"
    assert ev_cur.loc[0, "weather_summary"] == "58F Mudder"

    res_cur = read_parquet_table("results", parquet_dir=pq_dir, seasons=[2025], apply_overrides=True, overrides_dir=ov_dir)
    assert res_cur.loc[0, "rider_id"] == "jett-lawrence"
