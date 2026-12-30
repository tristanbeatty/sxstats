/** Pure TypeScript mirror of `standings_engine.py` & `championship.py` for What-If Lab. */

import type { EventRow, ResultRow, SessionRow, StandingsRow } from "../data/types";

export function pointsForPosition(
  position: number | null | undefined,
  pointsTable: number[],
  multiplier = 1,
  status = "FIN",
): number {
  if (position === null || position === undefined || position <= 0) return 0;
  const st = status.toUpperCase();
  if (st === "DQ" || st === "DSQ" || st === "DNS") return 0;
  const idx = Math.floor(position) - 1;
  if (idx < 0 || idx >= pointsTable.length) return 0;
  return Math.round(pointsTable[idx] * multiplier);
}

export interface ClinchRow extends StandingsRow {
  max_possible_points: number;
  pts_behind_leader: number;
  eliminated: boolean;
  title_clinched: boolean;
  status_label: "CLINCHED" | "ELIMINATED" | "LEADER" | "ALIVE";
}

export function computeClinching(
  snapshot: StandingsRow[],
  remainingRounds: number,
  maxPointsPerRound = 25,
): { leaderMagicNumber: number; rows: ClinchRow[] } {
  if (!snapshot.length) return { leaderMagicNumber: 0, rows: [] };
  const sorted = [...snapshot].sort((a, b) => a.rank - b.rank);
  const maxRem = remainingRounds * maxPointsPerRound;
  const leaderPts = Math.max(...sorted.map((r) => r.cumulative_points));
  const secondPts = sorted.length >= 2 ? sorted[1].cumulative_points : 0;
  const magic = remainingRounds > 0 ? Math.max(0, secondPts + maxRem + 1 - leaderPts) : 0;

  const rows: ClinchRow[] = sorted.map((r) => {
    const maxPossible = r.cumulative_points + maxRem;
    const eliminated = maxPossible < leaderPts;
    const clinched =
      r.rank === 1 && (sorted.length >= 2 ? leaderPts > secondPts + maxRem : true);
    const label = clinched
      ? "CLINCHED"
      : eliminated
        ? "ELIMINATED"
        : r.rank === 1
          ? "LEADER"
          : "ALIVE";
    return {
      ...r,
      max_possible_points: maxPossible,
      pts_behind_leader: leaderPts - r.cumulative_points,
      eliminated,
      title_clinched: clinched,
      status_label: label,
    };
  });
  return { leaderMagicNumber: magic, rows };
}

export interface RecalcRow {
  season: number;
  round_number: number;
  event_id: string;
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
}

