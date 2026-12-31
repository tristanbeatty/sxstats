import type {
  Division,
  EventRow,
  EventTelemetryBundle,
  ResultRow,
  RiderRow,
  SessionRow,
  StandingsRow,
} from "../../data/types";

export type FinishTier = "win" | "podium" | "top5" | "top10" | "mid" | "dnf" | "empty";

export interface FormDot {
  eventId: string;
  roundNumber: number;
  cityShort: string;
  cityFull: string;
  position: number | null;
  points: number | null;
  status: string;
  tier: FinishTier;
  isSelected: boolean;
}

export interface RiderLedgerEntry {
  row: StandingsRow;
  bikeNumber: string;
  form: FormDot[];
}

export interface TrajectoryPoint {
  roundNumber: number;
  eventId: string;
  cityShort: string;
  cityFull: string;
  p1Points: number | null;
  p2Points: number | null;
  p1Delta: number;
  p2Delta: number;
}

export interface SectorMetric {
  label: string;
  avgMs: number;
  bestMs: number;
  leaderAvgMs: number;
  ratio: number; // 0..1 precision fill (1 = fastest in top 5 / field)
  rank: number;
  deltaMs: number;
}

export interface SpotlightRider {
  result: ResultRow;
  paceRatio: number; // 0..1 vs fastest best lap in main
  consistencyRatio: number; // 0..1 derived from clean lap variance or lap gap
  qualPos: number | null;
  posDelta: number | null;
  avgCleanLapMs: number | null;
  sectorMetrics: SectorMetric[];
}

const CITY_ABBR: Record<string, string> = {
  "Anaheim 1": "A1",
  "Anaheim 2": "A2",
  "San Diego": "SD",
  "San Francisco": "SF",
  "Oakland": "OAK",
  "Houston": "HOU",
  "Tampa": "TPA",
  "Glendale": "GLN",
  "Seattle": "SEA",
  "Arlington": "ARL",
  "Daytona Beach": "DAY",
  "Daytona": "DAY",
  "Indianapolis": "IND",
  "Birmingham": "BHM",
  "Detroit": "DET",
  "St. Louis": "STL",
  "Nashville": "NSH",
  "Cleveland": "CLE",
  "Philadelphia": "PHL",
  "Pittsburgh": "PIT",
  "Denver": "DEN",
  "Salt Lake City": "SLC",
  "Foxborough": "FOX",
  "East Rutherford": "ERU",
  "Atlanta": "ATL",
};

const OEM_VAR_MAP: Record<string, string> = {
  honda: "var(--sx-oem-honda)",
  yamaha: "var(--sx-oem-yamaha)",
  ktm: "var(--sx-oem-ktm)",
  kawasaki: "var(--sx-oem-kawasaki)",
  husqvarna: "var(--sx-oem-husqvarna)",
  gasgas: "var(--sx-oem-gasgas)",
  suzuki: "var(--sx-oem-suzuki)",
  triumph: "var(--sx-oem-triumph)",
  beta: "var(--sx-oem-beta)",
  ducati: "var(--sx-oem-ducati)",
  stark: "var(--sx-oem-stark)",
};

export function oemColorVar(oem: string | null | undefined): string {
  if (!oem) return "var(--sx-oem-other)";
  const key = oem.trim().toLowerCase();
  return OEM_VAR_MAP[key] ?? "var(--sx-oem-other)";
}

export function cityShortLabel(cityOrName: string | null | undefined): string {
  if (!cityOrName) return "RND";
  const cleaned = cityOrName.replace(/^\d{4}\s+/, "").trim();
  if (CITY_ABBR[cleaned]) return CITY_ABBR[cleaned];
  const letters = cleaned.replace(/[^A-Za-z]/g, "").toUpperCase();
  return letters.slice(0, 3) || "RND";
}

export function formatFormatTag(formatType: string): string {
  if (formatType === "triple_crown") return "Triple Crown";
  if (formatType === "east_west_showdown") return "Showdown";
  return "Standard SX";
}

