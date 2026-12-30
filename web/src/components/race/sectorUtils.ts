import type { LapTuple, ResultRow, SegmentTuple } from "../../data/types";

export interface SectorRiderAvg {
  riderId: string;
  riderName: string;
  bikeNumber: string;
  oem: string;
  avgMs: number;
  bestMs: number;
  deltaMs: number;
  samples: number;
  ratio: number;
}

export interface SectorOemAvg {
  oem: string;
  avgMs: number;
  deltaMs: number;
  samples: number;
}

export interface SectorBreakdown {
  segmentIndex: number;
  label: string;
  fastestSingle: {
    riderId: string;
    riderName: string;
    bikeNumber: string;
    oem: string;
    lapNumber: number;
    ms: number;
  } | null;
  topRiders: SectorRiderAvg[];
  oemRanking: SectorOemAvg[];
  spreadMs: number;
}

function normRid(raw: string): string {
  return raw.replace(/-holeshot$/, "");
}

export function buildSectorBreakdowns(
  segLabels: string[],
  segments: SegmentTuple[],
  laps: LapTuple[],
  results: ResultRow[],
  cleanLapsOnly: boolean,
): SectorBreakdown[] {
  if (!segLabels.length || !segments.length) return [];

  const resById = new Map(results.map((r) => [r.rider_id, r]));

  const dirtyKeys = new Set<string>();
  if (cleanLapsOnly) {
    for (const [rawRid, lapNo, , isStart, isOut] of laps) {
      if (isStart === 1 || isOut === 1) dirtyKeys.add(`${normRid(rawRid)}::${lapNo}`);
    }
  }

  // Gather splits per segment -> rider & per segment -> OEM
  const bySegRider = new Map<number, Map<string, number[]>>();
  const bySegOem = new Map<number, Map<string, number[]>>();
  const fastestSingleBySeg = new Map<number, SectorBreakdown["fastestSingle"]>();

  for (const [rawRid, lapNo, segIdx, segMs] of segments) {
    if (segMs === null || segMs <= 0) continue;
    const rid = normRid(rawRid);
    if (cleanLapsOnly && dirtyKeys.has(`${rid}::${lapNo}`)) continue;
    const meta = resById.get(rid);
    if (!meta) continue;

    // Rider bucket
    let rMap = bySegRider.get(segIdx);
    if (!rMap) {
      rMap = new Map();
      bySegRider.set(segIdx, rMap);
    }
    const rArr = rMap.get(rid) ?? [];
    rArr.push(segMs);
    rMap.set(rid, rArr);

    // OEM bucket
    let oMap = bySegOem.get(segIdx);
    if (!oMap) {
      oMap = new Map();
      bySegOem.set(segIdx, oMap);
    }
    const oArr = oMap.get(meta.oem) ?? [];
    oArr.push(segMs);
    oMap.set(meta.oem, oArr);

    // Single fastest split
    const curFast = fastestSingleBySeg.get(segIdx);
    if (!curFast || segMs < curFast.ms) {
      fastestSingleBySeg.set(segIdx, {
        riderId: rid,
        riderName: meta.rider_name,
        bikeNumber: meta.bike_number || String(meta.position),
        oem: meta.oem,
        lapNumber: lapNo,
        ms: segMs,
      });
    }
  }

  return segLabels.map((lbl, idx) => {
    const segIdx = idx + 1;
    const rMap = bySegRider.get(segIdx) ?? new Map<string, number[]>();
    const rankedRiders = Array.from(rMap.entries())
      .filter(([, vals]) => vals.length >= (cleanLapsOnly ? 3 : 1))
      .map(([rid, vals]) => {
        const meta = resById.get(rid)!;
        const avgMs = vals.reduce((a, b) => a + b, 0) / vals.length;
        return {
          riderId: rid,
          riderName: meta.rider_name,
          bikeNumber: meta.bike_number || String(meta.position),
          oem: meta.oem,
          avgMs,
          bestMs: Math.min(...vals),
          deltaMs: 0,
          samples: vals.length,
          ratio: 1,
        };
      })
      .sort((a, b) => a.avgMs - b.avgMs);

    const topRiders = rankedRiders.slice(0, 6);
    const leadAvg = topRiders[0]?.avgMs ?? 0;
    const lastAvg = topRiders[topRiders.length - 1]?.avgMs ?? leadAvg;
    const span = Math.max(120, lastAvg - leadAvg);
    for (const row of topRiders) {
      row.deltaMs = row.avgMs - leadAvg;
      row.ratio = Math.max(0.28, Math.min(1, 1 - row.deltaMs / (span * 1.25)));
    }

    const oMap = bySegOem.get(segIdx) ?? new Map<string, number[]>();
    const oemRanking: SectorOemAvg[] = Array.from(oMap.entries())
      .filter(([, vals]) => vals.length >= 5)
      .map(([oem, vals]) => ({
        oem,
        avgMs: vals.reduce((a, b) => a + b, 0) / vals.length,
        deltaMs: 0,
        samples: vals.length,
      }))
      .sort((a, b) => a.avgMs - b.avgMs);
    const leadOemAvg = oemRanking[0]?.avgMs ?? 0;
    for (const o of oemRanking) {
      o.deltaMs = o.avgMs - leadOemAvg;
    }

    return {
      segmentIndex: segIdx,
      label: lbl,
      fastestSingle: fastestSingleBySeg.get(segIdx) ?? null,
      topRiders,
      oemRanking: oemRanking.slice(0, 5),
      spreadMs: lastAvg - leadAvg,
    };
  });
}