export function recomputeStandings(
  events: EventRow[],
  sessions: SessionRow[],
  results: ResultRow[],
  pointsTable: number[],
  dropWorstRounds = 0,
  applyMultiplier = true,
): RecalcRow[] {
  const paySids = new Set(
    sessions.filter((s) => s.is_points_paying).map((s) => s.session_id),
  );
  const sessType = new Map(sessions.map((s) => [s.session_id, s.session_type]));
  const evMap = new Map(events.map((e) => [e.event_id, e]));

  const byRoundRider = new Map<
    string,
    {
      season: number;
      round_number: number;
      event_id: string;
      rider_id: string;
      rider_name: string;
      oem: string;
      team: string;
      pts: number;
      win: number;
      pod: number;
    }
  >();

  for (const r of results) {
    if (!paySids.has(r.session_id)) continue;
    const ev = evMap.get(r.event_id);
    if (!ev) continue;
    const mult = applyMultiplier ? ev.points_multiplier || 1 : 1;
    const pts = pointsForPosition(r.position, pointsTable, mult, r.status);
    const st = sessType.get(r.session_id) ?? "";
    const isMain = st === "main_event" || st === "tc_overall";
    const key = `${ev.round_number}::${r.rider_id}`;
    const prev = byRoundRider.get(key);
    if (prev) {
      prev.pts += pts;
      if (isMain && r.position === 1) prev.win += 1;
      if (isMain && r.position >= 1 && r.position <= 3) prev.pod += 1;
    } else {
      byRoundRider.set(key, {
        season: ev.season,
        round_number: ev.round_number,
        event_id: ev.event_id,
        rider_id: r.rider_id,
        rider_name: r.rider_name,
        oem: r.oem,
        team: r.team,
        pts,
        win: isMain && r.position === 1 ? 1 : 0,
        pod: isMain && r.position >= 1 && r.position <= 3 ? 1 : 0,
      });
    }
  }

  const rounds = Array.from(
    new Set(Array.from(byRoundRider.values()).map((x) => x.round_number)),
  ).sort((a, b) => a - b);
  const riderMeta = new Map<string, { name: string; oem: string; team: string; season: number }>();
  const evIdByRnd = new Map<number, string>();
  for (const v of byRoundRider.values()) {
    riderMeta.set(v.rider_id, { name: v.rider_name, oem: v.oem, team: v.team, season: v.season });
    evIdByRnd.set(v.round_number, v.event_id);
  }

  const history = new Map<string, number[]>();
  const totals = new Map<string, { wins: number; pods: number }>();
  const out: RecalcRow[] = [];

  for (const rnd of rounds) {
    const snap: RecalcRow[] = [];
    for (const [rid, meta] of riderMeta.entries()) {
      const hit = byRoundRider.get(`${rnd}::${rid}`);
      const rpts = hit ? hit.pts : 0;
      const hist = history.get(rid) ?? [];
      hist.push(rpts);
      history.set(rid, hist);

      const tot = totals.get(rid) ?? { wins: 0, pods: 0 };
      if (hit) {
        tot.wins += hit.win;
        tot.pods += hit.pod;
      }
      totals.set(rid, tot);

      const sortedHist = [...hist].sort((a, b) => a - b);
      const effectiveHist =
        dropWorstRounds > 0 && sortedHist.length > dropWorstRounds
          ? sortedHist.slice(dropWorstRounds)
          : sortedHist;
      const cum = effectiveHist.reduce((s, n) => s + n, 0);

      snap.push({
        season: meta.season,
        round_number: rnd,
        event_id: evIdByRnd.get(rnd) ?? "",
        rider_id: rid,
        rider_name: hit?.rider_name ?? meta.name,
        oem: hit?.oem ?? meta.oem,
        team: hit?.team ?? meta.team,
        round_points: rpts,
        cumulative_points: cum,
        rank: 0,
        gap_to_leader: 0,
        wins: tot.wins,
        podiums: tot.pods,
      });
    }
    snap.sort(
      (a, b) =>
        b.cumulative_points - a.cumulative_points ||
        b.wins - a.wins ||
        b.podiums - a.podiums ||
        a.rider_name.localeCompare(b.rider_name),
    );
    const leaderPts = snap[0]?.cumulative_points ?? 0;
    snap.forEach((row, i) => {
      row.rank = i + 1;
      row.gap_to_leader = row.cumulative_points - leaderPts;
      out.push(row);
    });
  }
  return out;
}

export interface SimulatedRow extends StandingsRow {
  projected_added_pts: number;
  projected_total_pts: number;
  projected_rank: number;
  rank_change: number;
  projected_gap: number;
}

export function simulateRemaining(
  snapshot: StandingsRow[],
  finishesByRider: Record<string, number[]>,
  pointsTable: number[],
): SimulatedRow[] {
  const rows = snapshot.map((r) => {
    const fin = finishesByRider[r.rider_id] ?? [];
    const added = fin.reduce((sum, p) => sum + pointsForPosition(p, pointsTable, 1, "FIN"), 0);
    return {
      ...r,
      projected_added_pts: added,
      projected_total_pts: r.cumulative_points + added,
      projected_rank: 0,
      rank_change: 0,
      projected_gap: 0,
    };
  });
  rows.sort(
    (a, b) =>
      b.projected_total_pts - a.projected_total_pts ||
      b.wins - a.wins ||
      b.podiums - a.podiums ||
      a.rider_name.localeCompare(b.rider_name),
  );
  const leader = rows[0]?.projected_total_pts ?? 0;
  rows.forEach((r, idx) => {
    r.projected_rank = idx + 1;
    r.rank_change = r.rank - r.projected_rank;
    r.projected_gap = r.projected_total_pts - leader;
  });
  return rows;
}
