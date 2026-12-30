/** Strict TypeScript contracts mirroring `src/sxstats/export_web.py` (`v1`). */

export type Division = "450SX" | "250SX-East" | "250SX-West";

export interface ColumnarTable {
  cols: string[];
  rows: (string | number | boolean | null)[][];
}

export interface EventIndexEntry {
  event_id: string;
  season: number;
  round_number: number;
  event_name: string;
  event_date: string;
  format_type: string;
  has_sectors: boolean;
  is_synthetic: boolean;
}

export interface WebManifest {
  schema_version: string;
  generated_at_utc: string;
  provenance: "official" | "mixed" | "synthetic" | "empty";
  seasons: number[];
  divisions: Division[];
  has_sectors_by_season: Record<string, boolean>;
  overrides_count: number;
  telemetry_exported: boolean;
  telemetry_files: number;
  row_counts: Record<string, number>;
  sizes_bytes: Record<string, number>;
  event_index: EventIndexEntry[];
}

export interface EventRow {
  event_id: string;
  season: number;
  series: string;
  round_number: number;
  event_name: string;
  event_date: string;
  venue: string;
  city_state: string;
  format_type: string;
  points_multiplier: number;
  roof_type: string;
  dirt_notes: string;
  weather_summary: string;
  is_synthetic: boolean;
}

export interface SessionRow {
  session_id: string;
  event_id: string;
  season: number;
  series: string;
  race_class: string;
  championship_division: string;
  session_type: string;
  session_name: string;
  session_order: number;
  scheduled_laps: number;
  clock_format: string;
  num_segments: number;
  segment_labels: string;
  is_points_paying: boolean;
  is_official: boolean;
  is_synthetic: boolean;
}

export interface RiderRow {
  rider_id: string;
  canonical_name: string;
  nationality: string;
  hometown: string;
  current_number: string;
  default_oem: string;
  default_team: string;
  is_synthetic: boolean;
}

export interface ScoringPreset {
  description: string;
  points: number[];
  drop_worst_rounds: number;
  apply_event_multiplier: boolean;
}

export interface ResultRow {
  session_id: string;
  event_id: string;
  season: number;
  series: string;
  championship_division: string;
  rider_id: string;
  rider_name: string;
  position: number;
  bike_number: string;
  oem: string;
  team: string;
  status: string;
  laps_completed: number;
  total_time_ms: number | null;
  gap_leader_ms: number | null;
  interval_ms: number | null;
  best_lap_ms: number | null;
  best_lap_num: number | null;
  avg_lap_ms: number | null;
  points_earned: number;
  holeshot: boolean;
  holeshot_source: string;
  penalty_note: string;
  has_manual_override: boolean;
  is_synthetic: boolean;
}

export interface LineupRow {
  session_id: string;
  season: number;
  rider_id: string;
  gate_pick: number;
  qualifying_position: number;
  bike_number: string;
  oem: string;
  team: string;
}

export interface StandingsRow {
  event_id: string;
  season: number;
  series: string;
  round_number: number;
  championship_division: string;
  rider_id: string;
  rider_name: string;
  oem: string;
  team: string;
  round_points: number;
  cumulative_points: number;
  rank: number;
  gap_to_leader: number;
  wins: number;
  podiums: number;
  top5s: number;
  top10s: number;
  dnfs: number;
  is_synthetic: boolean;
}

export interface CareerSummaryRow {
  rider_id: string;
  rider_name: string;
  oem: string;
  team: string;
  starts: number;
  wins: number;
  podiums: number;
  top5s: number;
  top10s: number;
  dnfs: number;
  holeshots: number;
  avg_finish: number;
  total_points: number;
  win_rate_pct: number;
  podium_rate_pct: number;
  dnf_rate_pct: number;
}

export interface OemSummaryRow {
  oem: string;
  entries: number;
  unique_riders: number;
  wins: number;
  podiums: number;
  top5s: number;
  holeshots: number;
  dnfs: number;
  total_points: number;
  avg_finish: number;
  dnf_rate_pct: number;
  podium_share_pct: number;
}

