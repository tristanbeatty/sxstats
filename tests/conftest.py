"""Shared pytest fixtures for sxstats tests."""

from __future__ import annotations

import pandas as pd
import pytest


@pytest.fixture
def sample_results_df() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {
                "session_id": "2025-SX-R01-450-main_event",
                "event_id": "2025-SX-R01",
                "season": 2025,
                "series": "SX",
                "championship_division": "450SX",
                "rider_id": "jett-lawrence",
                "rider_name": "Jett Lawrence",
                "position": 1,
                "bike_number": "18",
                "oem": "Honda",
                "team": "Team Honda HRC",
                "status": "FIN",
                "laps_completed": 20,
                "total_time_ms": 1_060_000,
                "gap_leader_ms": 0,
                "interval_ms": 0,
                "best_lap_ms": 51_200,
                "best_lap_num": 5,
                "avg_lap_ms": 53_000,
                "points_earned": 25,
                "holeshot": False,
                "holeshot_source": "unknown",
                "penalty_note": "",
                "has_manual_override": False,
                "is_synthetic": False,
            },
            {
                "session_id": "2025-SX-R01-450-main_event",
                "event_id": "2025-SX-R01",
                "season": 2025,
                "series": "SX",
                "championship_division": "450SX",
                "rider_id": "chase-sexton",
                "rider_name": "Chase Sexton",
                "position": 2,
                "bike_number": "4",
                "oem": "KTM",
                "team": "Red Bull KTM",
                "status": "FIN",
                "laps_completed": 20,
                "total_time_ms": 1_063_500,
                "gap_leader_ms": 3_500,
                "interval_ms": 3_500,
                "best_lap_ms": 51_500,
                "best_lap_num": 7,
                "avg_lap_ms": 53_175,
                "points_earned": 22,
                "holeshot": True,
                "holeshot_source": "official",
                "penalty_note": "",
                "has_manual_override": False,
                "is_synthetic": False,
            },
        ]
    )
