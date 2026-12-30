import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EditorialMetrics,
  ExportBar,
  PageHeader,
  Pill,
  SectionHeading,
  SkeletonCard,
} from "../components/Primitives";
import { TickMeter } from "../components/identity/TickMeter";
import { useChartTheme } from "../components/useChartTheme";
import { getCachedHealth, loadHealth } from "../data/loader";
import type { CoverageRow, HealthBundle, ManifestRecordRow } from "../data/types";

export function DataHealthPage() {
  const { manifest } = useAppData();
  const ct = useChartTheme();
  const [health, setHealth] = useState<HealthBundle | null>(() => getCachedHealth());
  const [loading, setLoading] = useState(() => !getCachedHealth());
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [seasonFilter, setSeasonFilter] = useState<number | "ALL">("ALL");

  useEffect(() => {
    let active = true;
    const cached = getCachedHealth();
    if (cached) {
      setHealth(cached);
      setLoading(false);
      return;
    }
    loadHealth()
      .then((h) => {
        if (!active) return;
        setHealth(h);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const filteredManifest = useMemo(() => {
    const rows = health?.manifest ?? [];
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && r.qa_status !== statusFilter) return false;
      if (seasonFilter !== "ALL" && r.season !== seasonFilter) return false;
      return true;
    });
  }, [health, statusFilter, seasonFilter]);

  const eventsBySeason = useMemo(() => {
    const map = new Map<number, { round: number; name: string; hasSectors: boolean }[]>();
    for (const ev of manifest?.event_index ?? []) {
      const list = map.get(ev.season) ?? [];
      list.push({ round: ev.round_number, name: ev.event_name, hasSectors: ev.has_sectors });
      map.set(ev.season, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.round - b.round);
    }
    return map;
  }, [manifest]);

  const maxLapRows = useMemo(
    () => Math.max(1, ...(health?.coverage ?? []).map((c) => c.lap_rows)),
    [health],
  );
  const maxSegRows = useMemo(
    () => Math.max(1, ...(health?.coverage ?? []).map((c) => c.segment_rows)),
    [health],
  );

  const covOption: EChartsOption = useMemo(() => {
    const cov = health?.coverage ?? [];
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 56, right: 18, top: 40, bottom: 28 },
      xAxis: {
        type: "category",
        data: cov.map((c) => String(c.season)),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: [
        { name: "Lap Rows", type: "bar", itemStyle: { color: ct.ink, borderRadius: [5, 5, 0, 0] }, data: cov.map((c) => c.lap_rows) },
        { name: "Sector Splits", type: "bar", itemStyle: { color: ct.accent, borderRadius: [5, 5, 0, 0] }, data: cov.map((c) => c.segment_rows) },
      ],
    };
  }, [health, ct]);

  const covCols = useMemo<ColumnDef<CoverageRow, unknown>[]>(
    () => [
      { header: "Season", accessorKey: "season", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Rounds", accessorKey: "rounds", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Sessions", accessorKey: "sessions", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Results", accessorKey: "results_rows", cell: (c) => <span className="font-mono-tab">{Number(c.getValue()).toLocaleString()}</span> },
      { header: "Laps", accessorKey: "lap_rows", cell: (c) => <span className="font-mono-tab">{Number(c.getValue()).toLocaleString()}</span> },
      { header: "Sectors", accessorKey: "segment_rows", cell: (c) => <span className="font-mono-tab">{Number(c.getValue()).toLocaleString()}</span> },
      {
        header: "LiveTime",
        accessorKey: "has_sectors",
        cell: (c) => (c.getValue() ? <Pill tone="green">Sectors</Pill> : <Pill tone="neutral">Laps Only</Pill>),
      },
    ],
    [],
  );

  const mfCols = useMemo<ColumnDef<ManifestRecordRow, unknown>[]>(
    () => [
      { header: "Yr", accessorKey: "season", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Event", accessorKey: "event_id", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "Sheet", accessorKey: "sheet_type", cell: (c) => <span style={{ color: "var(--sx-ink-2)" }}>{String(c.getValue())}</span> },
      {
        header: "QA",
        accessorKey: "qa_status",
        cell: (c) => {
          const v = String(c.getValue());
          return <Pill tone={v === "ok" ? "green" : v === "warning" || v === "partial" ? "amber" : "red"}>{v}</Pill>;
        },
      },
      { header: "Rows", accessorKey: "record_count", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Notes", accessorKey: "qa_notes", cell: (c) => <span className="inline-block max-w-[260px] truncate align-bottom text-[11.5px]" title={String(c.getValue() || "")} style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue() || "—")}</span> },
      { header: "SHA-256", accessorKey: "content_sha256", cell: (c) => <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue()).slice(0, 12)}</span> },
    ],
    [],
  );

  return (
    <div>
      <PageHeader subtitle="4-season telemetry coverage matrix, SHA-256 provenance, QA checks, and quiet ingestion manifest" />

      {loading || !health ? (
        <SkeletonCard height={420} />
      ) : (
        <div className="space-y-6">
          <EditorialMetrics
            items={[
              { label: "Manifest Sheets", value: health.summary.manifest_sheets, sub: `${health.summary.official_sheets} official` },
              { label: "QA Passing", value: health.summary.ok, sub: "Zero anomalies" },
              { label: "Warnings", value: health.summary.warning, sub: "Review flagged" },
              { label: "Errors", value: health.summary.error, sub: "Retried next sync" },
            ]}
          />

          {/* Visual 4-Season Coverage Matrix Card */}
          <section className="sx-card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="sx-kicker">Coverage Matrix · 2023–2026</div>
                <h2 className="font-display mt-0.5 text-[22px] font-bold" style={{ color: "var(--sx-ink)" }}>
                  Season Data Completeness
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--sx-accent)" }} />
                  Laps + Sectors
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--sx-ink-3)" }} />
                  Laps Only
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--sx-divider-track)" }} />
                  Missing
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {health.coverage.map((c) => {
                const evs = eventsBySeason.get(c.season) ?? [];
                const active = seasonFilter === c.season;
                return (
                  <button
                    key={c.season}
                    type="button"
                    onClick={() => setSeasonFilter((cur) => (cur === c.season ? "ALL" : c.season))}
                    className="flex cursor-pointer flex-col justify-between rounded-[18px] p-4 text-left transition-all"
                    style={{
                      background: "var(--sx-well)",
                      boxShadow: active ? "inset 0 0 0 1.5px var(--sx-ink)" : "none",
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[28px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
                          {c.season}
                        </span>
                        <Pill tone={c.has_sectors ? "green" : "neutral"}>
                          {c.has_sectors ? "LiveTime" : "Laps Only"}
                        </Pill>
                      </div>
                      <div className="mt-1.5 text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                        {c.rounds} rounds · {c.sessions} sessions · {c.results_rows.toLocaleString()} results
                      </div>

                      {/* R1–R17 Round Matrix Dots */}
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {Array.from({ length: 17 }, (_, i) => {
                          const rn = i + 1;
                          const hit = evs.find((e) => e.round === rn);
                          const color = !hit
                            ? "var(--sx-divider-track)"
                            : hit.hasSectors
                              ? "var(--sx-accent)"
                              : "var(--sx-ink-3)";
                          return (
                            <span
                              key={rn}
                              title={
                                hit
                                  ? `R${rn} ${hit.name}: ${hit.hasSectors ? "Laps + Sectors" : "Laps only"}`
                                  : `R${rn}: Not exported`
                              }
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ background: color }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      <div>
                        <div className="mb-1 flex justify-between text-[10.5px]">
                          <span style={{ color: "var(--sx-ink-3)" }}>Lap Rows</span>
                          <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-ink)" }}>
                            {c.lap_rows.toLocaleString()}
                          </span>
                        </div>
                        <TickMeter
                          ratio={c.lap_rows / maxLapRows}
                          ticks={16}
                          height={6}
                          activeColor="var(--sx-meter-active)"
                          label={`${c.season} lap coverage`}
                        />
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-[10.5px]">
                          <span style={{ color: "var(--sx-ink-3)" }}>Sector Splits</span>
                          <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-ink)" }}>
                            {c.segment_rows.toLocaleString()}
                          </span>
                        </div>
                        <TickMeter
                          ratio={c.segment_rows / maxSegRows}
                          ticks={16}
                          height={6}
                          activeColor="var(--sx-accent)"
                          label={`${c.season} sector coverage`}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
            <div>
              <SectionHeading title="Coverage Ledger" />
              <DataTable data={health.coverage} columns={covCols} maxHeight={300} />
            </div>
            <ChartCard title="Laps & Sector Splits by Season" option={covOption} height={280} filename="coverage_by_season" />
          </div>

          {/* Quiet Manifest Inspector Table */}
          <div>
            <SectionHeading
              title="Ingestion Manifest"
              detail={seasonFilter === "ALL" ? "All seasons" : `Filtered to ${seasonFilter}`}
              right={
                <div className="flex flex-wrap items-center gap-2">
                  {seasonFilter !== "ALL" ? (
                    <button
                      type="button"
                      onClick={() => setSeasonFilter("ALL")}
                      className="sx-btn-ghost cursor-pointer px-3 py-1.5 text-[11.5px] font-medium"
                      style={{ color: "var(--sx-ink-2)" }}
                    >
                      Clear {seasonFilter}
                    </button>
                  ) : null}
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="sx-field px-3 py-1.5 text-[12px] font-medium"
                  >
                    {["ALL", "ok", "warning", "partial", "error", "fetch_failed", "parse_failed"].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              }
            />
            <DataTable data={filteredManifest} columns={mfCols} searchable searchPlaceholder="Filter event, sheet, note..." maxHeight={480} />
            <ExportBar rows={filteredManifest as unknown as Record<string, unknown>[]} filenameStem="sxstats_raw_manifest" />
          </div>
        </div>
      )}
    </div>
  );
}
