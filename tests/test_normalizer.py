"""Unit tests for timing string parsing, OEM/status normalization, and rider aliases."""

from __future__ import annotations

import pytest

from sxstats.ingestion.normalizer import (
    format_ms,
    normalize_oem,
    normalize_status,
    parse_time_to_ms,
    resolve_rider_id,
    slugify_rider_id,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("1:02.345", 62_345),
        ("54.12", 54_120),
        ("54.5", 54_500),
        ("+0.412", 412),
        ("20:11.008*", 1_211_008),
        ("--.---", None),
        ("+1 Lap", None),
        ("DNS", None),
        ("DNF", None),
        ("", None),
        (None, None),
    ],
)
def test_parse_time_to_ms(raw: str | None, expected: int | None) -> None:
    assert parse_time_to_ms(raw) == expected


def test_format_ms_roundtrip() -> None:
    assert format_ms(62_345) == "1:02.345"
    assert format_ms(412, include_minutes=False) == "0.412"
    assert format_ms(None) == "—"


def test_oem_and_status_normalization() -> None:
    assert normalize_oem("HON") == "Honda"
    assert normalize_oem("Gas Gas") == "GASGAS"
    assert normalize_oem("HQV") == "Husqvarna"
    assert normalize_oem("tri") == "Triumph"
    assert normalize_status("DSQ") == "DQ"
    assert normalize_status("Did Not Start") == "DNS"
    assert normalize_status("RET") == "DNF"
    assert normalize_status("", laps_completed=0) == "DNS"
    assert normalize_status("", laps_completed=20) == "FIN"


def test_rider_alias_resolution() -> None:
    alias_map = {"jlawrence": "jett-lawrence"}
    assert resolve_rider_id("J. Lawrence", alias_map=alias_map) == ("jett-lawrence", "alias")
    assert resolve_rider_id("Eli Tomac", alias_map=alias_map) == ("eli-tomac", "slug")
    assert slugify_rider_id("José María") == "jose-maria"
