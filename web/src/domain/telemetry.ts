/** Client-side telemetry math operating on compact lazy-loaded tuple arrays. */

import type { LapChartTuple, LapTuple, SegmentTuple } from "../data/types";

export interface ConsistencyRow {
  rider_id: string;
  valid_laps: number;
  best_ms: number;
  median_ms: number;
  mean_ms: number;
  worst_ms: number;
  iqr_ms: number;
  std_ms: number;
  cv_pct: number;
  degradation_ms_per_lap: number;
}

export interface IdealLapRow {
  rider_id: string;
  actual_best_ms: number;
  ideal_lap_ms: number;
  potential_gain_ms: number;
  segments_covered: number;
}

export interface LapFlowRow {
  rider_id: string;
  lap_1_pos: number;
  final_pos: number;
  net_gain: number;
  laps_led: number;
  laps_top3: number;
  passes_made: number;
  spots_lost: number;
  peak_pos: number;
  lowest_pos: number;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function tagOutlierLaps(laps: LapTuple[], outlierFactor: number): LapTuple[] {
  const nonStart = new Map<string, number[]>();
  for (const row of laps) {
    const [rid, lapNum, ms] = row;
    if (lapNum > 1 && ms !== null && ms > 0) {
      const arr = nonStart.get(rid) ?? [];
      arr.push(ms);
      nonStart.set(rid, arr);
    }
  }
  const medians = new Map<string, number>();
  for (const [rid, arr] of nonStart.entries()) {
    arr.sort((a, b) => a - b);
    medians.set(rid, quantile(arr, 0.5));
  }
  return laps.map((row) => {
    const [rid, lapNum, ms, isStart, , rank, posEnd] = row;
    const med = medians.get(rid);
    const out =
      lapNum === 1 ||
      ms === null ||
      ms <= 0 ||
      (med !== undefined && (ms > med * outlierFactor || ms < med * 0.55));
    return [rid, lapNum, ms, isStart, out ? 1 : 0, rank, posEnd];
  });
}

export function computeConsistency(laps: LapTuple[], cleanOnly: boolean): ConsistencyRow[] {
  const byRider = new Map<string, { lap: number; ms: number }[]>();
  for (const [rid, lap, ms, , isOut] of laps) {
    if (ms === null || ms <= 0) continue;
    if (cleanOnly && isOut === 1) continue;
    const arr = byRider.get(rid) ?? [];
    arr.push({ lap, ms });
    byRider.set(rid, arr);
  }
  const out: ConsistencyRow[] = [];
  for (const [rid, pairs] of byRider.entries()) {
    const vals = pairs.map((p) => p.ms).sort((a, b) => a - b);
    const n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const med = quantile(vals, 0.5);
    const q25 = quantile(vals, 0.25);
    const q75 = quantile(vals, 0.75);
    const variance = n >= 2 ? vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
    const std = Math.sqrt(variance);

    // OLS degradation slope (ms/lap)
    let slope = 0;
    if (n >= 3) {
      const meanX = pairs.reduce((s, p) => s + p.lap, 0) / n;
      let num = 0;
      let den = 0;
      for (const p of pairs) {
        num += (p.lap - meanX) * (p.ms - mean);
        den += (p.lap - meanX) ** 2;
      }
      slope = den > 0 ? num / den : 0;
    }

    out.push({
      rider_id: rid,
      valid_laps: n,
      best_ms: Math.round(vals[0]),
      median_ms: Math.round(med),
      mean_ms: Math.round(mean),
      worst_ms: Math.round(vals[n - 1]),
      iqr_ms: Math.round(q75 - q25),
      std_ms: Math.round(std),
      cv_pct: mean > 0 ? Number(((std / mean) * 100).toFixed(2)) : 0,
      degradation_ms_per_lap: Number(slope.toFixed(1)),
    });
  }
  return out.sort((a, b) => a.median_ms - b.median_ms);
}

export function computeIdealLaps(
  laps: LapTuple[],
  segments: SegmentTuple[],
  cleanOnly: boolean,
): IdealLapRow[] {
  if (!laps.length || !segments.length) return [];
  const validKey = new Set<string>();
  const bestActual = new Map<string, number>();

  for (const [rid, lap, ms, , isOut] of laps) {
    if (ms === null || ms <= 0) continue;
    if (cleanOnly && isOut === 1) continue;
    validKey.add(`${rid}::${lap}`);
    const cur = bestActual.get(rid);
    if (cur === undefined || ms < cur) bestActual.set(rid, ms);
  }

  const bestSegs = new Map<string, Map<number, number>>();
  for (const [rid, lap, segIdx, segMs] of segments) {
    if (segMs === null || segMs <= 0) continue;
    if (!validKey.has(`${rid}::${lap}`)) continue;
    let map = bestSegs.get(rid);
    if (!map) {
      map = new Map<number, number>();
      bestSegs.set(rid, map);
    }
    const cur = map.get(segIdx);
    if (cur === undefined || segMs < cur) map.set(segIdx, segMs);
  }

  const rows: IdealLapRow[] = [];
  for (const [rid, segMap] of bestSegs.entries()) {
    const actual = bestActual.get(rid);
    if (actual === undefined || segMap.size < 2) continue;
    let sum = 0;
    for (const v of segMap.values()) sum += v;
    rows.push({
      rider_id: rid,
      actual_best_ms: actual,
      ideal_lap_ms: sum,
      potential_gain_ms: Math.max(0, actual - sum),
      segments_covered: segMap.size,
    });
  }
  return rows.sort((a, b) => a.ideal_lap_ms - b.ideal_lap_ms);
}

export function computeLapFlow(chart: LapChartTuple[]): LapFlowRow[] {
  const byRider = new Map<string, LapChartTuple[]>();
  for (const r of chart) {
    const arr = byRider.get(r[0]) ?? [];
    arr.push(r);
    byRider.set(r[0], arr);
  }
  const rows: LapFlowRow[] = [];
  for (const [rid, arr] of byRider.entries()) {
    arr.sort((a, b) => a[1] - b[1]);
    const lap1 = arr[0][2];
    const fin = arr[arr.length - 1][2];
    let led = 0;
    let top3 = 0;
    let gained = 0;
    let lost = 0;
    let minP = 999;
    let maxP = 0;
    for (const [, , pos, chg] of arr) {
      if (pos === 1) led++;
      if (pos <= 3) top3++;
      if (chg > 0) gained += chg;
      if (chg < 0) lost += Math.abs(chg);
      if (pos < minP) minP = pos;
      if (pos > maxP) maxP = pos;
    }
    rows.push({
      rider_id: rid,
      lap_1_pos: lap1,
      final_pos: fin,
      net_gain: lap1 - fin,
      laps_led: led,
      laps_top3: top3,
      passes_made: gained,
      spots_lost: lost,
      peak_pos: minP,
      lowest_pos: maxP,
    });
  }
  return rows.sort((a, b) => a.final_pos - b.final_pos);
}

export function computeFieldMedianByLap(
  laps: LapTuple[],
  cleanOnly: boolean,
): { lap: number; medianMs: number }[] {
  const byLap = new Map<number, number[]>();
  for (const [, lap, ms, , isOut] of laps) {
    if (ms === null || ms <= 0) continue;
    if (cleanOnly && isOut === 1) continue;
    const arr = byLap.get(lap) ?? [];
    arr.push(ms);
    byLap.set(lap, arr);
  }
  return Array.from(byLap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([lap, arr]) => {
      arr.sort((a, b) => a - b);
      return { lap, medianMs: quantile(arr, 0.5) };
    });
}
