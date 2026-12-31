import type {
  EventRow,
  EventTelemetryBundle,
  QualToMainRow,
  ResultRow,
  SessionRow,
} from "../data/types";

export type SandboxSource = "results" | "laps" | "sectors";
export type FormulaOp = "none" | "sub" | "add" | "div" | "pct_leader";
export type SandboxChartType = "scatter" | "bar" | "line" | "distribution";
export type SandboxGroupBy = "oem" | "division" | "rider";

export interface SandboxRow {
  row_id: string;
  rider_id: string;
  rider_name: string;
  oem: string;
  team: string;
  division: string;
  event_id?: string;
  round_number?: number;
  segment_label?: string;
  [key: string]: string | number | null | undefined;
}

export interface SandboxFieldDef {
  key: string;
  label: string;
  unit?: string;
  lowerIsBetter?: boolean;
}

export interface FormulaSpec {
  op: FormulaOp;
  fieldA: string;
  fieldB: string;
  label: string;
  lowerIsBetter: boolean;
}

export interface FormulaResult {
  rows: SandboxRow[];
  metricKey: string;
  metricLabel: string;
  skippedDivZero: number;
  skippedMissing: number;
  validationError: string | null;
}

export interface SandboxPreset {
  id: string;
  label: string;
  description: string;
  source: SandboxSource;
  aggregateByRider: boolean;
  formula: FormulaSpec;
  chartType: SandboxChartType;
  xField: string;
  groupBy: SandboxGroupBy;
}

export const RESULTS_AGG_FIELDS: SandboxFieldDef[] = [
  { key: "points_earned", label: "Total Points", unit: "pts" },
  { key: "starts", label: "Starts" },
  { key: "avg_finish", label: "Avg Finish", lowerIsBetter: true },
  { key: "avg_qual_pos", label: "Avg Qual Pos", lowerIsBetter: true },
  { key: "avg_pos_delta", label: "Avg Qual-to-Main Delta" },
  { key: "wins", label: "Wins" },
  { key: "podiums", label: "Podiums" },
  { key: "holeshots", label: "Holeshots" },
  { key: "best_lap_sec", label: "Best Lap (s)", unit: "s", lowerIsBetter: true },
  { key: "avg_lap_sec", label: "Avg Lap (s)", unit: "s", lowerIsBetter: true },
];

export const RESULTS_RAW_FIELDS: SandboxFieldDef[] = [
  { key: "round_number", label: "Round #" },
  { key: "position", label: "Finish Pos", lowerIsBetter: true },
  { key: "points_earned", label: "Points Earned", unit: "pts" },
  { key: "qual_pos", label: "Qual Pos", lowerIsBetter: true },
  { key: "pos_delta", label: "Positions Gained" },
  { key: "gap_leader_sec", label: "Gap to Leader (s)", unit: "s", lowerIsBetter: true },
  { key: "best_lap_sec", label: "Best Lap (s)", unit: "s", lowerIsBetter: true },
  { key: "avg_lap_sec", label: "Avg Lap (s)", unit: "s", lowerIsBetter: true },
  { key: "laps_completed", label: "Laps Completed" },
  { key: "holeshot", label: "Holeshot (0/1)" },
];

export const LAPS_AGG_FIELDS: SandboxFieldDef[] = [
  { key: "lap_mean_sec", label: "Mean Lap (s)", unit: "s", lowerIsBetter: true },
  { key: "lap_std_sec", label: "Lap Std Dev (s)", unit: "s", lowerIsBetter: true },
  { key: "lap_best_sec", label: "Best Lap (s)", unit: "s", lowerIsBetter: true },
  { key: "lap_spread_sec", label: "Max-Min Spread (s)", unit: "s", lowerIsBetter: true },
  { key: "lap_count", label: "Laps Counted" },
];

export const LAPS_RAW_FIELDS: SandboxFieldDef[] = [
  { key: "lap_number", label: "Lap #" },
  { key: "lap_sec", label: "Lap Time (s)", unit: "s", lowerIsBetter: true },
  { key: "delta_to_best_sec", label: "Delta to Best (s)", unit: "s", lowerIsBetter: true },
  { key: "delta_to_median_sec", label: "Delta to Median (s)", unit: "s", lowerIsBetter: true },
  { key: "position_est", label: "Running Pos", lowerIsBetter: true },
];

