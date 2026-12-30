"""Fixture-driven unit tests for AMA / LiveTime PDF text parsers."""

from __future__ import annotations

from sxstats.ingestion.pdf_parser import (
    detect_sheet_type,
    parse_individual_laps_text,
    parse_lap_chart_text,
    parse_results_text,
    parse_segments_text,
)


def test_detect_sheet_type() -> None:
    assert detect_sheet_type("450SX Individual Segment Times - Main Event") == "segments"
    assert detect_sheet_type("450SX Individual Lap Times - Heat 1") == "laps"
    assert detect_sheet_type("450SX Lap Chart - Main Event") == "lap_chart"
    assert detect_sheet_type("450SX Starting Lineup") == "starting_lineup"
    assert detect_sheet_type("450SX Official Results") == "results"


def test_parse_results_text() -> None:
    sample = """
    450SX Official Results
    1 18 Jett Lawrence HON 20 17:40.123 51.234 25
    2 4 Chase Sexton KTM 20 17:43.456 51.500 22
    3 2 Cooper Webb YAM DNF 14 52.100 0
    """
    df = parse_results_text(sample, "2025-SX-R01-450-main_event", "2025-SX-R01", 2025, "SX", "450SX")
    assert len(df) == 3
    assert list(df["rider_id"]) == ["jett-lawrence", "chase-sexton", "cooper-webb"]
    assert list(df["oem"]) == ["Honda", "KTM", "Yamaha"]
    assert df.loc[0, "best_lap_ms"] == 51_234
    assert df.loc[0, "points_earned"] == 25
    assert df.loc[2, "status"] == "DNF"


def test_parse_individual_laps_text() -> None:
    sample = """
    Individual Lap Times
    #18 Jett Lawrence
    1 57.120 2 52.450 3 52.100 4 51.900
    #4 Chase Sexton
    1 58.000 2 52.800 3 52.300
    """
    df = parse_individual_laps_text(sample, "sid", "eid", 2025)
    assert len(df) == 7
    assert df[df["rider_id"] == "jett-lawrence"]["lap_time_ms"].min() == 51_900


def test_parse_segments_text_strips_lap_total() -> None:
    sample = """
    Individual Segment Times
    #18 Jett Lawrence
    1 14.000 12.000 15.000 11.000 52.000
    2 13.800 11.900 14.800 10.900 51.400
    """
    df = parse_segments_text(sample, "sid", "eid", 2025)
    assert len(df) == 8  # 2 laps x 4 segments (trailing total stripped)
    assert sorted(df["segment_index"].unique()) == [1, 2, 3, 4]


def test_parse_lap_chart_text() -> None:
    sample = """
    Lap Chart
    LAP 1 18 4 2 3 94
    LAP 2 18 2 4 3 94
    """
    df = parse_lap_chart_text(sample, "sid", "eid", 2025, number_to_rider_id={"18": "jett-lawrence", "4": "chase-sexton", "2": "cooper-webb"})
    assert len(df) == 10
    webb_l2 = df[(df["rider_id"] == "cooper-webb") & (df["lap_number"] == 2)].iloc[0]
    assert webb_l2["position"] == 2
    assert webb_l2["pos_change_from_prev"] == 1  # moved from P3 -> P2
