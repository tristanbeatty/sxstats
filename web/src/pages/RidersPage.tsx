import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EmptyState,
  ExportBar,
  PageHeader,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { OemBadge } from "../components/identity/OemBadge";
import { RiderAvatar } from "../components/identity/RiderAvatar";
import {
  buildMonotoneSplinePath,
  cityShortLabel,
  classifyFinishTier,
  oemColorVar,
  tierColorVar,
} from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonRosterCard } from "../components/preseason/PreSeasonRosterCard";
import { PRESEASON_ROSTER_2027, PRESEASON_SEASON } from "../data/preseason2027";
import {
  getCachedSeasonAnalytics,
  getCachedSeasonResults,
  getCachedStandings,
  loadSeasonAnalytics,
  loadStandings,
} from "../data/loader";
import type {
  CareerSummaryRow,
  ResultRow,
  SeasonAnalyticsBundle,
  StandingsRow,
} from "../data/types";
import { formatMs } from "../domain/timing";
import { useAppStore } from "../store/useAppStore";

interface TapeStat {
  label: string;
  leftVal: string | number;
  rightVal: string | number;
  leftScore: number;
  rightScore: number;
  invert?: boolean; // true when lower is better (e.g. avg finish)
}

export function RidersPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [analytics, setAnalytics] = useState<SeasonAnalyticsBundle | null>(() =>
    getCachedSeasonAnalytics(season),
  );
  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [standings, setStandings] = useState<StandingsRow[]>(
    () => getCachedStandings(season) ?? [],
  );
  const [loading, setLoading] = useState(
    () => !(getCachedSeasonAnalytics(season) && getCachedSeasonResults(season)),
  );
  const [tab, setTab] = useState<"h2h" | "profile" | "leaderboard">("h2h");
  const [riderA, setRiderA] = useState(
    () => getCachedSeasonAnalytics(season)?.career_summary[0]?.rider_id ?? "",
  );
  const [riderB, setRiderB] = useState(
    () => getCachedSeasonAnalytics(season)?.career_summary[1]?.rider_id ?? "",
  );
  const [profileRider, setProfileRider] = useState(
    () => getCachedSeasonAnalytics(season)?.career_summary[0]?.rider_id ?? "",
  );

  useEffect(() => {
    if (season === PRESEASON_SEASON) {
      setLoading(false);
      return;
    }
    let active = true;
    const cachedAn = getCachedSeasonAnalytics(season);
    const cachedSt = getCachedStandings(season);
    if (cachedSt) setStandings(cachedSt);
    if (cachedAn && getCachedSeasonResults(season)) {
      setAnalytics(cachedAn);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([
      loadSeasonAnalytics(season),
      loadEffectiveSeasonResults(season),
      loadStandings(season),
    ])
      .then(([an, rb, st]) => {
        if (!active) return;
        setAnalytics(an);
        setResults(rb.results);
        setStandings(st);
        const top = an.career_summary;
        if (top.length >= 2) {
          setRiderA(top[0].rider_id);
          setRiderB(top[1].rider_id);
          setProfileRider(top[0].rider_id);
        } else if (top.length === 1) {
          setRiderA(top[0].rider_id);
          setProfileRider(top[0].rider_id);
        }
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  const career = useMemo(() => analytics?.career_summary ?? [], [analytics]);
  const careerById = useMemo(() => new Map(career.map((c) => [c.rider_id, c])), [career]);
  const riderMetaById = useMemo(
    () => new Map((overview?.riders ?? []).map((r) => [r.rider_id, r])),
    [overview?.riders],
  );
  const eventsById = useMemo(
    () => new Map(effectiveEvents.map((e) => [e.event_id, e])),
    [effectiveEvents],
  );

  // Latest rank per rider across active division (and overall leader lookup for red plates)
  const latestStandByRider = useMemo(() => {
    const map = new Map<string, StandingsRow>();
    const sorted = [...standings].sort((a, b) => a.round_number - b.round_number);
    for (const s of sorted) {
      if (s.championship_division === division || !map.has(s.rider_id)) {
        map.set(s.rider_id, s);
      }
    }
    return map;
  }, [standings, division]);

  const leaderIds = useMemo(() => {
    const set = new Set<string>();
    const divs = new Set(standings.map((s) => s.championship_division));
    for (const d of divs) {
      const sub = standings.filter((s) => s.championship_division === d);
      if (!sub.length) continue;
      const mx = Math.max(...sub.map((s) => s.round_number));
      const p1 = sub.find((s) => s.round_number === mx && s.rank === 1);
      if (p1) set.add(p1.rider_id);
    }
    return set;
  }, [standings]);

  const bikeByRider = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...results].sort((a, b) => b.event_id.localeCompare(a.event_id));
    for (const r of sorted) {
      if (r.bike_number && !map.has(r.rider_id)) map.set(r.rider_id, r.bike_number);
    }
    return map;
  }, [results]);

  const getNum = useCallback(
    (rid: string) => bikeByRider.get(rid) || riderMetaById.get(rid)?.current_number || "—",
    [bikeByRider, riderMetaById],
  );

  const paySids = useMemo(
    () =>
      new Set(
        (overview?.sessions ?? [])
          .filter((s) => s.season === season && s.is_points_paying)
          .map((s) => s.session_id),
      ),
    [overview, season],
  );

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );
  const handleInspectRound = useCallback(
    (eventId: string) => openDrawer({ kind: "round", eventId }),
    [openDrawer],
  );

  const h2h = useMemo(() => {
    if (!riderA || !riderB) return [];
    const bySessA = new Map<string, ResultRow>();
    const bySessB = new Map<string, ResultRow>();
    for (const r of results) {
      if (!paySids.has(r.session_id)) continue;
      if (r.rider_id === riderA) bySessA.set(r.session_id, r);
      if (r.rider_id === riderB) bySessB.set(r.session_id, r);
    }
    const shared: {
      event_id: string;
      pos_a: number;
      pos_b: number;
      best_a: number | null;
      best_b: number | null;
      pts_a: number;
      pts_b: number;
    }[] = [];
    for (const [sid, ra] of bySessA.entries()) {
      const rb = bySessB.get(sid);
      if (rb) {
        shared.push({
          event_id: ra.event_id,
          pos_a: ra.position,
          pos_b: rb.position,
          best_a: ra.best_lap_ms,
          best_b: rb.best_lap_ms,
          pts_a: ra.points_earned,
          pts_b: rb.points_earned,
        });
      }
    }
    return shared.sort((a, b) => a.event_id.localeCompare(b.event_id));
  }, [results, paySids, riderA, riderB]);

  const rowA = careerById.get(riderA) ?? null;
  const rowB = careerById.get(riderB) ?? null;
  const nameById = useMemo(() => new Map(career.map((c) => [c.rider_id, c.rider_name])), [career]);
  const aWins = h2h.filter((x) => x.pos_a < x.pos_b).length;
  const bWins = h2h.filter((x) => x.pos_b < x.pos_a).length;
  const aBestEdge = h2h.filter(
    (x) => x.best_a !== null && x.best_b !== null && x.best_a < x.best_b,
  ).length;
  const bBestEdge = h2h.filter(
    (x) => x.best_a !== null && x.best_b !== null && x.best_b < x.best_a,
  ).length;

  const tapeStats: TapeStat[] = useMemo(() => {
    if (!rowA || !rowB) return [];
    return [
      { label: "H2H Finishes Ahead", leftVal: aWins, rightVal: bWins, leftScore: aWins, rightScore: bWins },
      { label: "Best-Lap Edge", leftVal: aBestEdge, rightVal: bBestEdge, leftScore: aBestEdge, rightScore: bBestEdge },
      { label: "Season Points", leftVal: rowA.total_points, rightVal: rowB.total_points, leftScore: rowA.total_points, rightScore: rowB.total_points },
      { label: "Avg Finish", leftVal: `P${rowA.avg_finish}`, rightVal: `P${rowB.avg_finish}`, leftScore: rowA.avg_finish, rightScore: rowB.avg_finish, invert: true },
      { label: "Wins", leftVal: rowA.wins, rightVal: rowB.wins, leftScore: rowA.wins, rightScore: rowB.wins },
      { label: "Podiums", leftVal: rowA.podiums, rightVal: rowB.podiums, leftScore: rowA.podiums, rightScore: rowB.podiums },
      { label: "Holeshots", leftVal: rowA.holeshots, rightVal: rowB.holeshots, leftScore: rowA.holeshots, rightScore: rowB.holeshots },
    ];
  }, [rowA, rowB, aWins, bWins, aBestEdge, bBestEdge]);

  const h2hOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 42, right: 18, top: 40, bottom: 38 },
      xAxis: {
        type: "category",
        data: h2h.map((x) => x.event_id.replace(`${season}-SX-`, "")),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        inverse: true,
        min: 1,
        minInterval: 1,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11, formatter: (v: number) => `P${v}` },
      },
      series: [
        {
          name: nameById.get(riderA) ?? riderA,
          type: "line",
          smooth: 0.2,
          symbolSize: 6.5,
          lineStyle: { width: 2.5, color: ct.resolveOem(rowA?.oem) },
          itemStyle: { color: ct.resolveOem(rowA?.oem) },
          data: h2h.map((x) => x.pos_a),
        },
        {
          name: nameById.get(riderB) ?? riderB,
          type: "line",
          smooth: 0.2,
          symbolSize: 6.5,
          lineStyle: { width: 2.2, type: "dashed", color: ct.resolveOem(rowB?.oem) },
          itemStyle: { color: ct.resolveOem(rowB?.oem) },
          data: h2h.map((x) => x.pos_b),
        },
      ],
    }),
    [h2h, season, nameById, riderA, riderB, rowA?.oem, rowB?.oem, ct],
  );

  const profileRow = careerById.get(profileRider) ?? null;
  const profileMeta = riderMetaById.get(profileRider) ?? null;
  const profileStand = latestStandByRider.get(profileRider) ?? null;
  const profileRaces = useMemo(
    () =>
      results
        .filter((r) => r.rider_id === profileRider && paySids.has(r.session_id))
        .sort((a, b) => {
          const ea = eventsById.get(a.event_id)?.round_number ?? 0;
          const eb = eventsById.get(b.event_id)?.round_number ?? 0;
          return ea - eb;
        }),
    [results, profileRider, paySids, eventsById],
  );

  const profileBestLap = useMemo(() => {
    const vals = profileRaces
      .map((r) => r.best_lap_ms)
      .filter((v): v is number => v !== null && v > 0);
    return vals.length ? Math.min(...vals) : null;
  }, [profileRaces]);

  const profileSpark = useMemo(() => {
    if (profileRaces.length < 2) return null;
    const w = 780;
    const h = 110;
    const padX = 16;
    const padY = 14;
    const maxPos = Math.max(10, ...profileRaces.map((r) => Math.min(22, r.position)));
    const coords = profileRaces.map((r, idx) => ({
      x: padX + (idx / Math.max(1, profileRaces.length - 1)) * (w - padX * 2),
      y: padY + ((Math.min(22, r.position) - 1) / Math.max(1, maxPos - 1)) * (h - padY * 2),
    }));
    return { w, h, coords, path: buildMonotoneSplinePath(coords) };
  }, [profileRaces]);

  const boardCols = useMemo<ColumnDef<CareerSummaryRow, unknown>[]>(
    () => [
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => {
          const r = c.row.original;
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(r.rider_id)}
              className="flex cursor-pointer items-center gap-2.5 text-left hover:underline"
            >
              <RiderAvatar
                riderId={r.rider_id}
                riderName={r.rider_name}
                number={getNum(r.rider_id)}
                oem={r.oem}
                division={latestStandByRider.get(r.rider_id)?.championship_division ?? division}
                isLeader={leaderIds.has(r.rider_id)}
                size="xs"
              />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      {
        header: "OEM",
        accessorKey: "oem",
        cell: (c) => <OemBadge oem={String(c.getValue())} />,
      },
      { header: "Starts", accessorKey: "starts", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "W", accessorKey: "wins", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Pod", accessorKey: "podiums", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "T5", accessorKey: "top5s", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "HS", accessorKey: "holeshots", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "DNF", accessorKey: "dnfs", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Avg", accessorKey: "avg_finish", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      { header: "Win %", accessorKey: "win_rate_pct", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}%</span> },
      { header: "Pts", accessorKey: "total_points", cell: (c) => <span className="font-display tabular-nums text-[15px] font-semibold">{String(c.getValue())}</span> },
    ],
    [getNum, latestStandByRider, division, leaderIds, handleInspectRider],
  );

  const h2hCols = useMemo<ColumnDef<(typeof h2h)[number], unknown>[]>(
    () => [
      {
        header: "Event",
        accessorKey: "event_id",
        cell: (c) => (
          <button
            type="button"
            onClick={() => handleInspectRound(String(c.getValue()))}
            className="font-mono-tab cursor-pointer underline-offset-2 hover:underline"
            style={{ color: "var(--sx-ink-3)" }}
          >
            {String(c.getValue())}
          </button>
        ),
      },
      { header: nameById.get(riderA) ?? "A", accessorKey: "pos_a", cell: (c) => <span className="font-mono-tab font-semibold">P{String(c.getValue())}</span> },
      { header: nameById.get(riderB) ?? "B", accessorKey: "pos_b", cell: (c) => <span className="font-mono-tab font-semibold">P{String(c.getValue())}</span> },
      { header: "Best A", accessorKey: "best_a", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Best B", accessorKey: "best_b", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Pts A", accessorKey: "pts_a", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Pts B", accessorKey: "pts_b", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
    ],
    [nameById, riderA, riderB, handleInspectRound],
  );

  if (season === PRESEASON_SEASON) {
    const moves = PRESEASON_ROSTER_2027.filter((r) => r.move_type !== "stay").length;
    const confirmed = PRESEASON_ROSTER_2027.filter((r) => r.status === "confirmed").length;
    const tbd = PRESEASON_ROSTER_2027.length - confirmed;
    return (
      <div className="space-y-5">
        <PageHeader subtitle="2027 pre-season rosters, bike numbers, and off-season moves (no race results recorded yet)" />
        <div className="sx-card grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-4">
          <div>
            <div className="sx-kicker">Tracked Riders</div>
            <div className="font-display tabular-nums mt-1 text-[28px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_ROSTER_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Moves &amp; Step-Ups</div>
            <div className="font-display tabular-nums mt-1 text-[28px] font-bold leading-none" style={{ color: "var(--sx-accent)" }}>
              {moves}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Confirmed</div>
            <div className="font-display tabular-nums mt-1 text-[28px] font-bold leading-none" style={{ color: "var(--sx-green)" }}>
              {confirmed}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Region / # TBD</div>
            <div className="font-display tabular-nums mt-1 text-[28px] font-bold leading-none" style={{ color: "var(--sx-amber)" }}>
              {tbd}
            </div>
          </div>
        </div>
        <PreSeasonRosterCard initialDivision="ALL" title="2027 Riders & Moves" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader subtitle={`${season} Tale of the Tape head-to-head matchups, full rider profiles, and season leaderboard`} />
      <SegmentedTabs
        tabs={[
          { id: "h2h", label: "Head-to-Head" },
          { id: "profile", label: "Rider Profile" },
          { id: "leaderboard", label: "Leaderboard" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {loading ? (
        <SkeletonCard height={380} />
      ) : !career.length ? (
        <EmptyState title="No rider stats" body="Select another season." />
      ) : tab === "h2h" ? (
        <div className="space-y-5">
          <div className="sx-card grid gap-4 p-5 sm:grid-cols-2">
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Rider A</span>
              <select value={riderA} onChange={(e) => setRiderA(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {career.map((c) => (
                  <option key={c.rider_id} value={c.rider_id}>
                    {c.rider_name} ({c.oem})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Rider B</span>
              <select value={riderB} onChange={(e) => setRiderB(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {career.map((c) => (
                  <option key={c.rider_id} value={c.rider_id}>
                    {c.rider_name} ({c.oem})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!rowA || !rowB || !h2h.length ? (
            <EmptyState title="No shared Main Events" body="Pick two riders racing in the same division." />
          ) : (
            <>
              {/* Tale of the Tape Card */}
              <section className="sx-card relative overflow-hidden p-5 sm:p-6">
                <div className="pointer-events-none absolute inset-x-0 top-0 grid h-[3px] grid-cols-2">
                  <span style={{ background: oemColorVar(rowA.oem) }} />
                  <span style={{ background: oemColorVar(rowB.oem) }} />
                </div>

                <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
                  {/* Rider A Wing */}
                  <button
                    type="button"
                    onClick={() => handleInspectRider(rowA.rider_id)}
                    className="flex cursor-pointer items-center gap-3.5 text-left"
                  >
                    <RiderAvatar
                      riderId={rowA.rider_id}
                      riderName={rowA.rider_name}
                      number={getNum(rowA.rider_id)}
                      oem={rowA.oem}
                      division={latestStandByRider.get(rowA.rider_id)?.championship_division ?? division}
                      isLeader={leaderIds.has(rowA.rider_id)}
                      size="lg"
                      eager
                    />
                    <div className="min-w-0">
                      <div className="sx-kicker">Corner A</div>
                      <div
                        className="font-display truncate text-[24px] font-bold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rowA.rider_name}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <OemBadge oem={rowA.oem} showName />
                      </div>
                    </div>
                  </button>

                  {/* Center Scoreboard */}
                  <div className="text-center">
                    <div className="sx-kicker">Tale of the Tape · {h2h.length} Shared Mains</div>
                    <div
                      className="font-display tabular-nums mt-1 text-[44px] font-bold leading-none tracking-[-0.02em]"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {aWins}
                      <span className="mx-2 text-[28px]" style={{ color: "var(--sx-ink-3)" }}>
                        –
                      </span>
                      {bWins}
                    </div>
                  </div>

                  {/* Rider B Wing */}
                  <button
                    type="button"
                    onClick={() => handleInspectRider(rowB.rider_id)}
                    className="flex cursor-pointer items-center justify-end gap-3.5 text-right"
                  >
                    <div className="min-w-0">
                      <div className="sx-kicker">Corner B</div>
                      <div
                        className="font-display truncate text-[24px] font-bold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rowB.rider_name}
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-2">
                        <OemBadge oem={rowB.oem} showName />
                      </div>
                    </div>
                    <RiderAvatar
                      riderId={rowB.rider_id}
                      riderName={rowB.rider_name}
                      number={getNum(rowB.rider_id)}
                      oem={rowB.oem}
                      division={latestStandByRider.get(rowB.rider_id)?.championship_division ?? division}
                      isLeader={leaderIds.has(rowB.rider_id)}
                      size="lg"
                      eager
                    />
                  </button>
                </div>

                {/* Tug-of-War Stat Bars */}
                <div className="mt-6 space-y-3.5">
                  {tapeStats.map((st) => {
                    const effA = st.invert ? (st.rightScore > 0 ? 1 / Math.max(0.5, st.leftScore) : 1) : st.leftScore;
                    const effB = st.invert ? (st.leftScore > 0 ? 1 / Math.max(0.5, st.rightScore) : 1) : st.rightScore;
                    const total = effA + effB;
                    const leftPct = total > 0 ? Math.round((effA / total) * 100) : 50;
                    const rightPct = 100 - leftPct;
                    const aAhead = st.invert ? st.leftScore < st.rightScore : st.leftScore > st.rightScore;
                    const bAhead = st.invert ? st.rightScore < st.leftScore : st.rightScore > st.leftScore;

                    return (
                      <div key={st.label}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
                          <span
                            className="font-mono-tab font-semibold"
                            style={{ color: aAhead ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                          >
                            {st.leftVal}
                          </span>
                          <span className="sx-kicker">{st.label}</span>
                          <span
                            className="font-mono-tab font-semibold"
                            style={{ color: bAhead ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                          >
                            {st.rightVal}
                          </span>
                        </div>
                        <div
                          className="flex h-[6px] w-full gap-1 overflow-hidden rounded-full"
                          style={{ background: "var(--sx-well)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${leftPct}%`,
                              background: oemColorVar(rowA.oem),
                              opacity: bAhead ? 0.36 : 0.95,
                            }}
                          />
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${rightPct}%`,
                              background: oemColorVar(rowB.oem),
                              opacity: aAhead ? 0.36 : 0.95,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <ChartCard title="Shared Main Event Finishes" option={h2hOption} height={320} filename={`h2h_${season}`} />
              <DataTable data={h2h} columns={h2hCols} maxHeight={380} />
            </>
          )}
        </div>
      ) : tab === "profile" ? (
        <div className="space-y-5">
          <div className="sx-card p-5">
            <label className="block max-w-sm">
              <span className="sx-kicker mb-1.5 block">Select Rider</span>
              <select value={profileRider} onChange={(e) => setProfileRider(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {career.map((c) => (
                  <option key={c.rider_id} value={c.rider_id}>
                    {c.rider_name} ({c.oem})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {profileRow ? (
            <>
              {/* Full-width Rider Profile Hero matching RiderDrawer */}
              <section className="sx-card relative overflow-hidden p-6">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{
                    background: leaderIds.has(profileRow.rider_id)
                      ? "var(--sx-red-plate-bg)"
                      : oemColorVar(profileRow.oem),
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <RiderAvatar
                      riderId={profileRow.rider_id}
                      riderName={profileRow.rider_name}
                      number={getNum(profileRow.rider_id)}
                      oem={profileRow.oem}
                      division={profileStand?.championship_division ?? division}
                      isLeader={leaderIds.has(profileRow.rider_id)}
                      size="lg"
                      eager
                    />
                    <div>
                      <div className="sx-kicker">
                        {leaderIds.has(profileRow.rider_id)
                          ? `${season} Points Leader`
                          : `${season} Rider Profile`}
                      </div>
                      <h2
                        className="font-display mt-0.5 text-[32px] font-bold leading-none"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {profileRow.rider_name}
                      </h2>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                        <OemBadge oem={profileRow.oem} showName />
                        {profileRow.team ? <span>{profileRow.team}</span> : null}
                        {profileMeta?.hometown ? <span>· {profileMeta.hometown}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="sx-kicker">Season Total</div>
                    <div
                      className="font-display tabular-nums text-[44px] font-bold leading-none"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {profileRow.total_points}
                    </div>
                    <div className="text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                      {profileStand ? `P${profileStand.rank} in ${profileStand.championship_division}` : `${profileRow.starts} starts`}
                    </div>
                  </div>
                </div>

                {/* Soft tinted 6-stat grid */}
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: "Starts", value: profileRow.starts, sub: profileRow.oem },
                    { label: "Wins", value: profileRow.wins, sub: `${profileRow.win_rate_pct}%` },
                    { label: "Podiums", value: profileRow.podiums, sub: `${profileRow.podium_rate_pct}%` },
                    { label: "Top 5", value: profileRow.top5s, sub: `${profileRow.top10s} Top 10` },
                    { label: "Avg Finish", value: `P${profileRow.avg_finish}`, sub: `${profileRow.dnfs} DNFs` },
                    { label: "Best Lap", value: profileBestLap ? formatMs(profileBestLap) : "—", sub: `${profileRow.holeshots} HS` },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-[16px] px-3.5 py-3"
                      style={{ background: "var(--sx-well)" }}
                    >
                      <div className="sx-kicker">{stat.label}</div>
                      <div
                        className="font-display tabular-nums mt-1 text-[22px] font-semibold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {stat.value}
                      </div>
                      <div className="mt-0.5 truncate text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                        {stat.sub}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Finish Trajectory Sparkline */}
                {profileSpark ? (
                  <div className="mt-5 rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
                    <div className="mb-2 flex items-baseline justify-between">
                      <span className="sx-kicker">Finish Trajectory (P1 at Top)</span>
                      <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                        {season} Mains
                      </span>
                    </div>
                    <svg
                      viewBox={`0 0 ${profileSpark.w} ${profileSpark.h}`}
                      className="h-[110px] w-full overflow-visible"
                      role="img"
                      aria-label="Rider finish trajectory"
                    >
                      <path
                        d={profileSpark.path}
                        fill="none"
                        style={{ stroke: oemColorVar(profileRow.oem) }}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      {profileSpark.coords.map((pt, i) => {
                        const res = profileRaces[i];
                        const tier = classifyFinishTier(res.position, res.status);
                        return (
                          <circle
                            key={`${res.event_id}-${i}`}
                            cx={pt.x}
                            cy={pt.y}
                            r="4"
                            style={{ fill: tierColorVar(tier), stroke: "var(--sx-well)" }}
                            strokeWidth="1.8"
                          >
                            <title>{`${res.event_id}: P${res.position} (+${res.points_earned} pts)`}</title>
                          </circle>
                        );
                      })}
                    </svg>
                  </div>
                ) : null}
              </section>

              {/* Clickable Round-by-Round Log matching RiderDrawer */}
              <section className="sx-card p-5">
                <div className="mb-3 flex items-baseline justify-between">
                  <span className="sx-kicker">Season Log</span>
                  <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                    Click any round to open Round Drawer
                  </span>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {profileRaces.map((res) => {
                    const ev = eventsById.get(res.event_id);
                    const tier = classifyFinishTier(res.position, res.status);
                    const officialHs =
                      res.holeshot && (res.holeshot_source === "official" || res.holeshot_source === "manual");
                    return (
                      <button
                        key={`${res.session_id}-${res.event_id}`}
                        type="button"
                        onClick={() => handleInspectRound(res.event_id)}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                        style={{ background: "var(--sx-well)" }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: tierColorVar(tier) }}
                          />
                          <span className="font-mono-tab w-8 shrink-0 text-[11.5px] font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                            R{ev ? String(ev.round_number).padStart(2, "0") : "—"}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                                {ev?.city_state || res.event_id}
                              </span>
                              {officialHs ? (
                                <span
                                  className="shrink-0 rounded-full px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-[0.06em]"
                                  style={{
                                    background: "var(--sx-pill-active-bg)",
                                    color: "var(--sx-pill-active-ink)",
                                  }}
                                >
                                  HS
                                </span>
                              ) : null}
                            </div>
                            <div className="font-mono-tab text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                              {ev ? cityShortLabel(ev.city_state || ev.event_name) : ""} · {res.best_lap_ms ? formatMs(res.best_lap_ms) : res.status}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-display tabular-nums text-[16px] font-semibold leading-tight" style={{ color: "var(--sx-ink)" }}>
                            P{res.position}
                          </div>
                          <div className="font-mono-tab text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                            +{res.points_earned}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : null}
        </div>
      ) : (
        <>
          <DataTable data={career} columns={boardCols} searchable searchPlaceholder="Filter rider, OEM..." maxHeight={560} />
          <ExportBar rows={career as unknown as Record<string, unknown>[]} filenameStem={`sx_riders_${season}`} />
        </>
      )}
    </div>
  );
}
