import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { ChevronDown, ChevronUp } from "lucide-react";
import { motion } from "motion/react";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EditorialMetrics,
  EmptyState,
  PageHeader,
  Pill,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { RiderAvatar } from "../components/identity/RiderAvatar";
import { oemColorVar } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { getCachedSeasonResults, getCachedStandings, loadStandings } from "../data/loader";
import type { ResultRow, StandingsRow } from "../data/types";
import {
  computeClinching,
  recomputeStandings,
  simulateRemaining,
  type ClinchRow,
  type SimulatedRow,
} from "../domain/scoring";
import { useAppStore } from "../store/useAppStore";

function ProjectedPodium({
  items,
  division,
  onInspectRider,
}: {
  items: {
    riderId: string;
    name: string;
    bikeNumber: string;
    oem: string;
    rank: number;
    points: number;
    rankDelta: number;
    sub: string;
  }[];
  division: string;
  onInspectRider: (riderId: string) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.slice(0, 3).map((item, idx) => {
        const isLeader = idx === 0;
        return (
          <motion.button
            key={item.riderId}
            layout
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            type="button"
            onClick={() => onInspectRider(item.riderId)}
            className="sx-card relative flex cursor-pointer flex-col justify-between overflow-hidden p-5 text-left"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[3px]"
              style={{ background: isLeader ? "var(--sx-red-plate-bg)" : oemColorVar(item.oem) }}
            />
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <RiderAvatar
                  riderId={item.riderId}
                  riderName={item.name}
                  number={item.bikeNumber}
                  oem={item.oem}
                  division={division}
                  isLeader={isLeader}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="sx-kicker">
                    Projected P{item.rank}
                  </div>
                  <div
                    className="font-display truncate text-[21px] font-bold leading-tight"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {item.name}
                  </div>
                  <div className="mt-1">
                    <OemBadge oem={item.oem} />
                  </div>
                </div>
              </div>
              {item.rankDelta !== 0 ? (
                <Pill tone={item.rankDelta > 0 ? "green" : "red"}>
                  {item.rankDelta > 0 ? `+${item.rankDelta}` : item.rankDelta}
                </Pill>
              ) : (
                <Pill tone="neutral">Even</Pill>
              )}
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-2">
              <span
                className="font-display tabular-nums text-[40px] font-bold leading-none"
                style={{ color: "var(--sx-ink)" }}
              >
                {item.points}
              </span>
              <span className="font-mono-tab text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                {item.sub}
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}

export function WhatIfPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [standings, setStandings] = useState<StandingsRow[]>(
    () => getCachedStandings(season) ?? [],
  );
  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [loading, setLoading] = useState(
    () => !(getCachedStandings(season) && getCachedSeasonResults(season)),
  );
  const [tab, setTab] = useState<"scoring" | "clinch" | "sim">("scoring");
  const [showCustomScale, setShowCustomScale] = useState(false);

  const presets = useMemo(() => overview?.scoring_presets ?? {}, [overview]);
  const presetNames = useMemo(() => Object.keys(presets), [presets]);
  const [presetName, setPresetName] = useState("AMA Supercross (2024+)");
  const [pointsText, setPointsText] = useState(
    "25,22,20,18,17,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0",
  );
  const [dropWorst, setDropWorst] = useState(0);
  const [useMult, setUseMult] = useState(true);
  const [remRounds, setRemRounds] = useState(3);
  const [maxPtsWin, setMaxPtsWin] = useState(25);
  const [simRounds, setSimRounds] = useState(3);
  const [simFinishes, setSimFinishes] = useState<Record<string, number[]>>({});

  useEffect(() => {
    let active = true;
    if (getCachedStandings(season) && getCachedSeasonResults(season)) {
      setStandings(getCachedStandings(season) ?? []);
      setResults(getCachedSeasonResults(season)?.results ?? []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([loadStandings(season), loadEffectiveSeasonResults(season)])
      .then(([st, rb]) => {
        if (!active) return;
        setStandings(st);
        setResults(rb.results);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  const bikeByRider = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...results].sort((a, b) => b.event_id.localeCompare(a.event_id));
    for (const r of sorted) {
      if (r.bike_number && !map.has(r.rider_id)) map.set(r.rider_id, r.bike_number);
    }
    return map;
  }, [results]);

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  const handlePresetChange = (name: string) => {
    setPresetName(name);
    const p = presets[name];
    if (p) {
      setPointsText(p.points.join(","));
      setDropWorst(p.drop_worst_rounds);
      setUseMult(p.apply_event_multiplier);
    }
  };

  const pointsTable = useMemo(
    () =>
      pointsText
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => !Number.isNaN(n) && n >= 0),
    [pointsText],
  );

  const divEvents = useMemo(
    () => effectiveEvents.filter((e) => e.season === season),
    [effectiveEvents, season],
  );
  const divSessions = useMemo(
    () =>
      (overview?.sessions ?? []).filter(
        (s) => s.season === season && s.championship_division === division,
      ),
    [overview, season, division],
  );
  const divResults = useMemo(
    () => results.filter((r) => r.championship_division === division),
    [results, division],
  );
  const divStand = useMemo(
    () => standings.filter((r) => r.championship_division === division),
    [standings, division],
  );
  const latestRnd = useMemo(
    () => (divStand.length ? Math.max(...divStand.map((r) => r.round_number)) : 1),
    [divStand],
  );
  const officialSnap = useMemo(
    () => divStand.filter((r) => r.round_number === latestRnd).sort((a, b) => a.rank - b.rank),
    [divStand, latestRnd],
  );

  const recalc = useMemo(
    () => recomputeStandings(divEvents, divSessions, divResults, pointsTable, dropWorst, useMult),
    [divEvents, divSessions, divResults, pointsTable, dropWorst, useMult],
  );
  const recalcSnap = useMemo(() => {
    if (!recalc.length) return [];
    const mx = Math.max(...recalc.map((r) => r.round_number));
    const offById = new Map(officialSnap.map((r) => [r.rider_id, r]));
    return recalc
      .filter((r) => r.round_number === mx)
      .sort((a, b) => a.rank - b.rank)
      .map((r) => {
        const off = offById.get(r.rider_id);
        return {
          ...r,
          official_rank: off?.rank ?? null,
          official_pts: off?.cumulative_points ?? null,
          rank_delta: off ? off.rank - r.rank : 0,
        };
      });
  }, [recalc, officialSnap]);

  const recalcOption: EChartsOption = useMemo(() => {
    const top6 = recalcSnap.slice(0, 6).map((r) => r.rider_id);
    const rounds = Array.from(new Set(recalc.map((r) => r.round_number))).sort((a, b) => a - b);
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 42, right: 18, top: 44, bottom: 28 },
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
      series: top6.map((rid, idx) => {
        const rows = recalc.filter((r) => r.rider_id === rid);
        const byR = new Map(rows.map((x) => [x.round_number, x.cumulative_points]));
        const color = idx === 0 ? ct.ink : ct.resolveOem(rows[0]?.oem);
        return {
          name: rows[0]?.rider_name ?? rid,
          type: "line",
          smooth: 0.2,
          symbolSize: 4.5,
          lineStyle: { width: idx === 0 ? 2.5 : 1.9, color },
          itemStyle: { color },
          data: rounds.map((rn) => byR.get(rn) ?? 0),
        };
      }),
    };
  }, [recalc, recalcSnap, ct]);

  const clinch = useMemo(
    () => computeClinching(officialSnap, remRounds, maxPtsWin),
    [officialSnap, remRounds, maxPtsWin],
  );

  const simBase = useMemo(() => officialSnap.slice(0, 10), [officialSnap]);
  useEffect(() => {
    setSimFinishes((prev) => {
      const next: Record<string, number[]> = { ...prev };
      simBase.forEach((r, idx) => {
        if (!next[r.rider_id] || next[r.rider_id].length !== simRounds) {
          next[r.rider_id] = Array.from({ length: simRounds }, () => idx + 1);
        }
      });
      return next;
    });
  }, [simBase, simRounds]);

  const simulated = useMemo(
    () => simulateRemaining(simBase, simFinishes, pointsTable.length ? pointsTable : [25, 22, 20]),
    [simBase, simFinishes, pointsTable],
  );

  const maxClinchPts = useMemo(
    () => Math.max(1, ...clinch.rows.map((r) => r.max_possible_points)),
    [clinch.rows],
  );
  const leaderCurrentPts = officialSnap[0]?.cumulative_points ?? 0;

  const recalcCols = useMemo<ColumnDef<(typeof recalcSnap)[number], unknown>[]>(
    () => [
      { header: "New", accessorKey: "rank", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Off.", accessorKey: "official_rank", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue() ?? "—")}</span> },
      {
        header: "Delta",
        accessorKey: "rank_delta",
        cell: (c) => {
          const v = Number(c.getValue());
          return (
            <span
              className="font-mono-tab font-semibold"
              style={{
                color: v > 0 ? "var(--sx-green)" : v < 0 ? "var(--sx-red)" : "var(--sx-ink-3)",
              }}
            >
              {v > 0 ? `+${v}` : String(v)}
            </span>
          );
        },
      },
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => {
          const r = c.row.original;
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(r.rider_id)}
              className="flex cursor-pointer items-center gap-2 text-left hover:underline"
            >
              <NumberPlate
                number={bikeByRider.get(r.rider_id) ?? r.rank}
                oem={r.oem}
                division={division}
                isLeader={r.rank === 1}
                size="xs"
              />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      { header: "OEM", accessorKey: "oem", cell: (c) => <OemBadge oem={String(c.getValue())} /> },
      { header: "New Pts", accessorKey: "cumulative_points", cell: (c) => <span className="font-display tabular-nums text-[15px] font-semibold">{String(c.getValue())}</span> },
      { header: "Off. Pts", accessorKey: "official_pts", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue() ?? "—")}</span> },
      { header: "Diff", accessorKey: "gap_to_leader", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
    ],
    [bikeByRider, division, handleInspectRider],
  );

  const clinchCols = useMemo<ColumnDef<ClinchRow, unknown>[]>(
    () => [
      { header: "Pos", accessorKey: "rank", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => (
          <button
            type="button"
            onClick={() => handleInspectRider(c.row.original.rider_id)}
            className="flex cursor-pointer items-center gap-2 text-left hover:underline"
          >
            <NumberPlate
              number={bikeByRider.get(c.row.original.rider_id) ?? c.row.original.rank}
              oem={c.row.original.oem}
              division={division}
              isLeader={c.row.original.rank === 1}
              size="xs"
            />
            <span className="font-semibold">{String(c.getValue())}</span>
          </button>
        ),
      },
      { header: "Pts", accessorKey: "cumulative_points", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Behind", accessorKey: "pts_behind_leader", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Max Pos.", accessorKey: "max_possible_points", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      {
        header: "Status",
        accessorKey: "status_label",
        cell: (c) => {
          const s = String(c.getValue());
          return <Pill tone={s === "CLINCHED" ? "green" : s === "ELIMINATED" ? "red" : "neutral"}>{s}</Pill>;
        },
      },
    ],
    [bikeByRider, division, handleInspectRider],
  );

  const simCols = useMemo<ColumnDef<SimulatedRow, unknown>[]>(
    () => [
      { header: "Proj.", accessorKey: "projected_rank", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Cur.", accessorKey: "rank", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => (
          <button
            type="button"
            onClick={() => handleInspectRider(c.row.original.rider_id)}
            className="flex cursor-pointer items-center gap-2 text-left hover:underline"
          >
            <NumberPlate
              number={bikeByRider.get(c.row.original.rider_id) ?? c.row.original.rank}
              oem={c.row.original.oem}
              division={division}
              isLeader={c.row.original.projected_rank === 1}
              size="xs"
            />
            <span className="font-semibold">{String(c.getValue())}</span>
          </button>
        ),
      },
      { header: "Current", accessorKey: "cumulative_points", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Added", accessorKey: "projected_added_pts", cell: (c) => <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-green)" }}>+{String(c.getValue())}</span> },
      { header: "Final", accessorKey: "projected_total_pts", cell: (c) => <span className="font-display tabular-nums text-[15px] font-semibold">{String(c.getValue())}</span> },
      { header: "Gap", accessorKey: "projected_gap", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
    ],
    [bikeByRider, division, handleInspectRider],
  );

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 What-If Simulator" />;
  }

  return (
    <div>
      <PageHeader
        subtitle={`${season} ${division} scenario presets, animated rank-change podium preview, clinching bars, and round simulator`}
      />

      <SegmentedTabs
        tabs={[
          { id: "scoring", label: "Custom Scoring" },
          { id: "clinch", label: "Clinching Math" },
          { id: "sim", label: "Round Simulator" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {loading ? (
        <SkeletonCard height={380} />
      ) : !officialSnap.length ? (
        <EmptyState title="No standings baseline" body="Select a season/division with points-paying rounds." />
      ) : tab === "scoring" ? (
        <div className="space-y-6">
          {/* Preset Scenario Chips + Expandable Custom Scale */}
          <div className="sx-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="sx-kicker mb-2">Scoring Presets</div>
                <div className="flex flex-wrap gap-1.5">
                  {presetNames.map((n) => {
                    const active = n === presetName;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handlePresetChange(n)}
                        className="cursor-pointer rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-all"
                        style={{
                          background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                          color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                          boxShadow: active ? "var(--sx-shadow-capsule)" : "none",
                        }}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 rounded-full p-1" style={{ background: "var(--sx-well)" }}>
                  {[0, 1, 2, 3].map((d) => {
                    const active = dropWorst === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDropWorst(d)}
                        className="font-mono-tab cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          background: active ? "var(--sx-pill-active-bg)" : "transparent",
                          color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-3)",
                        }}
                      >
                        Drop {d}
                      </button>
                    );
                  })}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium" style={{ color: "var(--sx-ink-2)" }}>
                  <input type="checkbox" checked={useMult} onChange={(e) => setUseMult(e.target.checked)} className="sx-checkbox" />
                  Multipliers
                </label>
              </div>
            </div>

            <div className="pt-2" style={{ borderTop: "1px solid var(--sx-divider-soft)" }}>
              <button
                type="button"
                onClick={() => setShowCustomScale((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold"
                style={{ color: "var(--sx-ink-2)" }}
              >
                {showCustomScale ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                Customize points scale ({pointsTable.length} slots)
              </button>
              {showCustomScale ? (
                <div className="mt-3">
                  <span className="sx-kicker mb-1.5 block">Points Table (P1..Pn Comma-Separated)</span>
                  <input
                    value={pointsText}
                    onChange={(e) => setPointsText(e.target.value)}
                    className="sx-field font-mono-tab w-full px-3.5 py-2.5 text-[12.5px]"
                  />
                </div>
              ) : null}
            </div>
          </div>

          {/* Animated Rank-Change Podium Preview */}
          <ProjectedPodium
            division={division}
            onInspectRider={handleInspectRider}
            items={recalcSnap.slice(0, 3).map((r) => ({
              riderId: r.rider_id,
              name: r.rider_name,
              bikeNumber: bikeByRider.get(r.rider_id) ?? String(r.rank),
              oem: r.oem,
              rank: r.rank,
              points: r.cumulative_points,
              rankDelta: r.rank_delta,
              sub: r.official_pts !== null ? `Official ${r.official_pts} pts` : "—",
            }))}
          />

          <DataTable data={recalcSnap} columns={recalcCols} maxHeight={400} />
          <ChartCard title={`${presetName} (Drop ${dropWorst})`} option={recalcOption} height={320} filename={`whatif_${season}_${division}`} />
        </div>
      ) : tab === "clinch" ? (
        <div className="space-y-6">
          <div className="sx-card grid gap-6 p-5 sm:grid-cols-2">
            <label className="flex flex-col justify-center gap-2.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="sx-kicker">Remaining Rounds</span>
                <strong className="font-mono-tab text-[12.5px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                  {remRounds}
                </strong>
              </span>
              <input type="range" min={0} max={12} value={remRounds} onChange={(e) => setRemRounds(Number(e.target.value))} className="sx-slider" />
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Points Per Win</span>
              <input type="number" min={10} max={100} value={maxPtsWin} onChange={(e) => setMaxPtsWin(Number(e.target.value))} className="sx-field font-mono-tab w-32 px-3.5 py-2 text-[13px]" />
            </label>
          </div>
          <EditorialMetrics
            items={[
              { label: "Magic Number", value: clinch.leaderMagicNumber, sub: "Points to clinch outright" },
              { label: "Alive", value: clinch.rows.filter((r) => !r.eliminated).length, sub: "Mathematically active" },
              { label: "Eliminated", value: clinch.rows.filter((r) => r.eliminated).length, sub: "Outside max window" },
            ]}
          />

          {/* Visual Clinching Status Bars */}
          <section className="sx-card space-y-3 p-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="sx-kicker">Contender Ceiling vs. Leader ({leaderCurrentPts} pts)</span>
              <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                +{remRounds * maxPtsWin} pts remaining
              </span>
            </div>
            <div className="space-y-3">
              {clinch.rows.slice(0, 10).map((row) => {
                const curPct = Math.max(2, Math.round((row.cumulative_points / maxClinchPts) * 100));
                const maxPct = Math.max(curPct, Math.round((row.max_possible_points / maxClinchPts) * 100));
                const leaderPct = Math.round((leaderCurrentPts / maxClinchPts) * 100);
                return (
                  <button
                    key={row.rider_id}
                    type="button"
                    onClick={() => handleInspectRider(row.rider_id)}
                    className="block w-full cursor-pointer rounded-[12px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <NumberPlate
                          number={bikeByRider.get(row.rider_id) ?? row.rank}
                          oem={row.oem}
                          division={division}
                          isLeader={row.rank === 1}
                          size="xs"
                        />
                        <span className="truncate text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                          {row.rider_name}
                        </span>
                        <Pill
                          tone={
                            row.status_label === "CLINCHED"
                              ? "green"
                              : row.status_label === "ELIMINATED"
                                ? "red"
                                : "neutral"
                          }
                        >
                          {row.status_label}
                        </Pill>
                      </div>
                      <span className="font-mono-tab shrink-0 text-[11.5px]" style={{ color: "var(--sx-ink-2)" }}>
                        {row.cumulative_points} → <strong style={{ color: "var(--sx-ink)" }}>{row.max_possible_points}</strong>
                      </span>
                    </div>
                    <div className="relative h-[8px] w-full overflow-hidden rounded-full" style={{ background: "var(--sx-well)" }}>
                      <div
                        className="absolute inset-y-0 left-0 rounded-full opacity-25"
                        style={{
                          width: `${maxPct}%`,
                          background: row.eliminated ? "var(--sx-red)" : oemColorVar(row.oem),
                        }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${curPct}%`,
                          background: row.eliminated ? "var(--sx-ink-3)" : oemColorVar(row.oem),
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-[2px]"
                        style={{ left: `${leaderPct}%`, background: "var(--sx-ink)" }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <DataTable data={clinch.rows} columns={clinchCols} maxHeight={480} />
        </div>
      ) : (
        <div className="space-y-6">
          <ProjectedPodium
            division={division}
            onInspectRider={handleInspectRider}
            items={simulated.slice(0, 3).map((r) => ({
              riderId: r.rider_id,
              name: r.rider_name,
              bikeNumber: bikeByRider.get(r.rider_id) ?? String(r.rank),
              oem: r.oem,
              rank: r.projected_rank,
              points: r.projected_total_pts,
              rankDelta: r.rank - r.projected_rank,
              sub: `+${r.projected_added_pts} projected`,
            }))}
          />

          <div className="sx-card p-5">
            <label className="flex max-w-xs flex-col gap-2.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="sx-kicker">Future Rounds to Simulate</span>
                <strong className="font-mono-tab text-[12.5px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                  {simRounds}
                </strong>
              </span>
              <input type="range" min={1} max={5} value={simRounds} onChange={(e) => setSimRounds(Number(e.target.value))} className="sx-slider" />
            </label>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr
                    className="text-left text-[10.5px] font-semibold uppercase tracking-[0.07em]"
                    style={{
                      color: "var(--sx-ink-3)",
                      borderBottom: "1px solid var(--sx-divider-soft)",
                    }}
                  >
                    <th className="py-2 pr-3">Rider</th>
                    <th className="py-2 pr-3">Pts</th>
                    {Array.from({ length: simRounds }, (_, i) => (
                      <th key={i} className="py-2 pr-2">R+{i + 1} Pos</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {simBase.map((r) => (
                    <tr key={r.rider_id} style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <NumberPlate
                            number={bikeByRider.get(r.rider_id) ?? r.rank}
                            oem={r.oem}
                            division={division}
                            isLeader={r.rank === 1}
                            size="xs"
                          />
                          <span className="font-semibold" style={{ color: "var(--sx-ink)" }}>
                            {r.rider_name}
                          </span>
                        </div>
                      </td>
                      <td className="font-mono-tab py-2 pr-3" style={{ color: "var(--sx-ink-3)" }}>
                        {r.cumulative_points}
                      </td>
                      {Array.from({ length: simRounds }, (_, i) => (
                        <td key={i} className="py-1.5 pr-2">
                          <input
                            type="number"
                            min={1}
                            max={22}
                            value={simFinishes[r.rider_id]?.[i] ?? 1}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(22, Number(e.target.value) || 1));
                              setSimFinishes((prev) => {
                                const arr = [...(prev[r.rider_id] ?? Array(simRounds).fill(1))];
                                arr[i] = val;
                                return { ...prev, [r.rider_id]: arr };
                              });
                            }}
                            className="sx-field font-mono-tab w-14 px-2 py-1 text-[12px]"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <DataTable data={simulated} columns={simCols} maxHeight={420} />
        </div>
      )}
    </div>
  );
}
