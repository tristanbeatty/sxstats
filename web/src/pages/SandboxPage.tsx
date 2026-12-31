import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { AlertCircle, RotateCcw } from "lucide-react";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EditorialMetrics,
  EmptyState,
  ExportBar,
  PageHeader,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { oemColorVar, shortLastName } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import {
  getCachedEventTelemetry,
  getCachedSeasonAnalytics,
  getCachedSeasonResults,
  loadEventTelemetry,
  loadSeasonAnalytics,
} from "../data/loader";
import { PRESEASON_SEASON } from "../data/preseason2027";
import type {
  Division,
  EventTelemetryBundle,
  ResultRow,
  SeasonAnalyticsBundle,
  SessionRow,
} from "../data/types";
import {
  SANDBOX_PRESETS,
  buildHistogram,
  buildLapsDataset,
  buildResultsDataset,
  buildSectorsDataset,
  evaluateFormula,
  getFieldsForSource,
  type FormulaOp,
  type SandboxChartType,
  type SandboxGroupBy,
  type SandboxPreset,
  type SandboxRow,
  type SandboxSource,
} from "../domain/sandbox";
import { useAppStore } from "../store/useAppStore";

function pickDivSession(sessions: SessionRow[], division: Division): SessionRow | null {
  if (!sessions.length) return null;
  const sorted = [...sessions].sort((a, b) => a.session_order - b.session_order);
  return (
    sorted.find((s) => s.championship_division === division && s.session_type === "main_event") ??
    sorted.find((s) => s.championship_division === division && s.is_points_paying) ??
    sorted.find((s) => s.race_class === "450" && s.is_points_paying) ??
    sorted[0]
  );
}

const OP_OPTIONS: { id: FormulaOp; label: string }[] = [
  { id: "none", label: "Raw Field" },
  { id: "sub", label: "A - B" },
  { id: "add", label: "A + B" },
  { id: "div", label: "A / B" },
  { id: "pct_leader", label: "% of Leader" },
];

const CHART_OPTIONS: { id: SandboxChartType; label: string }[] = [
  { id: "scatter", label: "Scatter" },
  { id: "bar", label: "Bar" },
  { id: "line", label: "Line" },
  { id: "distribution", label: "Distribution" },
];