export function formatDateEditorial(isoDate: string): string {
  if (!isoDate) return "";
  const dt = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatLapShort(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return "—";
  const totalSec = ms / 1000;
  if (totalSec >= 60) {
    const mins = Math.floor(totalSec / 60);
    const rem = totalSec - mins * 60;
    return `${mins}:${rem.toFixed(3).padStart(6, "0")}`;
  }
  return totalSec.toFixed(3);
}

export function formatGapShort(ms: number | null | undefined, pos: number): string {
  if (pos === 1) return "WIN";
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return "—";
  return `+${(ms / 1000).toFixed(3)}`;
}

export function formatSegShort(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return "—";
  return `${(ms / 1000).toFixed(2)}s`;
}

const NAME_SUFFIXES = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "v"]);

export function shortLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fullName;
  if (parts.length >= 2 && NAME_SUFFIXES.has(parts[parts.length - 1].toLowerCase())) {
    return parts[parts.length - 2];
  }
  return parts[parts.length - 1];
}

export function splitRiderName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: fullName };
  if (parts.length === 1) return { firstName: "", lastName: parts[0] };
  if (parts.length >= 3 && NAME_SUFFIXES.has(parts[parts.length - 1].toLowerCase())) {
    return {
      firstName: parts.slice(0, -2).join(" "),
      lastName: parts.slice(-2).join(" "),
    };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function classifyFinishTier(position: number | null, status: string | null): FinishTier {
  if (position === null || !status) return "empty";
  const st = status.toUpperCase();
  if (st === "DNF" || st === "DQ" || st === "DSQ" || st === "DNS") return "dnf";
  if (position === 1) return "win";
  if (position <= 3) return "podium";
  if (position <= 5) return "top5";
  if (position <= 10) return "top10";
  return "mid";
}

export function tierColorVar(tier: FinishTier, position?: number | null): string {
  switch (tier) {
    case "win":
      return "var(--sx-tier-win)";
    case "podium":
      return "var(--sx-tier-podium)";
    case "top5":
      return "var(--sx-tier-top5)";
    case "top10":
    case "mid": {
      if (position !== null && position !== undefined && position >= 6) {
        const t = Math.max(0, Math.min(1, (position - 6) / 16));
        const strongPct = Math.round((1 - t) * 100);
        return `color-mix(in srgb, var(--sx-tier-grey-strong) ${strongPct}%, var(--sx-tier-grey-floor))`;
      }
      return tier === "top10" ? "var(--sx-tier-grey-strong)" : "var(--sx-tier-mid)";
    }
    case "dnf":
      return "var(--sx-tier-dnf)";
    default:
      return "var(--sx-tier-empty)";
  }
}

export interface MainEventHighlights {
  holeshot: ResultRow | null;
  fastestSingle: { rider: ResultRow; lapMs: number } | null;
  fastestAvg: { rider: ResultRow; avgMs: number; lapsCount: number } | null;
}

export function computeMainHighlights(
  sessionResults: ResultRow[],
  session: SessionRow | null,
  telemetry: EventTelemetryBundle | null,
  cleanLapsOnly: boolean,
): MainEventHighlights {
  const holeshot =
    sessionResults.find(
      (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
    ) ?? null;

  let fastestSingle: MainEventHighlights["fastestSingle"] = null;
  for (const r of sessionResults) {
    if (r.best_lap_ms !== null && r.best_lap_ms > 0) {
      if (!fastestSingle || r.best_lap_ms < fastestSingle.lapMs) {
        fastestSingle = { rider: r, lapMs: r.best_lap_ms };
      }
    }
  }

  let fastestAvg: MainEventHighlights["fastestAvg"] = null;
  const maxLaps = sessionResults.reduce((mx, r) => Math.max(mx, r.laps_completed || 0), 0);
  const minLapsReq = maxLaps > 0 ? Math.max(3, Math.floor(maxLaps * 0.5)) : 3;
  const sessTelem = session && telemetry && telemetry.event_id === session.event_id
    ? telemetry.sessions[session.session_id]
    : undefined;

  if (sessTelem?.laps?.length) {
    const byId = new Map(sessionResults.map((r) => [r.rider_id, r]));
    const buckets = new Map<string, number[]>();
    for (const [rid, , lapMs, isStart, isOut] of sessTelem.laps) {
      if (lapMs === null || lapMs <= 0) continue;
      if (cleanLapsOnly && (isStart === 1 || isOut === 1)) continue;
      const arr = buckets.get(rid) ?? [];
      arr.push(lapMs);
      buckets.set(rid, arr);
    }
    const minCleanReq = Math.max(3, cleanLapsOnly ? minLapsReq - 2 : minLapsReq);
    for (const [rid, vals] of buckets.entries()) {
      const r = byId.get(rid);
      if (!r || vals.length < minCleanReq) continue;
      const avgMs = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (!fastestAvg || avgMs < fastestAvg.avgMs) {
        fastestAvg = { rider: r, avgMs, lapsCount: vals.length };
      }
    }
  }

  if (!fastestAvg) {
    for (const r of sessionResults) {
      if (r.avg_lap_ms !== null && r.avg_lap_ms > 0 && r.laps_completed >= minLapsReq) {
        if (!fastestAvg || r.avg_lap_ms < fastestAvg.avgMs) {
          fastestAvg = { rider: r, avgMs: r.avg_lap_ms, lapsCount: r.laps_completed };
        }
      }
    }
  }

  return { holeshot, fastestSingle, fastestAvg };
}

export function findPointsPayingSession(
  eventId: string,
  division: Division,
  sessions: SessionRow[],
): { session: SessionRow | null; isFallbackDivision: boolean } {
  const paying = sessions.filter((s) => s.event_id === eventId && s.is_points_paying);
  const exact = paying.find((s) => s.championship_division === division);
  if (exact) return { session: exact, isFallbackDivision: false };
  if (division !== "450SX") {
    const any250 = paying.find((s) => s.race_class === "250");
    if (any250) return { session: any250, isFallbackDivision: true };
  }
  return { session: paying[0] ?? null, isFallbackDivision: Boolean(paying[0]) };
}

export function buildRiderLedger(
  snap: StandingsRow[],
  seasonEvents: EventRow[],
  seasonSessions: SessionRow[],
  results: ResultRow[],
  riders: RiderRow[],
  division: Division,
  selectedEventId: string | null,
): RiderLedgerEntry[] {
  const sortedEvents = [...seasonEvents].sort((a, b) => a.round_number - b.round_number);
  const riderLookup = new Map(riders.map((r) => [r.rider_id, r]));

  // Map season bike number preferring most recent main/result entry in that season
  const bikeByRider = new Map<string, string>();
  const sortedResults = [...results].sort((a, b) => b.event_id.localeCompare(a.event_id));
  for (const r of sortedResults) {
    if (r.bike_number && !bikeByRider.has(r.rider_id)) {
      bikeByRider.set(r.rider_id, r.bike_number);
    }
  }

  // Map exact division points-paying session per event
  const divSessByEvent = new Map<string, string>();
  for (const s of seasonSessions) {
    if (s.is_points_paying && s.championship_division === division) {
      divSessByEvent.set(s.event_id, s.session_id);
    }
  }

  // Lookup result by `${session_id}::${rider_id}`
  const resMap = new Map<string, ResultRow>();
  for (const r of results) {
    if (divSessByEvent.get(r.event_id) === r.session_id) {
      resMap.set(`${r.event_id}::${r.rider_id}`, r);
    }
  }

  return snap.map((row) => {
    const bikeNumber =
      bikeByRider.get(row.rider_id) ||
      riderLookup.get(row.rider_id)?.current_number ||
      String(row.rank);
    const form: FormDot[] = sortedEvents.map((ev) => {
      const hit = resMap.get(`${ev.event_id}::${row.rider_id}`);
      return {
        eventId: ev.event_id,
        roundNumber: ev.round_number,
        cityShort: cityShortLabel(ev.city_state || ev.event_name),
        cityFull: ev.city_state || ev.event_name.replace(/^\d{4}\s+/, ""),
        position: hit ? hit.position : null,
        points: hit ? hit.points_earned : null,
        status: hit ? hit.status : "",
        tier: hit ? classifyFinishTier(hit.position, hit.status) : "empty",
        isSelected: ev.event_id === selectedEventId,
      };
    });
    return { row, bikeNumber, form };
  });
}

export function buildTrajectory(
  standings: StandingsRow[],
  seasonEvents: EventRow[],
  division: Division,
  p1Id: string | undefined,
  p2Id: string | undefined,
): TrajectoryPoint[] {
  if (!p1Id) return [];
  const sub = standings.filter((r) => r.championship_division === division);
  const p1ByRnd = new Map<number, StandingsRow>();
  const p2ByRnd = new Map<number, StandingsRow>();
  for (const r of sub) {
    if (r.rider_id === p1Id) p1ByRnd.set(r.round_number, r);
    if (p2Id && r.rider_id === p2Id) p2ByRnd.set(r.round_number, r);
  }
  const evByRnd = new Map(seasonEvents.map((e) => [e.round_number, e]));
  const rounds = Array.from(new Set(sub.map((r) => r.round_number))).sort((a, b) => a - b);

  return rounds.map((rn) => {
    const ev = evByRnd.get(rn);
    const r1 = p1ByRnd.get(rn);
    const r2 = p2ByRnd.get(rn);
    return {
      roundNumber: rn,
      eventId: ev?.event_id ?? "",
      cityShort: cityShortLabel(ev?.city_state || ev?.event_name),
      cityFull: ev?.city_state || ev?.event_name.replace(/^\d{4}\s+/, "") || `Round ${rn}`,
      p1Points: r1 ? r1.cumulative_points : null,
      p2Points: r2 ? r2.cumulative_points : null,
      p1Delta: r1 ? r1.round_points : 0,
      p2Delta: r2 ? r2.round_points : 0,
    };
  });
}

/**
 * Fritsch-Carlson monotone cubic spline SVG path generator.
 * Produces smooth curves without artificial overshoot above/below data points.
 */
export function buildMonotoneSplinePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
  }

  const n = pts.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.0001, pts[i + 1].x - pts[i].x);
    const dyi = pts[i + 1].y - pts[i].y;
    dx.push(dxi);
    dy.push(dyi);
    m.push(dyi / dxi);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = pts[i].x + h;
    const cp1y = pts[i].y + tangents[i] * h;
    const cp2x = pts[i + 1].x - h;
    const cp2y = pts[i + 1].y - tangents[i + 1] * h;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export function computeSpotlightData(
  top5: ResultRow[],
  session: SessionRow | null,
  telemetry: EventTelemetryBundle | null,
  qualMap: Map<string, { qualPos: number; posDelta: number }>,
  cleanLapsOnly: boolean,
): { riders: SpotlightRider[]; hasSectors: boolean; segLabels: string[] } {
  if (!top5.length) return { riders: [], hasSectors: false, segLabels: [] };

  const validBestLaps = top5
    .map((r) => r.best_lap_ms)
    .filter((v): v is number => v !== null && v > 0);
  const fastestBest = validBestLaps.length ? Math.min(...validBestLaps) : 0;

  const sessTelem = session && telemetry ? telemetry.sessions[session.session_id] : undefined;
  const segLabels = sessTelem?.seg_labels ?? [];
  const hasSectors = Boolean(sessTelem && segLabels.length > 0 && sessTelem.segments.length > 0);

  // Average clean lap pace per rider from lazy telemetry
  const riderAvgLap = new Map<string, number>();
  const riderStdLap = new Map<string, number>();
  if (sessTelem?.laps?.length) {
    const buckets = new Map<string, number[]>();
    for (const lap of sessTelem.laps) {
      const [rid, , lapMs, isStart, isOutlier] = lap;
      if (lapMs === null || lapMs <= 0) continue;
      if (cleanLapsOnly && (isStart === 1 || isOutlier === 1)) continue;
      const arr = buckets.get(rid) ?? [];
      arr.push(lapMs);
      buckets.set(rid, arr);
    }
    for (const [rid, vals] of buckets.entries()) {
      if (!vals.length) continue;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      riderAvgLap.set(rid, mean);
      riderStdLap.set(rid, Math.sqrt(variance));
    }
  }

  // Compute average & best segment time per (rider, segment_index) for top 5
  const segBuckets = new Map<string, number[]>();
  if (hasSectors && sessTelem) {
    const topIds = new Set(top5.map((r) => r.rider_id));
    // Track outlier laps to honor cleanLapsOnly
    const dirtySet = new Set<string>();
    if (cleanLapsOnly) {
      for (const [rid, lapNo, , isStart, isOutlier] of sessTelem.laps) {
        if (isStart === 1 || isOutlier === 1) dirtySet.add(`${rid}::${lapNo}`);
      }
    }
    for (const [rawRid, lapNo, segIdx, segMs] of sessTelem.segments) {
      const rid = rawRid.replace(/-holeshot$/, "");
      if (!topIds.has(rid) || segMs === null || segMs <= 0) continue;
      if (cleanLapsOnly && dirtySet.has(`${rid}::${lapNo}`)) continue;
      const key = `${rid}::${segIdx}`;
      const arr = segBuckets.get(key) ?? [];
      arr.push(segMs);
      segBuckets.set(key, arr);
    }
  }

  // Leader average per segment across top 5 for relative precision fill
  const segLeaderAvg = new Map<number, number>();
  const segSlowestAvg = new Map<number, number>();
  const segRanking = new Map<number, { riderId: string; avg: number }[]>();
  if (hasSectors) {
    for (let sIdx = 1; sIdx <= segLabels.length; sIdx++) {
      const entries: { riderId: string; avg: number }[] = [];
      for (const r of top5) {
        const vals = segBuckets.get(`${r.rider_id}::${sIdx}`);
        if (vals?.length) {
          entries.push({
            riderId: r.rider_id,
            avg: vals.reduce((a, b) => a + b, 0) / vals.length,
          });
        }
      }
      entries.sort((a, b) => a.avg - b.avg);
      segRanking.set(sIdx, entries);
      if (entries.length) {
        segLeaderAvg.set(sIdx, entries[0].avg);
        segSlowestAvg.set(sIdx, entries[entries.length - 1].avg);
      }
    }
  }

  const riders: SpotlightRider[] = top5.map((res) => {
    const paceRatio =
      fastestBest > 0 && res.best_lap_ms && res.best_lap_ms > 0
        ? Math.max(0.28, Math.min(1, 1 - (res.best_lap_ms - fastestBest) / 2800))
        : Math.max(0.35, 1 - (res.position - 1) * 0.14);

    const std = riderStdLap.get(res.rider_id);
    const consistencyRatio =
      std !== undefined
        ? Math.max(0.32, Math.min(1, 1 - Math.max(0, std - 350) / 2400))
        : Math.max(0.45, 1 - (res.position - 1) * 0.11);

    const sectorMetrics: SectorMetric[] = hasSectors
      ? segLabels.map((lbl, idx) => {
          const sIdx = idx + 1;
          const vals = segBuckets.get(`${res.rider_id}::${sIdx}`) ?? [];
          const avgMs = vals.length
            ? vals.reduce((a, b) => a + b, 0) / vals.length
            : 0;
          const bestMs = vals.length ? Math.min(...vals) : 0;
          const leaderAvgMs = segLeaderAvg.get(sIdx) ?? avgMs;
          const slowestAvgMs = segSlowestAvg.get(sIdx) ?? avgMs + 500;
          const span = Math.max(180, slowestAvgMs - leaderAvgMs);
          const ratio = avgMs > 0 ? Math.max(0.28, Math.min(1, 1 - (avgMs - leaderAvgMs) / (span * 1.25))) : 0.25;
          const ranked = segRanking.get(sIdx) ?? [];
          const rankIdx = ranked.findIndex((e) => e.riderId === res.rider_id);
          return {
            label: lbl,
            avgMs,
            bestMs,
            leaderAvgMs,
            ratio,
            rank: rankIdx >= 0 ? rankIdx + 1 : top5.length,
            deltaMs: avgMs > 0 ? avgMs - leaderAvgMs : 0,
          };
        })
      : [];

    const q = qualMap.get(res.rider_id);
    return {
      result: res,
      paceRatio,
      consistencyRatio,
      qualPos: q ? q.qualPos : null,
      posDelta: q ? q.posDelta : null,
      avgCleanLapMs: riderAvgLap.get(res.rider_id) ?? res.avg_lap_ms ?? null,
      sectorMetrics,
    };
  });

  return { riders, hasSectors, segLabels };
}
