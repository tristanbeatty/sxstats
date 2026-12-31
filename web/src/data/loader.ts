/** Fetch + in-memory cache layer (with sync getters for zero-flash navigation) for static `data/v1/` artifacts. */

import { PRESEASON_SEASON } from "./preseason2027";
import type {
  CareerSummaryRow,
  ColumnarTable,
  EventRow,
  EventTelemetryBundle,
  HealthBundle,
  HoleshotConversion,
  LineupRow,
  ManifestRecordRow,
  OemSegmentRow,
  OemSummaryRow,
  OverviewBundle,
  OverridesSnapshot,
  QualToMainRow,
  ResultRow,
  RiderRow,
  ScoringPreset,
  SeasonAnalyticsBundle,
  SeasonResultsBundle,
  SessionRow,
  StandingsRow,
  TeamSummaryRow,
  WebManifest,
} from "./types";

const BASE = `${import.meta.env.BASE_URL}data/v1`;

const promiseCache = new Map<string, Promise<unknown>>();
const resolvedCache = new Map<string, unknown>();

export function unpackTable<T>(tbl: ColumnarTable): T[] {
  const { cols, rows } = tbl;
  if (!rows || rows.length === 0) return [];
  const out = new Array<T>(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const rec: Record<string, unknown> = {};
    const row = rows[i];
    for (let j = 0; j < cols.length; j++) {
      rec[cols[j]] = row[j];
    }
    out[i] = rec as T;
  }
  return out;
}