export interface TeamSummaryRow {
  team: string;
  oem: string;
  entries: number;
  riders: number;
  wins: number;
  podiums: number;
  dnfs: number;
  total_points: number;
  avg_finish: number;
  dnf_rate_pct: number;
}

export interface QualToMainRow {
  event_id: string;
  championship_division: string;
  rider_id: string;
  oem: string;
  team: string;
  main_pos: number;
  main_best_ms: number | null;
  status: string;
  rider_name: string;
  qual_pos: number;
  qual_best_ms: number | null;
  pos_delta: number;
  pace_delta_ms: number | null;
}

export interface OemSegmentRow {
  segment_index: number;
  segment_label: string;
  oem: string;
  avg_seg_ms: number;
  best_seg_ms: number;
  samples: number;
  gap_to_fastest_ms: number;
}

export interface HoleshotConversion {
  holeshot_races: number;
  wins?: number;
  podiums?: number;
  top5s?: number;
  win_rate_pct: number;
  podium_rate_pct: number;
  top5_rate_pct: number;
}

export interface OverviewBundle {
  events: EventRow[];
  sessions: SessionRow[];
  riders: RiderRow[];
  oem_colors: Record<string, string>;
  scoring_presets: Record<string, ScoringPreset>;
  latest_event_id: string;
}

export interface SeasonResultsBundle {
  season: number;
  results: ResultRow[];
  lineups: LineupRow[];
}

export interface SeasonAnalyticsBundle {
  season: number;
  career_summary: CareerSummaryRow[];
  oem_summary: OemSummaryRow[];
  team_summary: TeamSummaryRow[];
  qual_to_main: QualToMainRow[];
  holeshot_conversion: HoleshotConversion;
  oem_segment_dominance: OemSegmentRow[];
}

/** Compact tuple representations inside lazy per-round telemetry JSON */
export type LapTuple = [
  rider_id: string,
  lap_number: number,
  lap_time_ms: number | null,
  is_start_lap: number,
  is_outlier: number,
  lap_rank: number | null,
  pos_end: number | null,
];

export type SegmentTuple = [
  rider_id: string,
  lap_number: number,
  segment_index: number,
  segment_time_ms: number | null,
  segment_rank: number | null,
];

export type LapChartTuple = [
  rider_id: string,
  lap_number: number,
  position: number,
  pos_change: number,
];

export interface SessionTelemetry {
  laps: LapTuple[];
  seg_labels: string[];
  segments: SegmentTuple[];
  lap_chart: LapChartTuple[];
}

export interface EventTelemetryBundle {
  event_id: string;
  season: number;
  sessions: Record<string, SessionTelemetry>;
}

export interface CoverageRow {
  season: number;
  rounds: number;
  sessions: number;
  results_rows: number;
  lap_rows: number;
  segment_rows: number;
  has_sectors: boolean;
}

export interface ManifestRecordRow {
  source_url: string;
  event_id: string;
  season: number;
  series: string;
  sheet_type: string;
  content_sha256: string;
  is_official: boolean;
  fetched_at_utc: string;
  parser_version: string;
  qa_status: string;
  qa_notes: string;
  record_count: number;
}

export interface HealthBundle {
  summary: {
    manifest_sheets: number;
    official_sheets: number;
    ok: number;
    warning: number;
    error: number;
  };
  coverage: CoverageRow[];
  manifest: ManifestRecordRow[];
}

export interface ResultPatch {
  session_id: string;
  rider_id: string;
  set: Partial<
    Pick<
      ResultRow,
      | "position"
      | "bike_number"
      | "oem"
      | "team"
      | "status"
      | "points_earned"
      | "holeshot"
      | "holeshot_source"
      | "penalty_note"
    >
  >;
  reason: string;
  updated_at_utc: string;
}

export interface EventMetaPatch {
  roof_type?: string;
  dirt_notes?: string;
  weather_summary?: string;
  points_multiplier?: number;
  updated_at_utc?: string;
}

export interface AliasEntry {
  raw_name: string;
  rider_id: string;
  note: string;
  updated_at_utc: string;
}

export interface OverridesSnapshot {
  result_patches: ResultPatch[];
  event_metadata: Record<string, EventMetaPatch>;
  rider_aliases: AliasEntry[];
}