export const SECTORS_AGG_FIELDS: SandboxFieldDef[] = [
  { key: "segment_index", label: "Sector #" },
  { key: "sector_avg_sec", label: "Avg Sector (s)", unit: "s", lowerIsBetter: true },
  { key: "sector_best_sec", label: "Best Sector (s)", unit: "s", lowerIsBetter: true },
  { key: "delta_to_leader_sec", label: "Delta vs Best Avg (s)", unit: "s", lowerIsBetter: true },
  { key: "sample_count", label: "Samples" },
];

export const SECTORS_RAW_FIELDS: SandboxFieldDef[] = [
  { key: "segment_index", label: "Sector #" },
  { key: "lap_number", label: "Lap #" },
  { key: "sector_sec", label: "Split Time (s)", unit: "s", lowerIsBetter: true },
  { key: "delta_to_leader_sec", label: "Delta to Best (s)", unit: "s", lowerIsBetter: true },
];

export const SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: "avg-finish-vs-qual",
    label: "Avg Finish vs Qual Delta",
    description: "Compares qualifying rank minus average finish (positive = moves forward).",
    source: "results",
    aggregateByRider: true,
    formula: {
      op: "sub",
      fieldA: "avg_qual_pos",
      fieldB: "avg_finish",
      label: "Qual-to-Finish Delta",
      lowerIsBetter: false,
    },
    chartType: "scatter",
    xField: "avg_qual_pos",
    groupBy: "oem",
  },
  {
    id: "clean-lap-consistency",
    label: "Clean Lap Consistency",
    description: "Standard deviation of clean lap times per rider (lower = steadier).",
    source: "laps",
    aggregateByRider: true,
    formula: {
      op: "none",
      fieldA: "lap_std_sec",
      fieldB: "",
      label: "Lap Std Dev (s)",
      lowerIsBetter: true,
    },
    chartType: "bar",
    xField: "rider_name",
    groupBy: "oem",
  },
  {
    id: "pos-gained-per-round",
    label: "Positions Gained / Round",
    description: "Round-by-round qualifying-to-main position change across selected riders.",
    source: "results",
    aggregateByRider: false,
    formula: {
      op: "none",
      fieldA: "pos_delta",
      fieldB: "",
      label: "Positions Gained",
      lowerIsBetter: false,
    },
    chartType: "line",
    xField: "round_number",
    groupBy: "rider",
  },
  {
    id: "points-per-start",
    label: "Points per Start",
    description: "Total season points divided by points-paying main event starts.",
    source: "results",
    aggregateByRider: true,
    formula: {
      op: "div",
      fieldA: "points_earned",
      fieldB: "starts",
      label: "Points / Start",
      lowerIsBetter: false,
    },
    chartType: "bar",
    xField: "rider_name",
    groupBy: "oem",
  },
];

export function getFieldsForSource(
  source: SandboxSource,
  aggregateByRider: boolean,
): SandboxFieldDef[] {
  if (source === "results") return aggregateByRider ? RESULTS_AGG_FIELDS : RESULTS_RAW_FIELDS;
  if (source === "laps") return aggregateByRider ? LAPS_AGG_FIELDS : LAPS_RAW_FIELDS;
  return aggregateByRider ? SECTORS_AGG_FIELDS : SECTORS_RAW_FIELDS;
}

