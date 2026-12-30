"""Regression QA assertions against the backfilled real 2023-2026 AMA Supercross dataset."""

from __future__ import annotations

import pytest

from sxstats.config import PARQUET_DIR
from sxstats.db import run_readonly_sql


def _has_real_data() -> bool:
    ev_dir = PARQUET_DIR / "events"
    return (ev_dir / "season=2026" / "part.parquet").exists() and (ev_dir / "season=2025" / "part.parquet").exists()


pytestmark = pytest.mark.skipif(not _has_real_data(), reason="Real 2023-2026 Parquet dataset not present")


def test_all_68_rounds_are_real_and_complete() -> None:
    df = run_readonly_sql(
        "SELECT season, COUNT(*) AS rounds, SUM(CASE WHEN is_synthetic THEN 1 ELSE 0 END) AS synth FROM v_events GROUP BY 1 ORDER BY 1"
    )
    assert list(df["season"]) == [2023, 2024, 2025, 2026]
    assert list(df["rounds"]) == [17, 17, 17, 17]
    assert df["synth"].fillna(0).sum() == 0

    missing = run_readonly_sql(
        "SELECT e.event_id FROM v_events e LEFT JOIN v_sessions s ON e.event_id = s.event_id AND s.is_points_paying = TRUE GROUP BY 1 HAVING COUNT(s.session_id) != 2"
    )
    assert missing.empty


def test_2026_daytona_round_8_exact_results_and_standings() -> None:
    res = run_readonly_sql(
        """
        SELECT position, bike_number, rider_name, oem, team, points_earned, holeshot, holeshot_source
        FROM v_results
        WHERE session_id = '2026-SX-R08-450-main_event'
        ORDER BY position
        LIMIT 5
        """
    )
    assert list(res["rider_name"]) == [
        "Eli Tomac",
        "Hunter Lawrence",
        "Ken Roczen",
        "Cooper Webb",
        "Joey Savatgy",
    ]
    assert res.loc[0, "oem"] == "KTM"
    assert res.loc[0, "team"] == "Red Bull KTM Factory Racing"
    assert int(res.loc[0, "points_earned"]) == 25
    assert bool(res.loc[1, "holeshot"]) is True
    assert res.loc[1, "holeshot_source"] == "official"

    st = run_readonly_sql(
        """
        SELECT rank, rider_name, cumulative_points
        FROM v_standings
        WHERE season = 2026 AND round_number = 8 AND championship_division = '450SX'
        ORDER BY rank
        LIMIT 2
        """
    )
    assert list(st["rider_name"]) == ["Hunter Lawrence", "Eli Tomac"]
    assert list(st["cumulative_points"]) == [171, 170]


def test_2025_tampa_and_championship_totals() -> None:
    tampa = run_readonly_sql(
        "SELECT position, rider_name, oem FROM v_results WHERE session_id = '2025-SX-R05-450-main_event' ORDER BY position LIMIT 2"
    )
    assert list(tampa["rider_name"]) == ["Malcolm Stewart", "Cooper Webb"]
    assert tampa.loc[0, "oem"] == "Husqvarna"

    st = run_readonly_sql(
        """
        SELECT rank, rider_name, oem, cumulative_points
        FROM v_standings
        WHERE season = 2025 AND round_number = 17 AND championship_division = '450SX'
        ORDER BY rank
        LIMIT 2
        """
    )
    assert list(st["rider_name"]) == ["Cooper Webb", "Chase Sexton"]
    assert list(st["cumulative_points"]) == [365, 363]


def test_no_duplicate_main_positions() -> None:
    dups = run_readonly_sql(
        """
        SELECT COUNT(*) AS dup_pos FROM (
            SELECT session_id, position, COUNT(*) AS c
            FROM v_results
            WHERE (session_id LIKE '%main_event' OR session_id LIKE '%tc_overall') AND position > 0
            GROUP BY 1, 2
            HAVING c > 1
        )
        """
    )
    assert int(dups["dup_pos"].iloc[0]) == 0
