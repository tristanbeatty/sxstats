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
  SectionHeading,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { RiderAvatar } from "../components/identity/RiderAvatar";
import { TeamBadge } from "../components/identity/TeamBadge";
import { TickMeter } from "../components/identity/TickMeter";
import { oemColorVar, shortLastName } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { Pill } from "../components/Primitives";
import {
  PRESEASON_ROSTER_2027,
  PRESEASON_SEASON,
  formatMoveBadge,
  type PreSeasonDivision,
} from "../data/preseason2027";
import {
  getCachedSeasonAnalytics,
  getCachedSeasonResults,
  loadSeasonAnalytics,
} from "../data/loader";
import type {
  OemSegmentRow,
  OemSummaryRow,
  ResultRow,
  SeasonAnalyticsBundle,
  TeamSummaryRow,
} from "../data/types";
import { useAppStore } from "../store/useAppStore";

export function TeamsOemsPage() {
  const { loadEffectiveSeasonResults } = useAppData();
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
  const [loading, setLoading] = useState(() => !getCachedSeasonAnalytics(season));
  const [tab, setTab] = useState<"oems" | "teams" | "q2m" | "sectors">("oems");
  const [preDiv, setPreDiv] = useState<"ALL" | PreSeasonDivision>("ALL");
  const [preOem, setPreOem] = useState<string>("ALL");

  useEffect(() => {
    if (season === PRESEASON_SEASON) {
      setLoading(false);
      return;
    }
    let active = true;
    const cached = getCachedSeasonAnalytics(season);
    if (cached) {
      setAnalytics(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([loadSeasonAnalytics(season), loadEffectiveSeasonResults(season)])
      .then(([an, rb]) => {
        if (!active) return;
        setAnalytics(an);
        setResults(rb.results);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  const oemRows = useMemo(() => analytics?.oem_summary ?? [], [analytics]);
  const teamRows = useMemo(() => analytics?.team_summary ?? [], [analytics]);
  const segRows = useMemo(() => analytics?.oem_segment_dominance ?? [], [analytics]);
  const career = useMemo(() => analytics?.career_summary ?? [], [analytics]);

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  // Latest bike number per rider for roster previews
  const bikeByRider = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...results].sort((a, b) => b.event_id.localeCompare(a.event_id));
    for (const r of sorted) {
      if (r.bike_number && !map.has(r.rider_id)) map.set(r.rider_id, r.bike_number);
    }
    return map;
  }, [results]);

  const rosterByOem = useMemo(() => {
    const map = new Map<string, typeof career>();
    for (const r of career) {
      const list = map.get(r.oem) ?? [];
      list.push(r);
      map.set(r.oem, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.total_points - a.total_points);
    }
    return map;
  }, [career]);

  const maxOemWins = useMemo(() => Math.max(1, ...oemRows.map((o) => o.wins)), [oemRows]);
  const maxOemPods = useMemo(() => Math.max(1, ...oemRows.map((o) => o.podiums)), [oemRows]);

  const sectorStrips = useMemo(() => {
    const labels = Array.from(new Set(segRows.map((s) => s.segment_label)));
    return labels.map((lbl) => {
      const entries = segRows
        .filter((r) => r.segment_label === lbl)
        .sort((a, b) => a.gap_to_fastest_ms - b.gap_to_fastest_ms);
      const maxGap = Math.max(120, ...entries.map((e) => e.gap_to_fastest_ms));
      return { label: lbl, winner: entries[0], entries, maxGap };
    });
  }, [segRows]);

  const q2mAgg = useMemo(() => {
    const raw = analytics?.qual_to_main ?? [];
    const byOem = new Map<string, { qSum: number; mSum: number; dSum: number; cnt: number }>();
    for (const r of raw) {
      const cur = byOem.get(r.oem) ?? { qSum: 0, mSum: 0, dSum: 0, cnt: 0 };
      cur.qSum += r.qual_pos;
      cur.mSum += r.main_pos;
      cur.dSum += r.pos_delta;
      cur.cnt += 1;
      byOem.set(r.oem, cur);
    }
    return Array.from(byOem.entries())
      .map(([oem, v]) => ({
        oem,
        avg_qual_pos: Number((v.qSum / v.cnt).toFixed(2)),
        avg_main_pos: Number((v.mSum / v.cnt).toFixed(2)),
        avg_pos_delta: Number((v.dSum / v.cnt).toFixed(2)),
        samples: v.cnt,
      }))
      .sort((a, b) => b.avg_pos_delta - a.avg_pos_delta);
  }, [analytics]);

  const oemPtsOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 48, right: 16, top: 20, bottom: 38 },
      xAxis: {
        type: "category",
        data: oemRows.map((o) => o.oem),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: [
        {
          type: "bar",
          data: oemRows.map((o) => ({
            value: o.total_points,
            itemStyle: { color: ct.resolveOem(o.oem), borderRadius: [6, 6, 0, 0] },
          })),
        },
      ],
    }),
    [oemRows, ct],
  );

  const podiumDonutOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "item" },
      legend: { bottom: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      series: [
        {
          type: "pie",
          radius: ["52%", "76%"],
          center: ["50%", "44%"],
          label: { show: false },
          itemStyle: { borderColor: ct.surface, borderWidth: 2 },
          data: oemRows
            .filter((o) => o.podiums > 0)
            .map((o) => ({
              name: o.oem,
              value: o.podiums,
              itemStyle: { color: ct.resolveOem(o.oem) },
            })),
        },
      ],
    }),
    [oemRows, ct],
  );

  const teamOption: EChartsOption = useMemo(() => {
    const top12 = [...teamRows].slice(0, 12).reverse();
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 16, right: 24, top: 16, bottom: 28, containLabel: true },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: top12.map((t) => t.team),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: {
          color: ct.ink,
          fontSize: 10.5,
          formatter: (val: string) => (val.length > 30 ? `${val.slice(0, 29)}…` : val),
        },
      },
      series: [
        {
          type: "bar",
          data: top12.map((t) => ({
            value: t.total_points,
            itemStyle: { color: ct.resolveOem(t.oem), borderRadius: [0, 5, 5, 0] },
          })),
        },
      ],
    };
  }, [teamRows, ct]);

  const segOption: EChartsOption = useMemo(() => {
    const labels = Array.from(new Set(segRows.map((s) => s.segment_label)));
    const oems = Array.from(new Set(segRows.map((s) => s.oem))).slice(0, 6);
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 48, right: 16, top: 40, bottom: 28 },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "ms",
        nameTextStyle: { color: ct.ink3, fontSize: 10.5 },
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: oems.map((oem) => ({
        name: oem,
        type: "bar",
        itemStyle: { color: ct.resolveOem(oem), borderRadius: [3, 3, 0, 0] },
        data: labels.map(
          (lbl) => segRows.find((r) => r.oem === oem && r.segment_label === lbl)?.gap_to_fastest_ms ?? 0,
        ),
      })),
    };
  }, [segRows, ct]);

  const oemCols = useMemo<ColumnDef<OemSummaryRow, unknown>[]>(
    () => [
      {
        header: "OEM",
        accessorKey: "oem",
        cell: (c) => <OemBadge oem={String(c.getValue())} showName />,
      },
      { header: "Entries", accessorKey: "entries", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Riders", accessorKey: "unique_riders", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "W", accessorKey: "wins", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Pod", accessorKey: "podiums", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Pod %", accessorKey: "podium_share_pct", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}%</span> },
      { header: "HS", accessorKey: "holeshots", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "DNF %", accessorKey: "dnf_rate_pct", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}%</span> },
      { header: "Avg Fin", accessorKey: "avg_finish", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      { header: "Pts", accessorKey: "total_points", cell: (c) => <span className="font-display tabular-nums text-[15px] font-semibold">{String(c.getValue())}</span> },
    ],
    [],
  );

  const teamCols = useMemo<ColumnDef<TeamSummaryRow, unknown>[]>(
    () => [
      {
        header: "Team",
        accessorKey: "team",
        cell: (c) => <TeamBadge team={String(c.getValue())} className="max-w-[220px] font-semibold" />,
      },
      { header: "OEM", accessorKey: "oem", cell: (c) => <OemBadge oem={String(c.getValue())} /> },
      { header: "Entries", accessorKey: "entries", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "W", accessorKey: "wins", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Pod", accessorKey: "podiums", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "DNF %", accessorKey: "dnf_rate_pct", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}%</span> },
      { header: "Avg Fin", accessorKey: "avg_finish", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      { header: "Pts", accessorKey: "total_points", cell: (c) => <span className="font-display tabular-nums text-[15px] font-semibold">{String(c.getValue())}</span> },
    ],
    [],
  );

  const segCols = useMemo<ColumnDef<OemSegmentRow, unknown>[]>(
    () => [
      { header: "Segment", accessorKey: "segment_label", cell: (c) => <span className="font-semibold">{String(c.getValue())}</span> },
      { header: "OEM", accessorKey: "oem", cell: (c) => <OemBadge oem={String(c.getValue())} showName /> },
      { header: "Avg (ms)", accessorKey: "avg_seg_ms", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Best (ms)", accessorKey: "best_seg_ms", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Gap (ms)", accessorKey: "gap_to_fastest_ms", cell: (c) => <span className="font-mono-tab font-semibold">{Number(c.getValue()) === 0 ? "0 (Lead)" : `+${String(c.getValue())}`}</span> },
      { header: "Samples", accessorKey: "samples", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
    ],
    [],
  );

  const q2mCols = useMemo<ColumnDef<(typeof q2mAgg)[number], unknown>[]>(
    () => [
      { header: "OEM", accessorKey: "oem", cell: (c) => <OemBadge oem={String(c.getValue())} showName /> },
      { header: "Avg Qual", accessorKey: "avg_qual_pos", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      { header: "Avg Main", accessorKey: "avg_main_pos", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      {
        header: "Avg Gain",
        accessorKey: "avg_pos_delta",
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
      { header: "Samples", accessorKey: "samples", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
    ],
    [],
  );

  if (season === PRESEASON_SEASON) {
    const preOems = ["ALL", ...Array.from(new Set(PRESEASON_ROSTER_2027.map((r) => r.oem))).sort()];
    const preFiltered = PRESEASON_ROSTER_2027.filter((r) => {
      if (preDiv !== "ALL" && r.division !== preDiv) return false;
      if (preOem !== "ALL" && r.oem !== preOem) return false;
      return true;
    });
    const groupedOems = Array.from(new Set(preFiltered.map((r) => r.oem)))
      .sort()
      .map((oem) => {
        const list = preFiltered.filter((r) => r.oem === oem);
        return {
          oem,
          riders: list,
          c450: list.filter((r) => r.division === "450SX").length,
          c250: list.filter((r) => r.division !== "450SX").length,
          moves: list.filter((r) => r.move_type !== "stay").length,
        };
      })
      .sort((a, b) => b.riders.length - a.riders.length);

    return (
      <div className="space-y-5">
        <PageHeader subtitle="2027 pre-season manufacturer programs, new teams, and tracked bike changes" />
        <div className="sx-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "450SX", label: "450SX" },
                { id: "250SX-East", label: "250E" },
                { id: "250SX-West", label: "250W" },
                { id: "250SX-TBD", label: "250 TBD" },
              ] as const
            ).map((d) => {
              const active = preDiv === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setPreDiv(d.id)}
                  className="cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{
                    background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                    color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                  }}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          <select
            value={preOem}
            onChange={(e) => setPreOem(e.target.value)}
            className="sx-field px-3 py-1.5 text-[12px] font-medium"
            aria-label="Filter manufacturers"
          >
            {preOems.map((o) => (
              <option key={o} value={o}>
                {o === "ALL" ? "All OEMs" : o}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groupedOems.map((grp) => (
            <section key={grp.oem} className="sx-card relative overflow-hidden p-5">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ background: oemColorVar(grp.oem) }}
              />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <OemBadge oem={grp.oem} showName />
                  <div className="font-display tabular-nums mt-2 text-[34px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
                    {grp.riders.length}
                  </div>
                  <div className="sx-kicker mt-1">
                    {grp.c450} in 450SX · {grp.c250} in 250SX
                  </div>
                </div>
                {grp.moves > 0 ? <Pill tone="blue">{grp.moves} new</Pill> : <Pill tone="neutral">Stable</Pill>}
              </div>

              <div className="mt-4 space-y-1.5">
                {grp.riders.map((r) => {
                  const move = formatMoveBadge(r);
                  return (
                    <div
                      key={r.rider_id}
                      className="flex items-center justify-between gap-2 rounded-[12px] px-2.5 py-2"
                      style={{ background: "var(--sx-well)" }}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <RiderAvatar
                          riderId={r.rider_id}
                          riderName={r.name}
                          number={r.number === "TBD" ? "?" : r.number}
                          oem={r.oem}
                          division={r.division === "250SX-TBD" ? "250SX-East" : r.division}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                            {r.name}
                          </div>
                          <div className="truncate text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                            {r.team}
                          </div>
                        </div>
                      </div>
                      <span
                        className="shrink-0 text-[10px] font-semibold"
                        style={{ color: move ? "var(--sx-accent)" : "var(--sx-ink-3)" }}
                      >
                        {move ?? (r.division === "450SX" ? "450" : "250")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader subtitle={`${season} manufacturer showcase cards, roster previews, team standings, and sector dominance strips`} />
      <SegmentedTabs
        tabs={[
          { id: "oems", label: "OEM Battles" },
          { id: "teams", label: "Teams" },
          { id: "q2m", label: "Qualifying to Main" },
          { id: "sectors", label: "Sector Dominance" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {loading ? (
        <SkeletonCard height={380} />
      ) : tab === "oems" ? (
        <div className="space-y-6">
          {/* Manufacturer Showcase Cards */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {oemRows.slice(0, 9).map((o) => {
              const roster = (rosterByOem.get(o.oem) ?? []).slice(0, 4);
              return (
                <section key={o.oem} className="sx-card relative overflow-hidden p-5">
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ background: oemColorVar(o.oem) }}
                  />
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <OemBadge oem={o.oem} showName />
                      <div
                        className="font-display tabular-nums mt-2 text-[38px] font-bold leading-none"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {o.total_points.toLocaleString()}
                      </div>
                      <div className="sx-kicker mt-1">
                        Total Rider Points · Avg P{o.avg_finish}
                      </div>
                    </div>
                    <div className="text-right text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                      <div className="font-mono-tab font-semibold" style={{ color: "var(--sx-ink)" }}>
                        {o.podium_share_pct}% pod share
                      </div>
                      <div className="mt-0.5">{o.unique_riders} riders</div>
                      <div className="mt-0.5">{o.dnf_rate_pct}% DNF</div>
                    </div>
                  </div>

                  {/* Win & Podium Tick Meters */}
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] p-3" style={{ background: "var(--sx-well)" }}>
                    <div>
                      <div className="flex items-baseline justify-between text-[11px]">
                        <span style={{ color: "var(--sx-ink-3)" }}>Wins</span>
                        <strong className="font-mono-tab" style={{ color: "var(--sx-ink)" }}>{o.wins}</strong>
                      </div>
                      <div className="mt-1.5">
                        <TickMeter
                          ratio={o.wins / maxOemWins}
                          ticks={14}
                          height={9}
                          activeColor={oemColorVar(o.oem)}
                          label={`${o.oem} wins`}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between text-[11px]">
                        <span style={{ color: "var(--sx-ink-3)" }}>Podiums</span>
                        <strong className="font-mono-tab" style={{ color: "var(--sx-ink)" }}>{o.podiums}</strong>
                      </div>
                      <div className="mt-1.5">
                        <TickMeter
                          ratio={o.podiums / maxOemPods}
                          ticks={14}
                          height={9}
                          activeColor={oemColorVar(o.oem)}
                          label={`${o.oem} podiums`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Clickable Roster Previews */}
                  {roster.length > 0 ? (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {roster.map((r) => (
                        <button
                          key={r.rider_id}
                          type="button"
                          onClick={() => handleInspectRider(r.rider_id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2.5 text-[11px] font-semibold transition-colors hover:bg-[var(--sx-surface-hover)]"
                          style={{ background: "var(--sx-well)", color: "var(--sx-ink-2)" }}
                        >
                          <NumberPlate
                            number={bikeByRider.get(r.rider_id) ?? "—"}
                            oem={r.oem}
                            division={division}
                            size="xs"
                          />
                          <span>{shortLastName(r.rider_name)}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard title="Total Rider Points by OEM" option={oemPtsOption} height={300} filename={`oem_pts_${season}`} />
            <ChartCard title="Podium Share" option={podiumDonutOption} height={300} filename={`oem_pods_${season}`} />
          </div>
          <DataTable data={oemRows} columns={oemCols} maxHeight={420} />
          <ExportBar rows={oemRows as unknown as Record<string, unknown>[]} filenameStem={`sx_oems_${season}`} />
        </div>
      ) : tab === "teams" ? (
        <div className="space-y-5">
          <ChartCard title="Top 12 Teams by Rider Points" option={teamOption} height={380} filename={`teams_${season}`} />
          <DataTable data={teamRows} columns={teamCols} searchable searchPlaceholder="Filter team or OEM..." maxHeight={480} />
        </div>
      ) : tab === "q2m" ? (
        q2mAgg.length ? (
          <DataTable data={q2mAgg} columns={q2mCols} maxHeight={420} />
        ) : (
          <EmptyState title="No qualifying pairings" body="Combined qualifying pairs unavailable for this season." />
        )
      ) : segRows.length ? (
        <div className="space-y-6">
          {/* Sector Dominance Strips */}
          <div>
            <SectionHeading title="Sector Dominance Strips" detail="Leading manufacturer and relative gap per LiveTime loop" />
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {sectorStrips.map((strip) => (
                <div key={strip.label} className="sx-card p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="font-display text-[20px] font-bold" style={{ color: "var(--sx-ink)" }}>
                      {strip.label}
                    </span>
                    {strip.winner ? (
                      <div className="flex items-center gap-2">
                        <OemBadge oem={strip.winner.oem} />
                        <span className="font-mono-tab text-[12px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                          {(strip.winner.avg_seg_ms / 1000).toFixed(2)}s
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    {strip.entries.slice(0, 5).map((e, idx) => {
                      const ratio = Math.max(0.2, 1 - e.gap_to_fastest_ms / (strip.maxGap * 1.15));
                      return (
                        <div key={`${strip.label}-${e.oem}`} className="flex items-center gap-2.5">
                          <span className="w-12 shrink-0">
                            <OemBadge oem={e.oem} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <TickMeter
                              ratio={ratio}
                              ticks={16}
                              height={7}
                              activeColor={idx === 0 ? "var(--sx-meter-active)" : oemColorVar(e.oem)}
                              label={`${strip.label} ${e.oem} pace`}
                            />
                          </div>
                          <span className="font-mono-tab w-12 shrink-0 text-right text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                            {idx === 0 ? "LEAD" : `+${e.gap_to_fastest_ms}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ChartCard title="OEM Gap to Fastest Manufacturer by Sector (ms)" option={segOption} height={360} filename={`oem_sectors_${season}`} />
          <DataTable data={segRows} columns={segCols} searchable maxHeight={420} />
        </div>
      ) : (
        <EmptyState title="No LiveTime sector loops" body="Official S1–S8 splits are available starting with the 2025 season." />
      )}
    </div>
  );
}