function round3(n: number): number {
  return Number(n.toFixed(3));
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

function median(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function stdDev(vals: number[]): number {
  if (vals.length < 2) return 0;
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
  return Math.sqrt(variance);
}

export function buildResultsDataset({
  results,
  sessions,
  qualRows,
  events,
  division,
  eventId,
  aggregateByRider,
}: {
  results: ResultRow[];
  sessions: SessionRow[];
  qualRows: QualToMainRow[];
  events: EventRow[];
  division: string;
  eventId: string; // "" or "ALL" for full season
  aggregateByRider: boolean;
}): SandboxRow[] {
  const payingMap = new Map(
    sessions.filter((s) => s.is_points_paying).map((s) => [s.session_id, s]),
  );
  const evById = new Map(events.map((e) => [e.event_id, e]));
  const qualMap = new Map<string, QualToMainRow>();
  for (const q of qualRows) {
    qualMap.set(`${q.event_id}::${q.championship_division}::${q.rider_id}`, q);
  }

  const scoped = results.filter((r) => {
    const s = payingMap.get(r.session_id);
    if (!s) return false;
    if (division && s.championship_division !== division) return false;
    if (eventId && eventId !== "ALL" && r.event_id !== eventId) return false;
    return true;
  });

  if (!aggregateByRider) {
    return scoped.map((r) => {
      const ev = evById.get(r.event_id);
      const q = qualMap.get(`${r.event_id}::${r.championship_division}::${r.rider_id}`);
      const isOfficialHs =
        r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual");
      return {
        row_id: `${r.session_id}::${r.rider_id}`,
        rider_id: r.rider_id,
        rider_name: r.rider_name,
        oem: r.oem,
        team: r.team,
        division: r.championship_division,
        event_id: r.event_id,
        round_number: ev?.round_number ?? 0,
        position: r.position,
        points_earned: r.points_earned,
        qual_pos: q ? q.qual_pos : null,
        pos_delta: q ? q.pos_delta : null,
        gap_leader_sec: r.gap_leader_ms !== null ? round3(r.gap_leader_ms / 1000) : null,
        best_lap_sec: r.best_lap_ms !== null && r.best_lap_ms > 0 ? round3(r.best_lap_ms / 1000) : null,
        avg_lap_sec: r.avg_lap_ms !== null && r.avg_lap_ms > 0 ? round3(r.avg_lap_ms / 1000) : null,
        laps_completed: r.laps_completed,
        holeshot: isOfficialHs ? 1 : 0,
      };
    });
  }

  const buckets = new Map<string, ResultRow[]>();
  for (const r of scoped) {
    const arr = buckets.get(r.rider_id) ?? [];
    arr.push(r);
    buckets.set(r.rider_id, arr);
  }

  const rows: SandboxRow[] = [];
  for (const [rid, list] of buckets.entries()) {
    const latest = [...list].sort((a, b) => b.event_id.localeCompare(a.event_id))[0];
    const pts = list.reduce((s, r) => s + r.points_earned, 0);
    const fins = list.filter((r) => r.status.toUpperCase() === "FIN");
    const avgFin = fins.length
      ? fins.reduce((s, r) => s + r.position, 0) / fins.length
      : list.reduce((s, r) => s + r.position, 0) / list.length;
    const quals = list
      .map((r) => qualMap.get(`${r.event_id}::${r.championship_division}::${r.rider_id}`))
      .filter((q): q is QualToMainRow => Boolean(q));
    const bestLaps = list
      .map((r) => r.best_lap_ms)
      .filter((v): v is number => v !== null && v > 0);
    const avgLaps = list
      .map((r) => r.avg_lap_ms)
      .filter((v): v is number => v !== null && v > 0);
    const hs = list.filter(
      (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
    ).length;

    rows.push({
      row_id: rid,
      rider_id: rid,
      rider_name: latest.rider_name,
      oem: latest.oem,
      team: latest.team,
      division: latest.championship_division,
      starts: list.length,
      points_earned: pts,
      avg_finish: round3(avgFin),
      avg_qual_pos: quals.length
        ? round3(quals.reduce((s, q) => s + q.qual_pos, 0) / quals.length)
        : null,
      avg_pos_delta: quals.length
        ? round3(quals.reduce((s, q) => s + q.pos_delta, 0) / quals.length)
        : null,
      wins: list.filter((r) => r.position === 1).length,
      podiums: list.filter((r) => r.position <= 3).length,
      holeshots: hs,
      best_lap_sec: bestLaps.length ? round3(Math.min(...bestLaps) / 1000) : null,
      avg_lap_sec: avgLaps.length
        ? round3(avgLaps.reduce((a, b) => a + b, 0) / avgLaps.length / 1000)
        : null,
    });
  }

  return rows.sort((a, b) => Number(b.points_earned ?? 0) - Number(a.points_earned ?? 0));
}

export function buildLapsDataset({
  telemetry,
  session,
  results,
  cleanLapsOnly,
  aggregateByRider,
}: {
  telemetry: EventTelemetryBundle | null;
  session: SessionRow | null;
  results: ResultRow[];
  cleanLapsOnly: boolean;
  aggregateByRider: boolean;
}): SandboxRow[] {
  if (!telemetry || !session) return [];
  const sessTel = telemetry.sessions[session.session_id];
  if (!sessTel?.laps?.length) return [];

  const resById = new Map(
    results.filter((r) => r.session_id === session.session_id).map((r) => [r.rider_id, r]),
  );

  const valid = sessTel.laps.filter(([, , ms, isStart, isOut]) => {
    if (ms === null || ms <= 0) return false;
    if (cleanLapsOnly && (isStart === 1 || isOut === 1)) return false;
    return true;
  });
  if (!valid.length) return [];

  const overallBest = Math.min(...valid.map((l) => l[2]!));
  const medByLap = new Map<number, number>();
  const lapBuckets = new Map<number, number[]>();
  for (const [, lapNo, ms] of valid) {
    const arr = lapBuckets.get(lapNo) ?? [];
    arr.push(ms!);
    lapBuckets.set(lapNo, arr);
  }
  for (const [lapNo, vals] of lapBuckets.entries()) {
    medByLap.set(lapNo, median(vals));
  }

  if (!aggregateByRider) {
    return valid.map(([rid, lapNo, ms, , , , posEnd]) => {
      const r = resById.get(rid);
      const med = medByLap.get(lapNo) ?? ms!;
      return {
        row_id: `${rid}::L${lapNo}`,
        rider_id: rid,
        rider_name: r?.rider_name ?? rid,
        oem: r?.oem ?? "Other",
        team: r?.team ?? "",
        division: session.championship_division,
        event_id: session.event_id,
        lap_number: lapNo,
        lap_sec: round3(ms! / 1000),
        delta_to_best_sec: round3((ms! - overallBest) / 1000),
        delta_to_median_sec: round3((ms! - med) / 1000),
        position_est: posEnd ?? r?.position ?? null,
      };
    });
  }

  const byRider = new Map<string, number[]>();
  for (const [rid, , ms] of valid) {
    const arr = byRider.get(rid) ?? [];
    arr.push(ms! / 1000);
    byRider.set(rid, arr);
  }

  const rows: SandboxRow[] = [];
  for (const [rid, secs] of byRider.entries()) {
    const r = resById.get(rid);
    const mean = secs.reduce((a, b) => a + b, 0) / secs.length;
    const best = Math.min(...secs);
    const max = Math.max(...secs);
    rows.push({
      row_id: rid,
      rider_id: rid,
      rider_name: r?.rider_name ?? rid,
      oem: r?.oem ?? "Other",
      team: r?.team ?? "",
      division: session.championship_division,
      event_id: session.event_id,
      lap_mean_sec: round3(mean),
      lap_std_sec: round3(stdDev(secs)),
      lap_best_sec: round3(best),
      lap_spread_sec: round3(max - best),
      lap_count: secs.length,
    });
  }
  return rows.sort((a, b) => Number(a.lap_std_sec ?? 99) - Number(b.lap_std_sec ?? 99));
}

export function buildSectorsDataset({
  telemetry,
  session,
  results,
  cleanLapsOnly,
  aggregateByRider,
}: {
  telemetry: EventTelemetryBundle | null;
  session: SessionRow | null;
  results: ResultRow[];
  cleanLapsOnly: boolean;
  aggregateByRider: boolean;
}): { rows: SandboxRow[]; segLabels: string[] } {
  if (!telemetry || !session) return { rows: [], segLabels: [] };
  const sessTel = telemetry.sessions[session.session_id];
  if (!sessTel?.segments?.length) return { rows: [], segLabels: [] };

  const resById = new Map(
    results.filter((r) => r.session_id === session.session_id).map((r) => [r.rider_id, r]),
  );

  const dirtySet = new Set<string>();
  if (cleanLapsOnly) {
    for (const [rid, lapNo, , isStart, isOut] of sessTel.laps) {
      if (isStart === 1 || isOut === 1) dirtySet.add(`${rid}::${lapNo}`);
    }
  }

  const segLabels = sessTel.seg_labels.length
    ? sessTel.seg_labels
    : Array.from(new Set(sessTel.segments.map((s) => s[2])))
        .sort((a, b) => a - b)
        .map((i) => `S${i}`);

  const valid = sessTel.segments.filter(([rawRid, lapNo, , ms]) => {
    if (ms === null || ms <= 0) return false;
    const rid = rawRid.replace(/-holeshot$/, "");
    if (cleanLapsOnly && dirtySet.has(`${rid}::${lapNo}`)) return false;
    return true;
  });
  if (!valid.length) return { rows: [], segLabels };

  const bestBySeg = new Map<number, number>();
  for (const [, , segIdx, ms] of valid) {
    const prev = bestBySeg.get(segIdx);
    if (prev === undefined || ms! < prev) bestBySeg.set(segIdx, ms!);
  }

  if (!aggregateByRider) {
    const rows = valid.map(([rawRid, lapNo, segIdx, ms]) => {
      const rid = rawRid.replace(/-holeshot$/, "");
      const r = resById.get(rid);
      const best = bestBySeg.get(segIdx) ?? ms!;
      return {
        row_id: `${rid}::L${lapNo}::S${segIdx}`,
        rider_id: rid,
        rider_name: r?.rider_name ?? rid,
        oem: r?.oem ?? "Other",
        team: r?.team ?? "",
        division: session.championship_division,
        event_id: session.event_id,
        segment_index: segIdx,
        segment_label: segLabels[segIdx - 1] ?? `S${segIdx}`,
        lap_number: lapNo,
        sector_sec: round3(ms! / 1000),
        delta_to_leader_sec: round3((ms! - best) / 1000),
      };
    });
    return { rows, segLabels };
  }

  const buckets = new Map<string, { rid: string; segIdx: number; vals: number[] }>();
  for (const [rawRid, , segIdx, ms] of valid) {
    const rid = rawRid.replace(/-holeshot$/, "");
    const key = `${rid}::${segIdx}`;
    const cur = buckets.get(key) ?? { rid, segIdx, vals: [] };
    cur.vals.push(ms! / 1000);
    buckets.set(key, cur);
  }

  const bestAvgBySeg = new Map<number, number>();
  for (const cur of buckets.values()) {
    const avg = cur.vals.reduce((a, b) => a + b, 0) / cur.vals.length;
    const prev = bestAvgBySeg.get(cur.segIdx);
    if (prev === undefined || avg < prev) bestAvgBySeg.set(cur.segIdx, avg);
  }

  const rows: SandboxRow[] = [];
  for (const cur of buckets.values()) {
    const r = resById.get(cur.rid);
    const avg = cur.vals.reduce((a, b) => a + b, 0) / cur.vals.length;
    const best = Math.min(...cur.vals);
    const leaderAvg = bestAvgBySeg.get(cur.segIdx) ?? avg;
    rows.push({
      row_id: `${cur.rid}::S${cur.segIdx}`,
      rider_id: cur.rid,
      rider_name: r?.rider_name ?? cur.rid,
      oem: r?.oem ?? "Other",
      team: r?.team ?? "",
      division: session.championship_division,
      event_id: session.event_id,
      segment_index: cur.segIdx,
      segment_label: segLabels[cur.segIdx - 1] ?? `S${cur.segIdx}`,
      sector_avg_sec: round3(avg),
      sector_best_sec: round3(best),
      delta_to_leader_sec: round3(avg - leaderAvg),
      sample_count: cur.vals.length,
    });
  }

  rows.sort(
    (a, b) =>
      Number(a.segment_index ?? 0) - Number(b.segment_index ?? 0) ||
      Number(a.sector_avg_sec ?? 999) - Number(b.sector_avg_sec ?? 999),
  );
  return { rows, segLabels };
}

/**
 * Pure, deterministic formula evaluator (never uses eval or dynamic code execution).
 */
export function evaluateFormula(rows: SandboxRow[], spec: FormulaSpec): FormulaResult {
  const metricKey = "derived_value";
  const trimmedLabel = spec.label.trim();
  const metricLabel =
    trimmedLabel ||
    (spec.op === "none"
      ? spec.fieldA
      : spec.op === "sub"
        ? `${spec.fieldA} - ${spec.fieldB}`
        : spec.op === "add"
          ? `${spec.fieldA} + ${spec.fieldB}`
          : spec.op === "div"
            ? `${spec.fieldA} / ${spec.fieldB}`
            : `% of Leader (${spec.fieldA})`);

  if (!spec.fieldA) {
    return {
      rows,
      metricKey,
      metricLabel,
      skippedDivZero: 0,
      skippedMissing: 0,
      validationError: "Select a numeric field for Operand A.",
    };
  }

  if ((spec.op === "sub" || spec.op === "add" || spec.op === "div") && !spec.fieldB) {
    return {
      rows,
      metricKey,
      metricLabel,
      skippedDivZero: 0,
      skippedMissing: 0,
      validationError: "Select Operand B to evaluate this binary formula.",
    };
  }

  let leaderVal: number | null = null;
  if (spec.op === "pct_leader") {
    const positives = rows
      .map((r) => toNum(r[spec.fieldA]))
      .filter((v): v is number => v !== null && v > 0);
    if (!positives.length) {
      return {
        rows: rows.map((r) => ({ ...r, [metricKey]: null })),
        metricKey,
        metricLabel,
        skippedDivZero: 0,
        skippedMissing: rows.length,
        validationError: "No positive numeric values found for % of Leader.",
      };
    }
    leaderVal = spec.lowerIsBetter ? Math.min(...positives) : Math.max(...positives);
  }

  let skippedDivZero = 0;
  let skippedMissing = 0;

  const out = rows.map((row) => {
    const a = toNum(row[spec.fieldA]);
    if (a === null) {
      skippedMissing += 1;
      return { ...row, [metricKey]: null };
    }
    if (spec.op === "none") {
      return { ...row, [metricKey]: round3(a) };
    }
    if (spec.op === "pct_leader") {
      if (leaderVal === null || a <= 0) {
        skippedDivZero += 1;
        return { ...row, [metricKey]: null };
      }
      const pct = spec.lowerIsBetter ? (leaderVal / a) * 100 : (a / leaderVal) * 100;
      return { ...row, [metricKey]: round3(pct) };
    }
    const b = toNum(row[spec.fieldB]);
    if (b === null) {
      skippedMissing += 1;
      return { ...row, [metricKey]: null };
    }
    if (spec.op === "sub") {
      return { ...row, [metricKey]: round3(a - b) };
    }
    if (spec.op === "add") {
      return { ...row, [metricKey]: round3(a + b) };
    }
    if (b === 0) {
      skippedDivZero += 1;
      return { ...row, [metricKey]: null };
    }
    return { ...row, [metricKey]: round3(a / b) };
  });

  return {
    rows: out,
    metricKey,
    metricLabel,
    skippedDivZero,
    skippedMissing,
    validationError: null,
  };
}

export interface HistogramBin {
  label: string;
  count: number;
  start: number;
  end: number;
}

export function buildHistogram(values: number[], requestedBins?: number): HistogramBin[] {
  const valid = values.filter((v) => Number.isFinite(v));
  if (!valid.length) return [];
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  if (min === max) {
    return [{ label: min.toFixed(2), count: valid.length, start: min, end: max }];
  }
  const nBins =
    requestedBins ??
    Math.max(5, Math.min(14, Math.ceil(Math.log2(valid.length) + 1)));
  const width = (max - min) / nBins;
  const counts = new Array<number>(nBins).fill(0);
  for (const v of valid) {
    const rawIdx = Math.floor((v - min) / width);
    const idx = Math.max(0, Math.min(nBins - 1, rawIdx));
    counts[idx] += 1;
  }
  return counts.map((count, i) => {
    const start = min + i * width;
    const end = start + width;
    return {
      label: `${start.toFixed(2)}–${end.toFixed(2)}`,
      count,
      start: round3(start),
      end: round3(end),
    };
  });
}
