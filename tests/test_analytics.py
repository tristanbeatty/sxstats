"""Tests for ideal lap, clean-lap outlier tagging, passes made, and clinching math."""

from __future__ import annotations

import pandas as pd

from sxstats.analytics.championship import compute_clinching_status
from sxstats.analytics.race_metrics import compute_lap_flow_metrics
from sxstats.analytics.rider_metrics import compute_lap_consistency, compute_theoretical_ideal_laps
from sxstats.ingestion.qa import tag_lap_flags


def test_clean_lap_outlier_tagging_and_ideal_lap() -> None:
    laps = pd.DataFrame(
        [
            {"session_id": "S1", "rider_id": "r1", "lap_number": 1, "lap_time_ms": 59_000},  # start lap
            {"session_id": "S1", "rider_id": "r1", "lap_number": 2, "lap_time_ms": 52_000},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 3, "lap_time_ms": 52_200},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 4, "lap_time_ms": 52_400},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 5, "lap_time_ms": 88_000},  # crash spike
        ]
    )
    tagged = tag_lap_flags(laps, outlier_factor=1.35)
    assert bool(tagged.loc[tagged["lap_number"] == 1, "is_outlier"].iloc[0]) is True
    assert bool(tagged.loc[tagged["lap_number"] == 5, "is_outlier"].iloc[0]) is True
    assert bool(tagged.loc[tagged["lap_number"] == 2, "is_outlier"].iloc[0]) is False

    cons = compute_lap_consistency(tagged, clean_only=True)
    assert cons.iloc[0]["valid_laps"] == 3
    assert cons.iloc[0]["degradation_ms_per_lap"] == 200.0

    # Segments: lap 2 has faster S1, lap 3 has faster S2 -> ideal lap beats actual best (52_000)
    segs = pd.DataFrame(
        [
            {"session_id": "S1", "rider_id": "r1", "lap_number": 2, "segment_index": 1, "segment_label": "S1", "segment_time_ms": 25_000},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 2, "segment_index": 2, "segment_label": "S2", "segment_time_ms": 27_000},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 3, "segment_index": 1, "segment_label": "S1", "segment_time_ms": 26_200},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 3, "segment_index": 2, "segment_label": "S2", "segment_time_ms": 26_000},
        ]
    )
    ideal = compute_theoretical_ideal_laps(tagged, segs, clean_only=True)
    assert ideal.iloc[0]["ideal_lap_ms"] == 51_000
    assert ideal.iloc[0]["potential_gain_ms"] == 1_000


def test_lap_flow_and_clinching_math() -> None:
    lc = pd.DataFrame(
        [
            {"session_id": "S1", "rider_id": "r1", "lap_number": 1, "position": 3, "pos_change_from_prev": 0},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 2, "position": 2, "pos_change_from_prev": 1},
            {"session_id": "S1", "rider_id": "r1", "lap_number": 3, "position": 1, "pos_change_from_prev": 1},
        ]
    )
    flow = compute_lap_flow_metrics(lc)
    assert int(flow.iloc[0]["laps_led"]) == 1
    assert int(flow.iloc[0]["net_positions_gained"]) == 2
    assert int(flow.iloc[0]["positions_gained_total"]) == 2

    snap = pd.DataFrame(
        [
            {"rank": 1, "rider_id": "a", "rider_name": "A", "cumulative_points": 200},
            {"rank": 2, "rider_id": "b", "rider_name": "B", "cumulative_points": 140},
            {"rank": 3, "rider_id": "c", "rider_name": "C", "cumulative_points": 100},
        ]
    )
    # 2 rounds remaining x 25 pts = 50 max -> A already clinched over B (200 > 140 + 50)!
    cl = compute_clinching_status(snap, remaining_rounds=2, max_points_per_round=25)
    assert bool(cl.iloc[0]["title_clinched"]) is True
    assert bool(cl.iloc[1]["eliminated"]) is True
    assert cl.iloc[0]["status_label"] == "CLINCHED"