function fetchJson<T>(relPath: string): Promise<T> {
  const hit = promiseCache.get(relPath);
  if (hit) return hit as Promise<T>;
  const promise = fetch(`${BASE}/${relPath}`).then((res) => {
    if (!res.ok) {
      promiseCache.delete(relPath);
      throw new Error(`Failed to load ${relPath} (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
  });
  promiseCache.set(relPath, promise);
  return promise;
}

function cacheResolved<T>(key: string, promise: Promise<T>): Promise<T> {
  return promise.then((value) => {
    resolvedCache.set(key, value);
    return value;
  });
}

export function loadManifest(): Promise<WebManifest> {
  const key = "manifest";
  const cached = resolvedCache.get(key) as WebManifest | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(key, fetchJson<WebManifest>("manifest.json"));
}

interface RawOverview {
  events: ColumnarTable;
  sessions: ColumnarTable;
  riders: ColumnarTable;
  oem_colors: Record<string, string>;
  scoring_presets: Record<string, ScoringPreset>;
  latest_event_id: string;
}

export function loadOverview(): Promise<OverviewBundle> {
  const key = "overview";
  const cached = resolvedCache.get(key) as OverviewBundle | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(
    key,
    fetchJson<RawOverview>("overview.json").then((raw) => ({
      events: unpackTable<EventRow>(raw.events),
      sessions: unpackTable<SessionRow>(raw.sessions),
      riders: unpackTable<RiderRow>(raw.riders),
      oem_colors: raw.oem_colors,
      scoring_presets: raw.scoring_presets,
      latest_event_id: raw.latest_event_id,
    })),
  );
}

export function getCachedStandings(season: number): StandingsRow[] | null {
  return (resolvedCache.get(`standings:${season}`) as StandingsRow[] | undefined) ?? null;
}

export function loadStandings(season: number): Promise<StandingsRow[]> {
  if (season === PRESEASON_SEASON) return Promise.resolve([]);
  const key = `standings:${season}`;
  const cached = resolvedCache.get(key) as StandingsRow[] | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(
    key,
    fetchJson<{ season: number; table: ColumnarTable }>(`standings/${season}.json`).then((raw) =>
      unpackTable<StandingsRow>(raw.table),
    ),
  );
}

export function getCachedSeasonResults(season: number): SeasonResultsBundle | null {
  return (resolvedCache.get(`results:${season}`) as SeasonResultsBundle | undefined) ?? null;
}

export function loadSeasonResults(season: number): Promise<SeasonResultsBundle> {
  if (season === PRESEASON_SEASON) return Promise.resolve({ season, results: [], lineups: [] });
  const key = `results:${season}`;
  const cached = resolvedCache.get(key) as SeasonResultsBundle | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(
    key,
    fetchJson<{
      season: number;
      results: ColumnarTable;
      lineups: ColumnarTable;
    }>(`results/${season}.json`).then((raw) => ({
      season: raw.season,
      results: unpackTable<ResultRow>(raw.results),
      lineups: unpackTable<LineupRow>(raw.lineups),
    })),
  );
}

export function getCachedSeasonAnalytics(season: number): SeasonAnalyticsBundle | null {
  return (resolvedCache.get(`analytics:${season}`) as SeasonAnalyticsBundle | undefined) ?? null;
}

export function loadSeasonAnalytics(season: number): Promise<SeasonAnalyticsBundle> {
  if (season === PRESEASON_SEASON) {
    return Promise.resolve({
      season,
      career_summary: [],
      oem_summary: [],
      team_summary: [],
      qual_to_main: [],
      holeshot_conversion: { holeshot_races: 0, win_rate_pct: 0, podium_rate_pct: 0, top5_rate_pct: 0 },
      oem_segment_dominance: [],
    });
  }
  const key = `analytics:${season}`;
  const cached = resolvedCache.get(key) as SeasonAnalyticsBundle | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(
    key,
    fetchJson<{
      season: number;
      career_summary: ColumnarTable;
      oem_summary: ColumnarTable;
      team_summary: ColumnarTable;
      qual_to_main: ColumnarTable;
      holeshot_conversion: HoleshotConversion;
      oem_segment_dominance: ColumnarTable;
    }>(`analytics/${season}.json`).then((raw) => ({
      season: raw.season,
      career_summary: unpackTable<CareerSummaryRow>(raw.career_summary),
      oem_summary: unpackTable<OemSummaryRow>(raw.oem_summary),
      team_summary: unpackTable<TeamSummaryRow>(raw.team_summary),
      qual_to_main: unpackTable<QualToMainRow>(raw.qual_to_main),
      holeshot_conversion: raw.holeshot_conversion,
      oem_segment_dominance: unpackTable<OemSegmentRow>(raw.oem_segment_dominance),
    })),
  );
}

export function getCachedEventTelemetry(eventId: string): EventTelemetryBundle | null {
  return (resolvedCache.get(`telemetry:${eventId}`) as EventTelemetryBundle | undefined) ?? null;
}

export function loadEventTelemetry(eventId: string): Promise<EventTelemetryBundle> {
  if (eventId.startsWith(`${PRESEASON_SEASON}-`)) {
    return Promise.resolve({ event_id: eventId, season: PRESEASON_SEASON, sessions: {} });
  }
  const key = `telemetry:${eventId}`;
  const cached = resolvedCache.get(key) as EventTelemetryBundle | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(key, fetchJson<EventTelemetryBundle>(`telemetry/${eventId}.json`));
}

export function getCachedHealth(): HealthBundle | null {
  return (resolvedCache.get("health") as HealthBundle | undefined) ?? null;
}

export function loadHealth(): Promise<HealthBundle> {
  const key = "health";
  const cached = resolvedCache.get(key) as HealthBundle | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(
    key,
    fetchJson<{
      summary: HealthBundle["summary"];
      coverage: HealthBundle["coverage"];
      manifest: ColumnarTable;
    }>("health.json").then((raw) => ({
      summary: raw.summary,
      coverage: raw.coverage,
      manifest: unpackTable<ManifestRecordRow>(raw.manifest),
    })),
  );
}

export function loadOverridesSnapshot(): Promise<OverridesSnapshot> {
  const key = "overrides";
  const cached = resolvedCache.get(key) as OverridesSnapshot | undefined;
  if (cached) return Promise.resolve(cached);
  return cacheResolved(key, fetchJson<OverridesSnapshot>("overrides_snapshot.json"));
}
