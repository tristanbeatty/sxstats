/**
 * Pure client-side Lap-by-Lap Race Replay engine.
 * Derives cumulative elapsed clocks, gaps to leader, intervals, overtakes, lead changes,
 * fastest laps, and lap story callouts directly from existing `laps` + `lap_chart` tuples.
 */

import type { LapChartTuple, LapTuple, ResultRow } from "../data/types";

export interface ReplayRow {
  riderId: string;
  riderName: string;
  bikeNumber: string;
  oem: string;
  team: string;
  position: number;
  posChange: number;
  lapTimeMs: number | null;
  elapsedMs: number;
  gapToLeaderMs: number;
  intervalMs: number;
  isFastestLapOfRace: boolean;
  isHoleshot: boolean;
}

export interface ReplayStoryItem {
  kind: "holeshot" | "lead_change" | "fastest_lap" | "big_mover";
  label: string;
  riderId: string;
  detail: string;
}

export interface ReplayFrame {
  lapNumber: number;
  leaderRiderId: string;
  leaderElapsedMs: number;
  isLeadChange: boolean;
  rows: ReplayRow[];
  retiredRiders: { riderId: string; riderName: string; bikeNumber: string; oem: string; lastLap: number }[];
  stories: ReplayStoryItem[];
}

export interface ReplayTimeline {
  totalLaps: number;
  maxElapsedMs: number;
  leadChangeLaps: number[];
  fastestLapOverall: { riderId: string; riderName: string; lapNumber: number; lapTimeMs: number } | null;
  frames: ReplayFrame[];
}

function normRiderId(raw: string): string {
  return raw.replace(/-holeshot$/, "");
}

