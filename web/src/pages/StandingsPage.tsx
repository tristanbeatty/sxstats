import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, SlidersHorizontal } from "lucide-react";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EmptyState,
  ExportBar,
  PageHeader,
  SectionHeading,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { RiderAvatar } from "../components/identity/RiderAvatar";
import { TickMeter } from "../components/identity/TickMeter";
import {
  buildRiderLedger,
  oemColorVar,
  splitRiderName,
  tierColorVar,
  type FinishTier,
  type FormDot,
  type RiderLedgerEntry,
} from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../data/assets";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { getCachedSeasonResults, getCachedStandings, loadStandings } from "../data/loader";
import type { ResultRow, StandingsRow } from "../data/types";
import { useAppStore } from "../store/useAppStore";

const TIER_LEGEND: { tier: FinishTier; label: string; samplePos?: number }[] = [
  { tier: "win", label: "W" },
  { tier: "podium", label: "P2–3" },
  { tier: "top5", label: "T5" },
  { tier: "top10", label: "P6+", samplePos: 6 },
  { tier: "dnf", label: "DNF" },
  { tier: "empty", label: "DNS" },
];

export function StandingsPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [rows, setRows] = useState<StandingsRow[]>(() => getCachedStandings(season) ?? []);
  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [loading, setLoading] = useState(
    () => !(getCachedStandings(season) && getCachedSeasonResults(season)),
  );
  const [roundPick, setRoundPick] = useState<number>(() => {
    const sub = (getCachedStandings(season) ?? []).filter(
      (r) => r.championship_division === division,
    );
    return sub.length ? Math.max(...sub.map((r) => r.round_number)) : 17;
  });
  const [topN, setTopN] = useState<number>(8);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [tab, setTab] = useState<"points" | "gap" | "matrix">("points");
  const [, bumpAssets] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bumpAssets((n) => n + 1));
  }, []);

  useEffect(() => {
    let active = true;
    const cachedSt = getCachedStandings(season);
    const cachedRb = getCachedSeasonResults(season);
    if (cachedSt && cachedRb) {
      setRows(cachedSt);
      setResults(cachedRb.results);
      const divRows = cachedSt.filter((r) => r.championship_division === division);
      setRoundPick(divRows.length ? Math.max(...divRows.map((r) => r.round_number)) : 1);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([loadStandings(season), loadEffectiveSeasonResults(season)])
      .then(([data, rb]) => {
        if (!active) return;
        setRows(data);
        setResults(rb.results);
        const divRows = data.filter((r) => r.championship_division === division);
        const maxR = divRows.length ? Math.max(...divRows.map((r) => r.round_number)) : 1;
        setRoundPick(maxR);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, division, loadEffectiveSeasonResults]);

  const seasonEvents = useMemo(
    () =>
      effectiveEvents
        .filter((e) => e.season === season)
        .sort((a, b) => a.round_number - b.round_number),
    [effectiveEvents, season],
  );
  const seasonSessions = useMemo(
    () => (overview?.sessions ?? []).filter((s) => s.season === season),
    [overview, season],
  );

  const divRows = useMemo(
    () => rows.filter((r) => r.championship_division === division),
    [rows, division],
  );
  const maxRound = useMemo(
    () => (divRows.length ? Math.max(...divRows.map((r) => r.round_number)) : 1),
    [divRows],
  );
  const clampedRnd = Math.min(Math.max(1, roundPick), maxRound);

  const snapshot = useMemo(
    () =>
      divRows
        .filter((r) => r.round_number === clampedRnd)
        .sort((a, b) => a.rank - b.rank),
    [divRows, clampedRnd],
  );

  const ledger = useMemo<RiderLedgerEntry[]>(
    () =>
      buildRiderLedger(
        snapshot,
        seasonEvents.filter((e) => e.round_number <= clampedRnd),
        seasonSessions,
        results,
        overview?.riders ?? [],
        division,
        seasonEvents.find((e) => e.round_number === clampedRnd)?.event_id ?? null,
      ),
    [snapshot, seasonEvents, clampedRnd, seasonSessions, results, overview?.riders, division],
  );

  const podium = ledger.slice(0, 3);
  const leaderPts = Math.max(1, podium[0]?.row.cumulative_points ?? 1);
  const topRiders = useMemo(() => snapshot.slice(0, topN), [snapshot, topN]);
  const topIds = useMemo(() => topRiders.map((r) => r.rider_id), [topRiders]);
  const rounds = useMemo(() => Array.from({ length: clampedRnd }, (_, i) => i + 1), [clampedRnd]);

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );
  const handleInspectRound = useCallback(
    (eventId: string) => openDrawer({ kind: "round", eventId }),
    [openDrawer],
  );

  const pointsOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 44, right: 18, top: 44, bottom: 28 },
      xAxis: {
        type: "category",
        data: rounds.map((r) => `R${r}`),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: topIds.map((rid, idx) => {
        const rr = divRows.filter((r) => r.rider_id === rid && r.round_number <= clampedRnd);
        const byR = new Map(rr.map((x) => [x.round_number, x.cumulative_points]));
        const color = idx === 0 ? ct.ink : ct.resolveOem(rr[0]?.oem);
        return {
          name: rr[0]?.rider_name ?? rid,
          type: "line",
          smooth: 0.25,
          symbolSize: 5,
          lineStyle: { width: idx === 0 ? 2.6 : 1.9, color },
          itemStyle: { color },
          data: rounds.map((rn) => byR.get(rn) ?? 0),
        };
      }),
    }),
    [rounds, topIds, divRows, clampedRnd, ct],
  );

  const gapOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 44, right: 18, top: 44, bottom: 28 },
      xAxis: {
        type: "category",
        data: rounds.map((r) => `R${r}`),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: topIds.map((rid, idx) => {
        const rr = divRows.filter((r) => r.rider_id === rid && r.round_number <= clampedRnd);
        const byR = new Map(rr.map((x) => [x.round_number, x.gap_to_leader]));
        const color = idx === 0 ? ct.ink : ct.resolveOem(rr[0]?.oem);
        return {
          name: rr[0]?.rider_name ?? rid,
          type: "line",
          smooth: 0.25,
          lineStyle: { width: idx === 0 ? 2.2 : 1.75, color },
          itemStyle: { color },
          areaStyle: { opacity: 0.06, color },
          data: rounds.map((rn) => byR.get(rn) ?? null),
        };
      }),
    }),
    [rounds, topIds, divRows, clampedRnd, ct],
  );

  const columns = useMemo<ColumnDef<RiderLedgerEntry, unknown>[]>(
    () => [
      {
        header: "Pos",
        id: "rank",
        accessorFn: (e) => e.row.rank,
        cell: (c) => (
          <span
            className="font-mono-tab font-semibold"
            style={{ color: c.row.original.row.rank === 1 ? "var(--sx-red)" : "var(--sx-ink)" }}
          >
            {String(c.getValue())}
          </span>
        ),
      },
      {
        header: "Rider",
        id: "rider_name",
        accessorFn: (e) => `${e.row.rider_name} ${e.row.oem} ${e.row.team}`,
        cell: (c) => {
          const entry = c.row.original;
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(entry.row.rider_id)}
              className="group flex cursor-pointer items-center gap-2.5 text-left"
            >
              <RiderAvatar
                riderId={entry.row.rider_id}
                riderName={entry.row.rider_name}
                number={entry.bikeNumber}
                oem={entry.row.oem}
                division={division}
                isLeader={entry.row.rank === 1}
                size="xs"
              />
              <span className="min-w-0">
                <span
                  className="block truncate font-semibold underline-offset-2 group-hover:underline"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {entry.row.rider_name}
                </span>
                {entry.row.team ? (
                  <span
                    className="block max-w-[180px] truncate text-[10.5px]"
                    style={{ color: "var(--sx-ink-3)" }}
                  >
                    {entry.row.team}
                  </span>
                ) : null}
              </span>
            </button>
          );
        },
      },
      {
        header: "OEM",
        id: "oem",
        accessorFn: (e) => e.row.oem,
        cell: (c) => <OemBadge oem={String(c.getValue())} />,
      },
      {
        header: "Form",
        id: "form",
        enableSorting: false,
        accessorFn: (e) => e.form.length,
        cell: (c) => {
          const dots: FormDot[] = c.row.original.form;
          return (
            <div className="flex items-center gap-[4px]">
              {dots.map((dot) => {
                const title =
                  dot.position !== null
                    ? `R${dot.roundNumber} ${dot.cityFull}: P${dot.position} (${dot.status}) · ${dot.points ?? 0} pts`
                    : `R${dot.roundNumber} ${dot.cityFull}: —`;
                return (
                  <button
                    key={dot.eventId}
                    type="button"
                    title={title}
                    aria-label={title}
                    onClick={() => handleInspectRound(dot.eventId)}
                    className={
                      dot.tier === "win"
                        ? "h-[8.5px] w-[8.5px] shrink-0 cursor-pointer rounded-full transition-transform hover:scale-145"
                        : "h-[7px] w-[7px] shrink-0 cursor-pointer rounded-full transition-transform hover:scale-150"
                    }
                    style={{
                      background: tierColorVar(dot.tier, dot.position),
                      boxShadow:
                        dot.tier === "win"
                          ? "0 0 8px var(--sx-tier-win-glow)"
                          : dot.tier === "empty"
                            ? "inset 0 0 0 1.2px var(--sx-tier-empty-ring)"
                            : undefined,
                      outline: dot.isSelected ? "1.5px solid var(--sx-tier-ring)" : "none",
                      outlineOffset: "1px",
                    }}
                  />
                );
              })}
            </div>
          );
        },
      },
      {
        header: "Rd",
        id: "round_points",
        accessorFn: (e) => e.row.round_points,
        cell: (c) => (
          <span className="font-mono-tab" style={{ color: "var(--sx-ink-2)" }}>
            +{String(c.getValue())}
          </span>
        ),
      },
      {
        header: "Pts",
        id: "cumulative_points",
        accessorFn: (e) => e.row.cumulative_points,
        cell: (c) => (
          <span className="font-display tabular-nums text-[15px] font-semibold">
            {String(c.getValue())}
          </span>
        ),
      },
      {
        header: "Diff",
        id: "gap_to_leader",
        accessorFn: (e) => e.row.gap_to_leader,
        cell: (c) => (
          <span className="font-mono-tab text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
            {Number(c.getValue()) === 0 ? "LEAD" : String(c.getValue())}
          </span>
        ),
      },
      {
        header: "W",
        id: "wins",
        accessorFn: (e) => e.row.wins,
        cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span>,
      },
      {
        header: "Pod",
        id: "podiums",
        accessorFn: (e) => e.row.podiums,
        cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span>,
      },
      {
        header: "T5",
        id: "top5s",
        accessorFn: (e) => e.row.top5s,
        cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span>,
      },
      {
        header: "DNF",
        id: "dnfs",
        accessorFn: (e) => e.row.dnfs,
        cell: (c) => (
          <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>
            {String(c.getValue())}
          </span>
        ),
      },
    ],
    [division, handleInspectRider, handleInspectRound],
  );

  const matrixData = useMemo(() => {
    const ledgerById = new Map(ledger.map((l) => [l.row.rider_id, l]));
    return topRiders.map((rider) => {
      const entry = ledgerById.get(rider.rider_id);
      const rec: Record<string, string | number> = {
        rider_id: rider.rider_id,
        rider_name: rider.rider_name,
        bike_number: entry?.bikeNumber ?? String(rider.rank),
        oem: rider.oem,
        rank: rider.rank,
      };
      let total = 0;
      for (const rn of rounds) {
        const hit = divRows.find((r) => r.rider_id === rider.rider_id && r.round_number === rn);
        const pts = hit?.round_points ?? 0;
        rec[`R${rn}`] = pts;
        total += pts;
      }
      rec.Total = total;
      return rec;
    });
  }, [topRiders, ledger, rounds, divRows]);

  const matrixCols = useMemo<ColumnDef<Record<string, string | number>, unknown>[]>(
    () => [
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => {
          const orig = c.row.original;
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(String(orig.rider_id))}
              className="flex cursor-pointer items-center gap-2 text-left hover:underline"
            >
              <RiderAvatar
                riderId={String(orig.rider_id)}
                riderName={String(orig.rider_name)}
                number={String(orig.bike_number)}
                oem={String(orig.oem)}
                division={division}
                isLeader={Number(orig.rank) === 1}
                size="xs"
              />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      ...rounds.map((rn) => ({
        header: `R${rn}`,
        accessorKey: `R${rn}`,
        cell: (c: { getValue: () => unknown }) => {
          const val = Number(c.getValue());
          const isWin = val >= 25;
          const isPod = val >= 20 && val < 25;
          const isTop5 = val >= 17 && val < 20;
          const isZero = val === 0;
          return (
            <span
              className="font-mono-tab inline-flex min-w-[28px] items-center justify-center rounded-md px-1.5 py-0.5 text-[11px]"
              style={{
                background: isWin
                  ? "var(--sx-pill-active-bg)"
                  : isPod
                    ? "var(--sx-amber-bg)"
                    : isTop5
                      ? "var(--sx-accent-bg)"
                      : "transparent",
                color: isWin
                  ? "var(--sx-pill-active-ink)"
                  : isPod
                    ? "var(--sx-amber)"
                    : isTop5
                      ? "var(--sx-accent)"
                      : isZero
                        ? "var(--sx-ink-3)"
                        : "var(--sx-ink-2)",
                fontWeight: isWin || isPod ? 700 : 400,
              }}
            >
              {isZero ? "—" : String(val)}
            </span>
          );
        },
      })),
      {
        header: "Total",
        accessorKey: "Total",
        cell: (c) => (
          <span className="font-display tabular-nums text-[15px] font-semibold">
            {String(c.getValue())}
          </span>
        ),
      },
    ],
    [rounds, division, handleInspectRider],
  );

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 Standings" />;
  }

  const hasCustomFilters = clampedRnd < maxRound || topN !== 8;

  return (
    <div>
      <PageHeader
        subtitle={`${season} ${division} championship podium, dot-matrix form ledger, deficit trajectory, and scoring matrix`}
      />

      {loading ? (
        <SkeletonCard height={420} />
      ) : !divRows.length ? (
        <EmptyState title="No standings rows" body="Try another season or division in the header." />
      ) : (
        <div className="space-y-6">
          {/* P1–P3 Broadcast Podium Cards */}
          {podium.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-3">
              {podium.map((entry, idx) => {
                const { row, bikeNumber } = entry;
                const isLeader = idx === 0;
                const oemColor = oemColorVar(row.oem);
                const portraitUrl = resolveRiderPortraitUrl(row.rider_id);
                const showPortrait = Boolean(portraitUrl) && !brokenUrls[portraitUrl!];
                const { firstName, lastName } = splitRiderName(row.rider_name);
                return (
                  <button
                    key={row.rider_id}
                    type="button"
                    onClick={() => handleInspectRider(row.rider_id)}
                    className="sx-card group relative flex min-h-[178px] cursor-pointer flex-col justify-between overflow-hidden p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    {/* Top hairline */}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 z-20 h-[3px]"
                      style={{
                        background: isLeader ? "var(--sx-red-plate-bg)" : oemColor,
                        opacity: isLeader ? 1 : 0.8,
                      }}
                    />
                    {/* Restrained OEM radial glow anchored behind rider shoulders */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0"
                      style={{
                        background: `radial-gradient(circle at 84% 78%, color-mix(in srgb, ${oemColor} var(--sx-hero-glow-mix), transparent) 0%, transparent 62%)`,
                      }}
                    />
                    {/* Ghosted race number watermark */}
                    <span
                      aria-hidden="true"
                      className="sx-watermark-num pointer-events-none absolute -bottom-2 right-3 z-0 text-[104px]"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {bikeNumber}
                    </span>

                    {/* Flush bottom-right transparent cutout */}
                    {showPortrait && portraitUrl ? (
                      <div className="pointer-events-none absolute bottom-0 right-1 z-10 flex h-[142px] w-[142px] items-end justify-end">
                        <img
                          src={portraitUrl}
                          alt={row.rider_name}
                          onError={() =>
                            setBrokenUrls((prev) => ({ ...prev, [portraitUrl]: true }))
                          }
                          loading="eager"
                          decoding="async"
                          className="sx-cutout-mask-hero block h-full w-full select-none object-contain object-bottom"
                        />
                      </div>
                    ) : null}

                    {/* Top identity stack */}
                    <div className={`relative z-20 ${showPortrait ? "pr-[116px]" : ""}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="sx-kicker">
                            P{row.rank} {isLeader ? "· Leader" : "· Contender"}
                          </span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-80"
                            style={{ color: "var(--sx-ink-2)" }}
                          />
                        </div>
                        {!showPortrait ? (
                          <NumberPlate
                            number={bikeNumber}
                            oem={row.oem}
                            division={division}
                            isLeader={isLeader}
                            size="sm"
                          />
                        ) : null}
                      </div>

                      <div className="mt-2.5 min-w-0">
                        {firstName ? (
                          <div
                            className="truncate text-[11px] font-semibold uppercase leading-none tracking-[0.14em]"
                            style={{ color: "var(--sx-ink-2)" }}
                          >
                            {firstName}
                          </div>
                        ) : null}
                        <div
                          className="font-display mt-0.5 truncate text-[30px] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {lastName}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        {showPortrait ? (
                          <NumberPlate
                            number={bikeNumber}
                            oem={row.oem}
                            division={division}
                            isLeader={isLeader}
                            size="xs"
                          />
                        ) : null}
                        <OemBadge oem={row.oem} showName />
                      </div>
                    </div>

                    {/* Bottom points + pace meter */}
                    <div className={`relative z-20 mt-4 ${showPortrait ? "pr-[116px]" : ""}`}>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className="font-display tabular-nums text-[40px] font-bold leading-[0.88] tracking-[-0.02em]"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {row.cumulative_points}
                        </span>
                        <span className="sx-kicker">
                          {row.gap_to_leader === 0 ? "Lead" : `${row.gap_to_leader}`}
                        </span>
                      </div>
                      <div
                        className="font-mono-tab mt-1 text-[11px] font-semibold"
                        style={{ color: "var(--sx-ink-2)" }}
                      >
                        {row.wins}W · {row.podiums}P · {row.top5s} T5
                      </div>
                      <div className="mt-1.5">
                        <TickMeter
                          ratio={row.cumulative_points / leaderPts}
                          ticks={14}
                          height={8}
                          activeColor={isLeader ? "var(--sx-red-plate-bg)" : oemColor}
                          label={`${row.rider_name} points vs leader`}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div>
            <SectionHeading
              title={`${season} ${division} · After Round ${clampedRnd}`}
              detail="Click any rider for drawer profile or any form dot for round breakdown"
              right={
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {TIER_LEGEND.map((item) => (
                      <span
                        key={item.tier}
                        className="inline-flex items-center gap-1.5 text-[10.5px] font-medium"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        <span
                          className={
                            item.tier === "win"
                              ? "h-[8.5px] w-[8.5px] rounded-full"
                              : "h-2 w-2 rounded-full"
                          }
                          style={{
                            background: tierColorVar(item.tier, item.samplePos),
                            boxShadow:
                              item.tier === "win"
                                ? "0 0 7px var(--sx-tier-win-glow)"
                                : item.tier === "empty"
                                  ? "inset 0 0 0 1.2px var(--sx-tier-empty-ring)"
                                  : undefined,
                          }}
                        />
                        {item.label}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setControlsOpen((v) => !v)}
                    aria-expanded={controlsOpen}
                    className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold"
                    style={{
                      color: controlsOpen || hasCustomFilters ? "var(--sx-ink)" : "var(--sx-ink-2)",
                      borderColor: hasCustomFilters ? "var(--sx-accent)" : undefined,
                    }}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Controls</span>
                    {hasCustomFilters ? (
                      <span
                        className="font-mono-tab inline-flex items-center rounded-full px-1.5 py-[1px] text-[9.5px] font-bold"
                        style={{
                          background: "var(--sx-accent-bg)",
                          color: "var(--sx-accent)",
                        }}
                      >
                        R{clampedRnd} · T{topN}
                      </span>
                    ) : null}
                  </button>
                </div>
              }
            />

            <AnimatePresence initial={false}>
              {controlsOpen ? (
                <motion.div
                  initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                  animate={{ opacity: 1, height: "auto", marginBottom: 14 }}
                  exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="sx-card flex flex-wrap items-center gap-6 px-5 py-4">
                    <label className="flex min-w-[220px] flex-1 flex-col gap-2.5">
                      <span
                        className="flex items-baseline justify-between gap-2 text-[11.5px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        <span className="sx-kicker">Snapshot Through</span>
                        <strong
                          className="font-mono-tab text-[12.5px] font-semibold"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          Round {clampedRnd} of {maxRound}
                        </strong>
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={maxRound}
                        value={clampedRnd}
                        onChange={(e) => setRoundPick(Number(e.target.value))}
                        className="sx-slider"
                      />
                    </label>
                    <label className="flex min-w-[180px] flex-col gap-2.5">
                      <span
                        className="flex items-baseline justify-between gap-2 text-[11.5px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        <span className="sx-kicker">Chart &amp; Matrix Riders</span>
                        <strong
                          className="font-mono-tab text-[12.5px] font-semibold"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          Top {topN}
                        </strong>
                      </span>
                      <input
                        type="range"
                        min={3}
                        max={15}
                        value={topN}
                        onChange={(e) => setTopN(Number(e.target.value))}
                        className="sx-slider"
                      />
                    </label>
                    {hasCustomFilters ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRoundPick(maxRound);
                          setTopN(8);
                        }}
                        className="sx-btn-ghost cursor-pointer px-3 py-1.5 text-[11.5px] font-semibold"
                      >
                        Reset
                      </button>
                    ) : null}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <DataTable
              data={ledger}
              columns={columns}
              searchable
              searchPlaceholder="Search rider, team, OEM..."
              maxHeight={520}
            />
            <ExportBar
              rows={snapshot as unknown as Record<string, unknown>[]}
              filenameStem={`standings_${season}_${division}_r${clampedRnd}`}
            />
          </div>

          <div>
            <SegmentedTabs
              tabs={[
                { id: "points", label: "Points Progression" },
                { id: "gap", label: "Gap to Leader" },
                { id: "matrix", label: "Scoring Matrix" },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === "points" ? (
              <ChartCard
                title={`${season} ${division} Cumulative Points`}
                option={pointsOption}
                height={340}
                filename={`standings_${season}_${division}_points`}
              />
            ) : tab === "gap" ? (
              <ChartCard
                title={`${season} ${division} Points Deficit`}
                subtitle="0 indicates championship leader"
                option={gapOption}
                height={340}
                filename={`standings_${season}_${division}_gap`}
              />
            ) : (
              <DataTable data={matrixData} columns={matrixCols} maxHeight={460} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