export function SandboxPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const [searchParams, setSearchParams] = useSearchParams();

  const paramEvent = searchParams.get("event") ?? "";
  const paramRider = searchParams.get("rider") ?? "";

  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [analytics, setAnalytics] = useState<SeasonAnalyticsBundle | null>(() =>
    getCachedSeasonAnalytics(season),
  );
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(() =>
    paramEvent ? getCachedEventTelemetry(paramEvent) : null,
  );
  const [loadingBase, setLoadingBase] = useState(
    () => !(getCachedSeasonResults(season) && getCachedSeasonAnalytics(season)),
  );
  const [loadingTel, setLoadingTel] = useState(false);

  // Builder state initialized to first practical preset
  const defaultPreset = SANDBOX_PRESETS[0];
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [source, setSource] = useState<SandboxSource>(defaultPreset.source);
  const [aggregateByRider, setAggregateByRider] = useState<boolean>(defaultPreset.aggregateByRider);
  const [eventScope, setEventScope] = useState<string>(paramEvent || "ALL");
  const [selectedOems, setSelectedOems] = useState<string[]>([]);
  const [selectedRiders, setSelectedRiders] = useState<string[]>(() =>
    paramRider ? [paramRider] : [],
  );

  const [op, setOp] = useState<FormulaOp>(defaultPreset.formula.op);
  const [fieldA, setFieldA] = useState<string>(defaultPreset.formula.fieldA);
  const [fieldB, setFieldB] = useState<string>(defaultPreset.formula.fieldB);
  const [metricLabel, setMetricLabel] = useState<string>(defaultPreset.formula.label);
  const [lowerIsBetter, setLowerIsBetter] = useState<boolean>(defaultPreset.formula.lowerIsBetter);

  const [chartType, setChartType] = useState<SandboxChartType>(defaultPreset.chartType);
  const [xField, setXField] = useState<string>(defaultPreset.xField);
  const [groupBy, setGroupBy] = useState<SandboxGroupBy>(defaultPreset.groupBy);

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

  // Load season results + analytics (cached instantaneously)
  useEffect(() => {
    if (season === PRESEASON_SEASON) {
      setLoadingBase(false);
      return;
    }
    let active = true;
    const cRes = getCachedSeasonResults(season);
    const cAn = getCachedSeasonAnalytics(season);
    if (cRes && cAn) {
      setResults(cRes.results);
      setAnalytics(cAn);
      setLoadingBase(false);
    } else {
      setLoadingBase(true);
    }
    Promise.all([loadEffectiveSeasonResults(season), loadSeasonAnalytics(season)])
      .then(([rb, an]) => {
        if (!active) return;
        setResults(rb.results);
        setAnalytics(an);
        setLoadingBase(false);
      })
      .catch(() => active && setLoadingBase(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  // Honor ?event= and ?rider= handoffs even during hash-only navigation while already mounted
  useEffect(() => {
    if (paramEvent && seasonEvents.some((e) => e.event_id === paramEvent)) {
      setEventScope(paramEvent);
    } else if (
      eventScope !== "ALL" &&
      seasonEvents.length &&
      !seasonEvents.some((e) => e.event_id === eventScope)
    ) {
      setEventScope("ALL");
    }
  }, [paramEvent, seasonEvents]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (paramRider) {
      setSelectedRiders([paramRider]);
    }
  }, [paramRider]);

  // Pick effective event for lazy telemetry sources (Laps / Sectors)
  const telemetryEventId = useMemo(() => {
    if (eventScope !== "ALL" && seasonEvents.some((e) => e.event_id === eventScope)) {
      return eventScope;
    }
    const daytona = seasonEvents.find((e) => e.event_name.toLowerCase().includes("daytona"));
    return daytona?.event_id ?? seasonEvents[seasonEvents.length - 1]?.event_id ?? "";
  }, [eventScope, seasonEvents]);

  useEffect(() => {
    if (season === PRESEASON_SEASON || source === "results" || !telemetryEventId) {
      return;
    }
    const cached = getCachedEventTelemetry(telemetryEventId);
    if (cached) {
      setTelemetry(cached);
      setLoadingTel(false);
      return;
    }
    let active = true;
    setLoadingTel(true);
    loadEventTelemetry(telemetryEventId)
      .then((bundle) => {
        if (!active) return;
        setTelemetry(bundle);
        setLoadingTel(false);
      })
      .catch(() => {
        if (!active) return;
        setTelemetry(null);
        setLoadingTel(false);
      });
    return () => {
      active = false;
    };
  }, [season, source, telemetryEventId]);

  const activeSession = useMemo(() => {
    const evSessions = seasonSessions.filter((s) => s.event_id === telemetryEventId);
    return pickDivSession(evSessions, division);
  }, [seasonSessions, telemetryEventId, division]);

  const fields = useMemo(
    () => getFieldsForSource(source, aggregateByRider),
    [source, aggregateByRider],
  );

  // Ensure fieldA/fieldB/xField remain valid when switching source or aggregation
  useEffect(() => {
    const keys = new Set(fields.map((f) => f.key));
    if (!keys.has(fieldA) && fields.length) {
      setFieldA(fields[0].key);
    }
    if (fieldB && !keys.has(fieldB)) {
      setFieldB(fields[1]?.key ?? "");
    }
    const validX = new Set(["rider_name", "oem", "round_number", "segment_label", ...keys]);
    if (!validX.has(xField)) {
      setXField(aggregateByRider ? "rider_name" : fields[0]?.key ?? "rider_name");
    }
  }, [fields, aggregateByRider]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyPreset = useCallback((preset: SandboxPreset) => {
    setActivePresetId(preset.id);
    setSource(preset.source);
    setAggregateByRider(preset.aggregateByRider);
    setOp(preset.formula.op);
    setFieldA(preset.formula.fieldA);
    setFieldB(preset.formula.fieldB);
    setMetricLabel(preset.formula.label);
    setLowerIsBetter(preset.formula.lowerIsBetter);
    setChartType(preset.chartType);
    setXField(preset.xField);
    setGroupBy(preset.groupBy);
  }, []);

  const resetFilters = useCallback(() => {
    setSelectedOems([]);
    setSelectedRiders([]);
    setEventScope("ALL");
    if (searchParams.has("event") || searchParams.has("rider")) {
      setSearchParams({ tool: "sandbox" }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Raw base rows before OEM/Rider filtering
  const rawBase = useMemo<{ rows: SandboxRow[]; segLabels: string[] }>(() => {
    if (source === "results") {
      return {
        rows: buildResultsDataset({
          results,
          sessions: seasonSessions,
          qualRows: analytics?.qual_to_main ?? [],
          events: seasonEvents,
          division,
          eventId: eventScope,
          aggregateByRider,
        }),
        segLabels: [],
      };
    }
    const activeTel = telemetry?.event_id === telemetryEventId ? telemetry : null;
    if (source === "laps") {
      return {
        rows: buildLapsDataset({
          telemetry: activeTel,
          session: activeSession,
          results,
          cleanLapsOnly,
          aggregateByRider,
        }),
        segLabels: [],
      };
    }
    return buildSectorsDataset({
      telemetry: activeTel,
      session: activeSession,
      results,
      cleanLapsOnly,
      aggregateByRider,
    });
  }, [
    source,
    results,
    seasonSessions,
    analytics?.qual_to_main,
    seasonEvents,
    division,
    eventScope,
    aggregateByRider,
    telemetry,
    telemetryEventId,
    activeSession,
    cleanLapsOnly,
  ]);

  const availableOems = useMemo(
    () => Array.from(new Set(rawBase.rows.map((r) => r.oem))).sort(),
    [rawBase.rows],
  );
  const availableRiders = useMemo(() => {
    const map = new Map<string, { id: string; name: string; oem: string }>();
    for (const r of rawBase.rows) {
      if (!map.has(r.rider_id)) {
        map.set(r.rider_id, { id: r.rider_id, name: r.rider_name, oem: r.oem });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [rawBase.rows]);

  const scopedRows = useMemo(
    () =>
      rawBase.rows.filter((r) => {
        if (selectedOems.length && !selectedOems.includes(r.oem)) return false;
        if (selectedRiders.length && !selectedRiders.includes(r.rider_id)) return false;
        return true;
      }),
    [rawBase.rows, selectedOems, selectedRiders],
  );

  // Safe deterministic formula evaluation (zero eval)
  const evaluated = useMemo(
    () =>
      evaluateFormula(scopedRows, {
        op,
        fieldA,
        fieldB,
        label: metricLabel,
        lowerIsBetter,
      }),
    [scopedRows, op, fieldA, fieldB, metricLabel, lowerIsBetter],
  );

  const validMetricRows = useMemo(
    () =>
      evaluated.rows.filter(
        (r) => typeof r.derived_value === "number" && Number.isFinite(r.derived_value),
      ),
    [evaluated.rows],
  );

  const metricStats = useMemo(() => {
    const vals = validMetricRows.map((r) => Number(r.derived_value));
    if (!vals.length) return { count: 0, mean: "—", min: "—", max: "—" };
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      count: vals.length,
      mean: mean.toFixed(2),
      min: Math.min(...vals).toFixed(2),
      max: Math.max(...vals).toFixed(2),
    };
  }, [validMetricRows]);

  const resolveGroupKey = useCallback(
    (row: SandboxRow) => {
      if (groupBy === "division") return row.division || division;
      if (groupBy === "rider") return shortLastName(row.rider_name);
      return row.oem || "Other";
    },
    [groupBy, division],
  );

  const xLabel = useMemo(() => {
    if (xField === "rider_name") return "Rider";
    if (xField === "oem") return "OEM";
    if (xField === "segment_label") return "Sector";
    return fields.find((f) => f.key === xField)?.label ?? xField;
  }, [xField, fields]);

  // Dynamic ECharts option across Scatter / Bar / Line / Distribution
  const chartOption: EChartsOption = useMemo(() => {
    const rows = validMetricRows;
    const isCatX =
      xField === "rider_name" || xField === "oem" || xField === "segment_label";

    if (chartType === "distribution") {
      const bins = buildHistogram(rows.map((r) => Number(r.derived_value)));
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 48, right: 20, top: 24, bottom: 48 },
        xAxis: {
          type: "category",
          data: bins.map((b) => b.label),
          axisLine: { lineStyle: { color: ct.axisLine } },
          axisLabel: { color: ct.ink3, fontSize: 10, rotate: bins.length > 8 ? 24 : 0 },
        },
        yAxis: {
          type: "value",
          name: "Count",
          minInterval: 1,
          nameTextStyle: { color: ct.ink3, fontSize: 10.5 },
          splitLine: { lineStyle: { color: ct.splitLine } },
          axisLabel: { color: ct.ink3, fontSize: 11 },
        },
        series: [
          {
            name: evaluated.metricLabel,
            type: "bar",
            data: bins.map((b) => b.count),
            itemStyle: { color: ct.accent, borderRadius: [5, 5, 0, 0] },
          },
        ],
      };
    }

    if (chartType === "scatter") {
      const groups = new Map<string, SandboxRow[]>();
      for (const r of rows) {
        const g = resolveGroupKey(r);
        const arr = groups.get(g) ?? [];
        arr.push(r);
        groups.set(g, arr);
      }
      const xVals = rows.map((r) => r[xField]);
      const numericX = !isCatX && xVals.some((v) => typeof v === "number");
      return {
        tooltip: {
          trigger: "item",
          formatter: (params: unknown) => {
            const p = params as { data?: { name?: string; xDisp?: string; yVal?: number; grp?: string } };
            const d = p.data;
            if (!d) return "";
            return `${d.name ?? ""}<br/>${d.grp ?? ""}<br/>${xLabel}: ${d.xDisp}<br/>${evaluated.metricLabel}: ${d.yVal}`;
          },
        },
        legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 10.5 } },
        grid: { left: 54, right: 24, top: 58, bottom: 44 },
        xAxis: numericX
          ? {
              type: "value",
              scale: true,
              name: xLabel,
              nameLocation: "middle",
              nameGap: 26,
              nameTextStyle: { color: ct.ink3, fontSize: 11 },
              splitLine: { lineStyle: { color: ct.splitLine } },
              axisLabel: { color: ct.ink3, fontSize: 11 },
            }
          : {
              type: "category",
              data: Array.from(new Set(rows.map((r) => String(r[xField] ?? "")))),
              axisLine: { lineStyle: { color: ct.axisLine } },
              axisLabel: { color: ct.ink3, fontSize: 10.5, rotate: 24 },
            },
        yAxis: {
          type: "value",
          scale: true,
          name: evaluated.metricLabel,
          nameTextStyle: { color: ct.ink3, fontSize: 10.5 },
          splitLine: { lineStyle: { color: ct.splitLine } },
          axisLabel: { color: ct.ink3, fontSize: 11 },
        },
        series: Array.from(groups.entries())
          .slice(0, 12)
          .map(([grp, gRows], idx) => {
            const color =
              groupBy === "oem"
                ? ct.resolveOem(grp)
                : ct.series[idx % ct.series.length];
            return {
              name: grp,
              type: "scatter",
              symbolSize: 11,
              itemStyle: { color, opacity: 0.9 },
              data: gRows
                .filter((r) => !numericX || typeof r[xField] === "number")
                .map((r) => ({
                  value: [numericX ? Number(r[xField]) : String(r[xField] ?? ""), Number(r.derived_value)],
                  name: r.rider_name,
                  xDisp: String(r[xField] ?? "—"),
                  yVal: Number(r.derived_value),
                  grp,
                })),
            };
          }),
      };
    }

    if (chartType === "bar") {
      const sorted = isCatX
        ? [...rows]
            .sort((a, b) =>
              lowerIsBetter
                ? Number(a.derived_value) - Number(b.derived_value)
                : Number(b.derived_value) - Number(a.derived_value),
            )
            .slice(0, 24)
        : [...rows].sort((a, b) => Number(a[xField] ?? 0) - Number(b[xField] ?? 0)).slice(0, 24);
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 54, right: 18, top: 28, bottom: 56 },
        xAxis: {
          type: "category",
          data: sorted.map((r) =>
            xField === "rider_name" ? shortLastName(r.rider_name) : String(r[xField] ?? ""),
          ),
          axisLine: { lineStyle: { color: ct.axisLine } },
          axisLabel: { color: ct.ink3, fontSize: 10.5, rotate: sorted.length > 10 ? 30 : 0 },
        },
        yAxis: {
          type: "value",
          scale: lowerIsBetter,
          splitLine: { lineStyle: { color: ct.splitLine } },
          axisLabel: { color: ct.ink3, fontSize: 11 },
        },
        series: [
          {
            name: evaluated.metricLabel,
            type: "bar",
            data: sorted.map((r, idx) => ({
              value: Number(r.derived_value),
              itemStyle: {
                color:
                  groupBy === "oem"
                    ? ct.resolveOem(r.oem)
                    : ct.series[idx % ct.series.length],
                borderRadius: [5, 5, 0, 0],
              },
            })),
          },
        ],
      };
    }

    // Line chart grouped cleanly by OEM / Division / Rider
    const xCats = Array.from(new Set(rows.map((r) => r[xField])))
      .filter((v) => v !== null && v !== undefined)
      .sort((a, b) =>
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b)),
      );
    const groups = new Map<string, Map<string, number>>();
    for (const r of rows) {
      const g = resolveGroupKey(r);
      const map = groups.get(g) ?? new Map<string, number>();
      const k = String(r[xField] ?? "");
      if (!map.has(k)) map.set(k, Number(r.derived_value));
      groups.set(g, map);
    }
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 10.5 } },
      grid: { left: 50, right: 20, top: 44, bottom: 38 },
      xAxis: {
        type: "category",
        data: xCats.map((v) =>
          xField === "round_number"
            ? `R${v}`
            : xField === "lap_number"
              ? `L${v}`
              : String(v),
        ),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: Array.from(groups.entries())
        .slice(0, 8)
        .map(([grp, m], idx) => {
          const color =
            groupBy === "oem"
              ? ct.resolveOem(grp)
              : ct.series[idx % ct.series.length];
          return {
            name: grp,
            type: "line",
            smooth: 0.25,
            symbolSize: 6,
            lineStyle: { width: 2.2, color },
            itemStyle: { color },
            data: xCats.map((xc) => m.get(String(xc)) ?? null),
          };
        }),
    };
  }, [
    validMetricRows,
    chartType,
    xField,
    xLabel,
    evaluated.metricLabel,
    groupBy,
    lowerIsBetter,
    resolveGroupKey,
    ct,
  ]);

  const tableCols = useMemo<ColumnDef<SandboxRow, unknown>[]>(() => {
    const cols: ColumnDef<SandboxRow, unknown>[] = [
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => (
          <button
            type="button"
            onClick={() => openDrawer({ kind: "rider", riderId: c.row.original.rider_id })}
            className="flex cursor-pointer items-center gap-2 text-left font-semibold hover:underline"
            style={{ color: "var(--sx-ink)" }}
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-[2.5px] shrink-0 rounded-full"
              style={{ background: oemColorVar(c.row.original.oem) }}
            />
            <span className="truncate">{String(c.getValue())}</span>
          </button>
        ),
      },
      { header: "OEM", accessorKey: "oem" },
    ];
    if (!aggregateByRider && source === "results") {
      cols.push({
        header: "Rd",
        accessorKey: "round_number",
        cell: (c) => <span className="font-mono-tab">R{String(c.getValue())}</span>,
      });
    }
    if (!aggregateByRider && (source === "laps" || source === "sectors")) {
      cols.push({
        header: "Lap",
        accessorKey: "lap_number",
        cell: (c) => <span className="font-mono-tab">L{String(c.getValue())}</span>,
      });
    }
    if (source === "sectors") {
      cols.push({ header: "Sector", accessorKey: "segment_label" });
    }
    cols.push({
      header: fields.find((f) => f.key === fieldA)?.label ?? fieldA,
      accessorKey: fieldA,
      cell: (c) => (
        <span className="font-mono-tab" style={{ color: "var(--sx-ink-2)" }}>
          {c.getValue() === null || c.getValue() === undefined ? "—" : String(c.getValue())}
        </span>
      ),
    });
    if ((op === "sub" || op === "add" || op === "div") && fieldB && fieldB !== fieldA) {
      cols.push({
        header: fields.find((f) => f.key === fieldB)?.label ?? fieldB,
        accessorKey: fieldB,
        cell: (c) => (
          <span className="font-mono-tab" style={{ color: "var(--sx-ink-2)" }}>
            {c.getValue() === null || c.getValue() === undefined ? "—" : String(c.getValue())}
          </span>
        ),
      });
    }
    cols.push({
      header: evaluated.metricLabel,
      accessorKey: "derived_value",
      cell: (c) => (
        <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-ink)" }}>
          {c.getValue() === null || c.getValue() === undefined ? "—" : String(c.getValue())}
        </span>
      ),
    });
    return cols;
  }, [aggregateByRider, source, fields, fieldA, fieldB, op, evaluated.metricLabel, openDrawer]);

  const exportRows = useMemo(
    () =>
      evaluated.rows.map((r) => {
        const clean: Record<string, unknown> = {
          rider_name: r.rider_name,
          oem: r.oem,
          division: r.division,
        };
        if (r.event_id) clean.event_id = r.event_id;
        if (r.round_number) clean.round_number = r.round_number;
        if (r.segment_label) clean.segment_label = r.segment_label;
        if (r.lap_number !== undefined) clean.lap_number = r.lap_number;
        clean[fieldA] = r[fieldA] ?? "";
        if ((op === "sub" || op === "add" || op === "div") && fieldB) {
          clean[fieldB] = r[fieldB] ?? "";
        }
        clean[evaluated.metricLabel] = r.derived_value ?? "";
        return clean;
      }),
    [evaluated.rows, evaluated.metricLabel, fieldA, fieldB, op],
  );

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="Stat Studio Sandbox" />;
  }

  const isBinaryOp = op === "sub" || op === "add" || op === "div";
  const isBusy = loadingBase || (source !== "results" && loadingTel);
  const scopeSubtitle =
    source === "results"
      ? eventScope === "ALL"
        ? `Full ${season} ${division} season`
        : `${eventScope} ${division}`
      : `${telemetryEventId || season} ${division} · ${cleanLapsOnly ? "Clean Laps" : "All Laps"}`;

  return (
    <div className="space-y-5">
      <PageHeader
        subtitle="Client-side derived-metric workbench over Results, Laps, and Sector splits (deterministic formulas, zero eval)"
      />

      {/* Preset Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="sx-kicker mr-1">Presets</span>
        {SANDBOX_PRESETS.map((p) => {
          const active = activePresetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              title={p.description}
              className="cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors"
              style={{
                background: active ? "var(--sx-pill-active-bg)" : "var(--sx-surface)",
                color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                boxShadow: "var(--sx-shadow-capsule)",
              }}
            >
              {p.label}
            </button>
          );
        })}
        {(selectedOems.length > 0 || selectedRiders.length > 0 || eventScope !== "ALL") ? (
          <button
            type="button"
            onClick={resetFilters}
            className="sx-btn-ghost ml-auto inline-flex cursor-pointer items-center gap-1 px-3 py-1.5 text-[11px] font-semibold"
          >
            <RotateCcw className="h-3 w-3" />
            Clear Scope
          </button>
        ) : null}
      </div>

      {/* Main Builder + Stage */}
      <div className="grid items-start gap-5 lg:grid-cols-[316px_minmax(0,1fr)]">
        {/* Left Controls Panel */}
        <aside className="sx-card space-y-5 p-5">
          {/* Dataset & Scope */}
          <div className="space-y-3">
            <div className="sx-kicker">1 · Dataset &amp; Scope</div>
            <SegmentedTabs
              tabs={[
                { id: "results", label: "Results" },
                { id: "laps", label: "Laps" },
                { id: "sectors", label: "Sectors" },
              ]}
              value={source}
              onChange={(next) => {
                setActivePresetId("");
                setSource(next);
                const nextFields = getFieldsForSource(next, aggregateByRider);
                const primary = nextFields[0];
                setOp("none");
                setFieldA(primary?.key ?? "");
                setFieldB(nextFields[1]?.key ?? "");
                setMetricLabel(primary?.label ?? "");
                setLowerIsBetter(Boolean(primary?.lowerIsBetter));
              }}
            />

            <label className="block">
              <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                Round Scope
              </span>
              <select
                value={source === "results" ? eventScope : telemetryEventId}
                onChange={(e) => setEventScope(e.target.value)}
                className="sx-field w-full px-3 py-2 text-[12px] font-medium"
              >
                {source === "results" ? <option value="ALL">Full Season ({season})</option> : null}
                {seasonEvents.map((ev) => (
                  <option key={ev.event_id} value={ev.event_id}>
                    R{String(ev.round_number).padStart(2, "0")} · {ev.city_state || ev.event_name}
                  </option>
                ))}
              </select>
            </label>

            <label
              className="flex cursor-pointer items-center gap-2 text-[12px]"
              style={{ color: "var(--sx-ink-2)" }}
            >
              <input
                type="checkbox"
                checked={aggregateByRider}
                onChange={(e) => {
                  setActivePresetId("");
                  setAggregateByRider(e.target.checked);
                }}
                className="sx-checkbox"
              />
              <span>
                {source === "sectors" ? "Aggregate per rider & sector" : "Aggregate per rider"}
              </span>
            </label>

            {/* OEM chips */}
            {availableOems.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                    Filter OEMs
                  </span>
                  {selectedOems.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedOems([])}
                      className="cursor-pointer text-[10.5px] font-medium hover:underline"
                      style={{ color: "var(--sx-accent)" }}
                    >
                      All
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableOems.map((oem) => {
                    const active = selectedOems.includes(oem);
                    return (
                      <button
                        key={oem}
                        type="button"
                        onClick={() =>
                          setSelectedOems((prev) =>
                            prev.includes(oem) ? prev.filter((x) => x !== oem) : [...prev, oem],
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                        style={{
                          background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                          color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-[2px] rounded-full"
                          style={{ background: oemColorVar(oem) }}
                        />
                        {oem}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Rider multi-select chips */}
            {availableRiders.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                    Filter Riders ({selectedRiders.length || "All"})
                  </span>
                  <div className="flex items-center gap-2 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setSelectedRiders(availableRiders.slice(0, 5).map((r) => r.id))}
                      className="cursor-pointer font-medium hover:underline"
                      style={{ color: "var(--sx-ink-2)" }}
                    >
                      Top 5
                    </button>
                    {selectedRiders.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelectedRiders([])}
                        className="cursor-pointer font-medium hover:underline"
                        style={{ color: "var(--sx-accent)" }}
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="flex max-h-[118px] flex-wrap gap-1 overflow-y-auto pr-1">
                  {availableRiders.map((r) => {
                    const active = selectedRiders.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          setSelectedRiders((prev) =>
                            prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                          )
                        }
                        className="cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                        style={{
                          background: active ? "var(--sx-accent-bg)" : "var(--sx-well)",
                          color: active ? "var(--sx-accent)" : "var(--sx-ink-2)",
                        }}
                      >
                        {shortLastName(r.name)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* Derived Formula Builder */}
          <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--sx-divider-soft)" }}>
            <div className="sx-kicker">2 · Derived Formula</div>
            <div className="flex flex-wrap gap-1.5">
              {OP_OPTIONS.map((opt) => {
                const active = op === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setActivePresetId("");
                      setOp(opt.id);
                    }}
                    className="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                      color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                Operand A
              </span>
              <select
                value={fieldA}
                onChange={(e) => {
                  setActivePresetId("");
                  setFieldA(e.target.value);
                  const found = fields.find((f) => f.key === e.target.value);
                  if (op === "none" && found) setMetricLabel(found.label);
                  if (found?.lowerIsBetter !== undefined) setLowerIsBetter(found.lowerIsBetter);
                }}
                className="sx-field w-full px-3 py-1.5 text-[12px]"
              >
                {fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            {isBinaryOp ? (
              <label className="block">
                <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  Operand B
                </span>
                <select
                  value={fieldB}
                  onChange={(e) => {
                    setActivePresetId("");
                    setFieldB(e.target.value);
                  }}
                  className="sx-field w-full px-3 py-1.5 text-[12px]"
                >
                  <option value="">Select field...</option>
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {op === "pct_leader" ? (
              <label
                className="flex cursor-pointer items-center gap-2 text-[11.5px]"
                style={{ color: "var(--sx-ink-2)" }}
              >
                <input
                  type="checkbox"
                  checked={lowerIsBetter}
                  onChange={(e) => setLowerIsBetter(e.target.checked)}
                  className="sx-checkbox"
                />
                <span>Lower is better (times / positions)</span>
              </label>
            ) : null}

            <label className="block">
              <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                Metric Label
              </span>
              <input
                value={metricLabel}
                onChange={(e) => setMetricLabel(e.target.value)}
                placeholder="Custom metric name..."
                className="sx-field w-full px-3 py-1.5 text-[12px]"
              />
            </label>
          </div>

          {/* Chart Mapping */}
          <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--sx-divider-soft)" }}>
            <div className="sx-kicker">3 · Chart Mapping</div>
            <div className="grid grid-cols-2 gap-1.5">
              {CHART_OPTIONS.map((c) => {
                const active = chartType === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActivePresetId("");
                      setChartType(c.id);
                    }}
                    className="cursor-pointer rounded-full px-2.5 py-1.5 text-[11.5px] font-semibold"
                    style={{
                      background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                      color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            {chartType !== "distribution" ? (
              <label className="block">
                <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  X-Axis
                </span>
                <select
                  value={xField}
                  onChange={(e) => {
                    setActivePresetId("");
                    setXField(e.target.value);
                  }}
                  className="sx-field w-full px-3 py-1.5 text-[12px]"
                >
                  <option value="rider_name">Rider</option>
                  <option value="oem">OEM</option>
                  {source === "sectors" ? <option value="segment_label">Sector</option> : null}
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="block">
              <span className="mb-1 block text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                Group / Color
              </span>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as SandboxGroupBy)}
                className="sx-field w-full px-3 py-1.5 text-[12px]"
              >
                <option value="oem">OEM</option>
                <option value="division">Division</option>
                <option value="rider">Rider</option>
              </select>
            </label>
          </div>
        </aside>

        {/* Right Stage: Stats + Chart + Preview Table */}
        <div className="min-w-0 space-y-5">
          <EditorialMetrics
            items={[
              { label: "Computed Rows", value: metricStats.count, sub: scopeSubtitle },
              { label: "Mean", value: metricStats.mean, sub: evaluated.metricLabel },
              { label: "Min", value: metricStats.min },
              { label: "Max", value: metricStats.max },
            ]}
          />

          {evaluated.validationError ? (
            <div
              className="flex items-center gap-2.5 rounded-[16px] px-4 py-3 text-[12.5px]"
              style={{ background: "var(--sx-amber-bg)", color: "var(--sx-amber)" }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{evaluated.validationError}</span>
            </div>
          ) : evaluated.skippedDivZero > 0 || evaluated.skippedMissing > 0 ? (
            <div
              className="flex flex-wrap items-center gap-3 rounded-[14px] px-4 py-2 text-[11.5px]"
              style={{ background: "var(--sx-well)", color: "var(--sx-ink-2)" }}
            >
              {evaluated.skippedDivZero > 0 ? (
                <span>Skipped {evaluated.skippedDivZero} row(s) due to zero divisor.</span>
              ) : null}
              {evaluated.skippedMissing > 0 ? (
                <span>{evaluated.skippedMissing} row(s) missing operand values.</span>
              ) : null}
            </div>
          ) : null}

          {isBusy ? (
            <SkeletonCard height={380} />
          ) : rawBase.rows.length === 0 ? (
            <EmptyState
              title={source === "sectors" ? "No sector splits for this round" : "No rows in this scope"}
              body={
                source === "sectors"
                  ? "Official S1–S8 LiveTime splits are available starting with 2025 standard main events. Try Daytona 2026 or switch to Laps / Results."
                  : "Pick another round, division, or clear your filters."
              }
            />
          ) : validMetricRows.length === 0 ? (
            <EmptyState
              title="No plottable metric values"
              body="Adjust the formula operands or clear active filters to generate valid numeric points."
            />
          ) : (
            <ChartCard
              title={`${evaluated.metricLabel} (${chartType.toUpperCase()})`}
              subtitle={
                chartType === "distribution"
                  ? `Histogram distribution across ${validMetricRows.length} rows · ${scopeSubtitle}`
                  : `${xLabel} vs ${evaluated.metricLabel} · grouped by ${groupBy.toUpperCase()} · ${scopeSubtitle}`
              }
              option={chartOption}
              height={370}
              filename={`sandbox_${season}_${source}_${chartType}`}
            />
          )}

          <div>
            <DataTable
              data={evaluated.rows}
              columns={tableCols}
              searchable
              searchPlaceholder="Filter computed preview..."
              maxHeight={380}
            />
            <ExportBar
              rows={exportRows}
              filenameStem={`sandbox_${season}_${division}_${source}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