export function buildReplayTimeline(
  laps: LapTuple[],
  lapChart: LapChartTuple[],
  results: ResultRow[],
): ReplayTimeline {
  if (!laps.length) {
    return {
      totalLaps: 0,
      maxElapsedMs: 0,
      leadChangeLaps: [],
      fastestLapOverall: null,
      frames: [],
    };
  }

  const resById = new Map<string, ResultRow>();
  for (const r of results) {
    resById.set(r.rider_id, r);
  }

  // Group lap times and end-of-lap positions by normalized rider_id
  const lapByRider = new Map<string, Map<number, LapTuple>>();
  let totalLaps = 0;
  for (const lap of laps) {
    const rid = normRiderId(lap[0]);
    const lapNo = lap[1];
    if (lapNo > totalLaps) totalLaps = lapNo;
    let m = lapByRider.get(rid);
    if (!m) {
      m = new Map<number, LapTuple>();
      lapByRider.set(rid, m);
    }
    m.set(lapNo, lap);
  }

  const chartByKey = new Map<string, LapChartTuple>();
  for (const lc of lapChart) {
    const rid = normRiderId(lc[0]);
    chartByKey.set(`${rid}::${lc[1]}`, lc);
  }

  // Precompute cumulative elapsed times and max lap completed per rider
  const elapsedByRiderLap = new Map<string, number>();
  const lastLapByRider = new Map<string, number>();
  let fastestLapOverall: ReplayTimeline["fastestLapOverall"] = null;

  for (const [rid, map] of lapByRider.entries()) {
    const sortedLapNos = Array.from(map.keys()).sort((a, b) => a - b);
    let running = 0;
    let lastLap = 0;
    for (const ln of sortedLapNos) {
      const tuple = map.get(ln)!;
      const ms = tuple[2];
      if (ms !== null && ms > 0) {
        running += ms;
        if (
          tuple[3] === 0 && // exclude lap 1 start straight from overall fastest lap
          (!fastestLapOverall || ms < fastestLapOverall.lapTimeMs)
        ) {
          fastestLapOverall = {
            riderId: rid,
            riderName: resById.get(rid)?.rider_name ?? rid,
            lapNumber: ln,
            lapTimeMs: ms,
          };
        }
      }
      elapsedByRiderLap.set(`${rid}::${ln}`, running);
      if (ln > lastLap) lastLap = ln;
    }
    lastLapByRider.set(rid, lastLap);
  }

  const frames: ReplayFrame[] = [];
  const leadChangeLaps: number[] = [];
  let prevLeaderId = "";
  let runningFastestMs = Infinity;
  let maxElapsedMs = 0;

  for (let ln = 1; ln <= totalLaps; ln++) {
    const activeEntries: {
      rid: string;
      position: number;
      posChange: number;
      lapTimeMs: number | null;
      elapsedMs: number;
      isStartLap: boolean;
    }[] = [];

    for (const [rid, map] of lapByRider.entries()) {
      const tuple = map.get(ln);
      if (!tuple) continue;
      const lc = chartByKey.get(`${rid}::${ln}`);
      const elapsedMs = elapsedByRiderLap.get(`${rid}::${ln}`) ?? 0;
      const fallbackPos = tuple[6] ?? 99;
      activeEntries.push({
        rid,
        position: lc ? lc[2] : fallbackPos,
        posChange: lc ? lc[3] : 0,
        lapTimeMs: tuple[2],
        elapsedMs,
        isStartLap: tuple[3] === 1,
      });
    }

    activeEntries.sort((a, b) => a.position - b.position || a.elapsedMs - b.elapsedMs);
    if (!activeEntries.length) continue;

    // Assign clean sequential positions only if data had ties/missing values
    const leader = activeEntries[0];
    const leaderElapsedMs = leader.elapsedMs;
    if (leaderElapsedMs > maxElapsedMs) maxElapsedMs = leaderElapsedMs;

    const isLeadChange = ln > 1 && prevLeaderId !== "" && leader.rid !== prevLeaderId;
    if (isLeadChange) leadChangeLaps.push(ln);
    prevLeaderId = leader.rid;

    // Track new fastest lap record dropping on this lap
    let lapFastestEntry: { rid: string; ms: number } | null = null;
    for (const e of activeEntries) {
      if (!e.isStartLap && e.lapTimeMs !== null && e.lapTimeMs > 0 && e.lapTimeMs < runningFastestMs) {
        if (!lapFastestEntry || e.lapTimeMs < lapFastestEntry.ms) {
          lapFastestEntry = { rid: e.rid, ms: e.lapTimeMs };
        }
      }
    }
    if (lapFastestEntry) {
      runningFastestMs = lapFastestEntry.ms;
    }

    const rows: ReplayRow[] = activeEntries.map((e, idx) => {
      const meta = resById.get(e.rid);
      const prevElapsed = idx > 0 ? activeEntries[idx - 1].elapsedMs : e.elapsedMs;
      const officialHs =
        Boolean(meta?.holeshot) &&
        (meta?.holeshot_source === "official" || meta?.holeshot_source === "manual");
      return {
        riderId: e.rid,
        riderName: meta?.rider_name ?? e.rid.replace(/-/g, " "),
        bikeNumber: meta?.bike_number || String(e.position),
        oem: meta?.oem ?? "Other",
        team: meta?.team ?? "",
        position: e.position !== 99 ? e.position : idx + 1,
        posChange: e.posChange,
        lapTimeMs: e.lapTimeMs,
        elapsedMs: e.elapsedMs,
        gapToLeaderMs: Math.max(0, e.elapsedMs - leaderElapsedMs),
        intervalMs: idx === 0 ? 0 : Math.max(0, e.elapsedMs - prevElapsed),
        isFastestLapOfRace: Boolean(
          fastestLapOverall &&
            fastestLapOverall.riderId === e.rid &&
            fastestLapOverall.lapNumber === ln,
        ),
        isHoleshot: ln === 1 && officialHs,
      };
    });

    // Build compact Race Story callouts for this lap
    const stories: ReplayStoryItem[] = [];
    if (ln === 1) {
      const hsRow = rows.find((r) => r.isHoleshot);
      if (hsRow) {
        stories.push({
          kind: "holeshot",
          label: "Holeshot",
          riderId: hsRow.riderId,
          detail: `${hsRow.riderName} (#${hsRow.bikeNumber})`,
        });
      }
    }
    if (isLeadChange) {
      stories.push({
        kind: "lead_change",
        label: "Lead Change",
        riderId: leader.rid,
        detail: `${rows[0].riderName} takes P1`,
      });
    }
    if (lapFastestEntry && ln > 1) {
      const fMeta = resById.get(lapFastestEntry.rid);
      stories.push({
        kind: "fastest_lap",
        label: "Fastest Lap",
        riderId: lapFastestEntry.rid,
        detail: `${fMeta?.rider_name ?? lapFastestEntry.rid} · ${(lapFastestEntry.ms / 1000).toFixed(3)}s`,
      });
    }
    if (ln > 1) {
      const mover = [...rows].sort((a, b) => b.posChange - a.posChange)[0];
      if (mover && mover.posChange >= 3) {
        stories.push({
          kind: "big_mover",
          label: `+${mover.posChange} Surge`,
          riderId: mover.riderId,
          detail: `${mover.riderName} to P${mover.position}`,
        });
      }
    }

    // Track riders who did not complete this lap (dropped out earlier)
    const retiredRiders: ReplayFrame["retiredRiders"] = [];
    for (const [rid, lastLap] of lastLapByRider.entries()) {
      if (lastLap < ln && lastLap < totalLaps) {
        const meta = resById.get(rid);
        if (meta) {
          retiredRiders.push({
            riderId: rid,
            riderName: meta.rider_name,
            bikeNumber: meta.bike_number || "—",
            oem: meta.oem,
            lastLap,
          });
        }
      }
    }
    retiredRiders.sort((a, b) => b.lastLap - a.lastLap);

    frames.push({
      lapNumber: ln,
      leaderRiderId: leader.rid,
      leaderElapsedMs,
      isLeadChange,
      rows,
      retiredRiders,
      stories,
    });
  }

  return {
    totalLaps,
    maxElapsedMs,
    leadChangeLaps,
    fastestLapOverall,
    frames,
  };
}
