"""PyArrow schemas, table registry, and Pydantic contracts for sxstats."""

from __future__ import annotations

import pyarrow as pa
from pydantic import BaseModel, Field

TABLE_SCHEMAS: dict[str, pa.Schema] = {
    "events": pa.schema(
        [
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("series", pa.string()),
            ("round_number", pa.int32()),
            ("event_name", pa.string()),
            ("event_date", pa.string()),  # ISO YYYY-MM-DD
            ("venue", pa.string()),
            ("city_state", pa.string()),
            ("format_type", pa.string()),
            ("points_multiplier", pa.float64()),
            ("roof_type", pa.string()),
            ("dirt_notes", pa.string()),
            ("weather_summary", pa.string()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "sessions": pa.schema(
        [
            ("session_id", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("series", pa.string()),
            ("race_class", pa.string()),
            ("championship_division", pa.string()),
            ("session_type", pa.string()),
            ("session_name", pa.string()),
            ("session_order", pa.int32()),
            ("scheduled_laps", pa.int32()),
            ("clock_format", pa.string()),
            ("num_segments", pa.int32()),
            ("segment_labels", pa.string()),  # JSON list or comma-separated
            ("is_points_paying", pa.bool_()),
            ("is_official", pa.bool_()),
            ("source_hash", pa.string()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "riders": pa.schema(
        [
            ("rider_id", pa.string()),
            ("canonical_name", pa.string()),
            ("nationality", pa.string()),
            ("hometown", pa.string()),
            ("current_number", pa.string()),
            ("default_oem", pa.string()),
            ("default_team", pa.string()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "rider_aliases": pa.schema(
        [
            ("alias_norm", pa.string()),
            ("raw_name", pa.string()),
            ("rider_id", pa.string()),
            ("confidence", pa.float64()),
            ("source", pa.string()),
        ]
    ),
    "starting_lineups": pa.schema(
        [
            ("session_id", pa.string()),
            ("season", pa.int32()),
            ("rider_id", pa.string()),
            ("gate_pick", pa.int32()),
            ("qualifying_position", pa.int32()),
            ("bike_number", pa.string()),
            ("oem", pa.string()),
            ("team", pa.string()),
        ]
    ),
    "results": pa.schema(
        [
            ("session_id", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("series", pa.string()),
            ("championship_division", pa.string()),
            ("rider_id", pa.string()),
            ("rider_name", pa.string()),
            ("position", pa.int32()),
            ("bike_number", pa.string()),
            ("oem", pa.string()),
            ("team", pa.string()),
            ("status", pa.string()),
            ("laps_completed", pa.int32()),
            ("total_time_ms", pa.int64()),
            ("gap_leader_ms", pa.int64()),
            ("interval_ms", pa.int64()),
            ("best_lap_ms", pa.int64()),
            ("best_lap_num", pa.int32()),
            ("avg_lap_ms", pa.int64()),
            ("points_earned", pa.int32()),
            ("holeshot", pa.bool_()),
            ("holeshot_source", pa.string()),
            ("penalty_note", pa.string()),
            ("has_manual_override", pa.bool_()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "laps": pa.schema(
        [
            ("session_id", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("rider_id", pa.string()),
            ("lap_number", pa.int32()),
            ("lap_time_ms", pa.int64()),
            ("is_start_lap", pa.bool_()),
            ("is_outlier", pa.bool_()),
            ("lap_rank_in_session", pa.int32()),
            ("position_end_of_lap", pa.int32()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "segments": pa.schema(
        [
            ("session_id", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("rider_id", pa.string()),
            ("lap_number", pa.int32()),
            ("segment_index", pa.int32()),
            ("segment_label", pa.string()),
            ("segment_time_ms", pa.int64()),
            ("segment_rank_in_lap", pa.int32()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "lap_chart": pa.schema(
        [
            ("session_id", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("rider_id", pa.string()),
            ("lap_number", pa.int32()),
            ("position", pa.int32()),
            ("pos_change_from_prev", pa.int32()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "standings": pa.schema(
        [
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("series", pa.string()),
            ("round_number", pa.int32()),
            ("championship_division", pa.string()),
            ("rider_id", pa.string()),
            ("rider_name", pa.string()),
            ("oem", pa.string()),
            ("team", pa.string()),
            ("round_points", pa.int32()),
            ("cumulative_points", pa.int32()),
            ("rank", pa.int32()),
            ("gap_to_leader", pa.int32()),
            ("wins", pa.int32()),
            ("podiums", pa.int32()),
            ("top5s", pa.int32()),
            ("top10s", pa.int32()),
            ("dnfs", pa.int32()),
            ("is_synthetic", pa.bool_()),
        ]
    ),
    "raw_manifest": pa.schema(
        [
            ("source_url", pa.string()),
            ("event_id", pa.string()),
            ("season", pa.int32()),
            ("series", pa.string()),
            ("sheet_type", pa.string()),
            ("content_sha256", pa.string()),
            ("is_official", pa.bool_()),
            ("fetched_at_utc", pa.string()),
            ("parser_version", pa.string()),
            ("qa_status", pa.string()),
            ("qa_notes", pa.string()),
            ("record_count", pa.int32()),
        ]
    ),
}

SEASON_PARTITIONED_TABLES = {
    "events",
    "sessions",
    "starting_lineups",
    "results",
    "laps",
    "segments",
    "lap_chart",
    "standings",
}

ALLOWED_RESULT_PATCH_FIELDS = {
    "position",
    "bike_number",
    "oem",
    "team",
    "status",
    "points_earned",
    "holeshot",
    "holeshot_source",
    "penalty_note",
}

ALLOWED_EVENT_METADATA_FIELDS = {
    "venue",
    "city_state",
    "format_type",
    "points_multiplier",
    "roof_type",
    "dirt_notes",
    "weather_summary",
}


class ResultPatch(BaseModel):
    """Single manual correction keyed by (session_id, rider_id)."""

    session_id: str
    rider_id: str
    set: dict = Field(default_factory=dict)
    reason: str = ""
    updated_at_utc: str = ""


class ScoringPreset(BaseModel):
    """Custom or official championship scoring rule configuration."""

    name: str
    description: str = ""
    points: list[int]
    drop_worst_rounds: int = 0
    apply_event_multiplier: bool = True
