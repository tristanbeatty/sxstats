"""Tests for AMA Supercross scoring: 2023 vs 2024+, Triple Crown, Showdowns, and multipliers."""

from __future__ import annotations

import pandas as pd

from sxstats.ingestion.standings_engine import compute_standings, score_olympic_combined


def test_olympic_triple_crown_tiebreaker() -> None:
    df = pd.DataFrame(
        [
            {"event_id": "E1", "rider_id": "a", "rider_name": "Rider A", "bike_number": "1", "oem": "Honda", "team": "T1", "championship_division": "450SX", "session_type": "tc_race_1", "position": 1},
            {"event_id": "E1", "rider_id": "a", "rider_name": "Rider A", "bike_number": "1", "oem": "Honda", "team": "T1", "championship_division": "450SX", "session_type": "tc_race_2", "position": 2},
            {"event_id": "E1", "rider_id": "a", "rider_name": "Rider A", "bike_number": "1", "oem": "Honda", "team": "T1", "championship_division": "450SX", "session_type": "tc_race_3", "position": 3},
            {"event_id": "E1", "rider_id": "b", "rider_name": "Rider B", "bike_number": "2", "oem": "KTM", "team": "T2", "championship_division": "450SX", "session_type": "tc_race_1", "position": 3},
            {"event_id": "E1", "rider_id": "b", "rider_name": "Rider B", "bike_number": "2", "oem": "KTM", "team": "T2", "championship_division": "450SX", "session_type": "tc_race_2", "position": 2},
            {"event_id": "E1", "rider_id": "b", "rider_name": "Rider B", "bike_number": "2", "oem": "KTM", "team": "T2", "championship_division": "450SX", "session_type": "tc_race_3", "position": 1},
        ]
    )
    overall = score_olympic_combined(df, tie_breaker_session_type="tc_race_3")
    assert overall.iloc[0]["rider_id"] == "b"
    assert overall.iloc[0]["overall_position"] == 1


def test_sx_2023_vs_2024_points_and_custom_multipliers() -> None:
    events_2023 = pd.DataFrame(
        [{"event_id": "2023-SX-R01", "season": 2023, "series": "SX", "round_number": 1, "event_date": "2023-01-07", "points_multiplier": 1.0, "format_type": "standard_sx", "is_synthetic": False}]
    )
    sess_2023 = pd.DataFrame(
        [{"session_id": "2023-SX-R01-450-main_event", "event_id": "2023-SX-R01", "session_type": "main_event", "is_points_paying": True}]
    )
    res_2023 = pd.DataFrame(
        [{"session_id": "2023-SX-R01-450-main_event", "event_id": "2023-SX-R01", "season": 2023, "series": "SX", "championship_division": "450SX", "rider_id": "a", "rider_name": "A", "position": 1, "oem": "Yamaha", "team": "Star", "status": "FIN", "points_earned": None, "is_synthetic": False}]
    )
    st_2023 = compute_standings(events_2023, sess_2023, res_2023, prefer_official_points=False)
    assert int(st_2023.iloc[0]["cumulative_points"]) == 26  # 2023 SX awards 26 pts for P1

    events = pd.DataFrame(
        [
            {"event_id": "2025-SX-R01", "season": 2025, "series": "SX", "round_number": 1, "event_date": "2025-01-11", "points_multiplier": 1.0, "format_type": "standard_sx", "is_synthetic": False},
            {"event_id": "2025-SX-R02", "season": 2025, "series": "SX", "round_number": 2, "event_date": "2025-01-18", "points_multiplier": 2.0, "format_type": "standard_sx", "is_synthetic": False},
            {"event_id": "2025-SX-R03", "season": 2025, "series": "SX", "round_number": 3, "event_date": "2025-01-25", "points_multiplier": 3.0, "format_type": "standard_sx", "is_synthetic": False},
        ]
    )
    sessions = pd.DataFrame(
        [
            {"session_id": f"2025-SX-R0{i}-450-main_event", "event_id": f"2025-SX-R0{i}", "session_type": "main_event", "is_points_paying": True}
            for i in (1, 2, 3)
        ]
    )
    results = pd.DataFrame(
        [
            {"session_id": f"2025-SX-R0{i}-450-main_event", "event_id": f"2025-SX-R0{i}", "season": 2025, "series": "SX", "championship_division": "450SX", "rider_id": "a", "rider_name": "A", "position": 1, "oem": "Honda", "team": "HRC", "status": "FIN", "points_earned": None, "is_synthetic": False}
            for i in (1, 2, 3)
        ]
    )
    st = compute_standings(events, sessions, results, prefer_official_points=False, apply_event_multiplier=True)
    assert int(st[st["round_number"] == 3].iloc[0]["cumulative_points"]) == 150

    st_drop = compute_standings(
        events, sessions, results, custom_points_table=[25, 22, 20], drop_worst_rounds=1, apply_event_multiplier=True
    )
    assert int(st_drop[st_drop["round_number"] == 3].iloc[0]["cumulative_points"]) == 125

    st_no_mult = compute_standings(
        events, sessions, results, custom_points_table=[25, 22, 20], drop_worst_rounds=0, apply_event_multiplier=False
    )
    assert int(st_no_mult[st_no_mult["round_number"] == 3].iloc[0]["cumulative_points"]) == 75


def test_east_west_showdown_divisions_stay_separate() -> None:
    events = pd.DataFrame(
        [{"event_id": "2025-SX-R09", "season": 2025, "series": "SX", "round_number": 9, "event_date": "2025-03-08", "points_multiplier": 1.0, "format_type": "east_west_showdown", "is_synthetic": False}]
    )
    sessions = pd.DataFrame(
        [
            {"session_id": "S-W", "event_id": "2025-SX-R09", "session_type": "main_event", "is_points_paying": True},
            {"session_id": "S-E", "event_id": "2025-SX-R09", "session_type": "main_event", "is_points_paying": True},
        ]
    )
    results = pd.DataFrame(
        [
            {"session_id": "S-W", "event_id": "2025-SX-R09", "season": 2025, "series": "SX", "championship_division": "250SX-West", "rider_id": "w1", "rider_name": "West Rider", "position": 1, "oem": "Yamaha", "team": "Star", "status": "FIN", "points_earned": 25, "is_synthetic": False},
            {"session_id": "S-E", "event_id": "2025-SX-R09", "season": 2025, "series": "SX", "championship_division": "250SX-East", "rider_id": "e1", "rider_name": "East Rider", "position": 1, "oem": "KTM", "team": "RB", "status": "FIN", "points_earned": 25, "is_synthetic": False},
        ]
    )
    st = compute_standings(events, sessions, results)
    assert set(st["championship_division"]) == {"250SX-West", "250SX-East"}
    assert len(st[st["championship_division"] == "250SX-West"]) == 1
    assert len(st[st["championship_division"] == "250SX-East"]) == 1
