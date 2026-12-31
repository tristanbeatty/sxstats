import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import { TickMeter } from "../components/identity/TickMeter";
import { oemColorVar, shortLastName } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { getCachedEventTelemetry, getCachedSeasonResults, loadEventTelemetry } from "../data/loader";
import type { Division, EventTelemetryBundle, ResultRow, SessionRow } from "../data/types";
import {
  computeConsistency,
  computeFieldMedianByLap,
  computeIdealLaps,
  tagOutlierLaps,
  type ConsistencyRow,
  type IdealLapRow,
} from "../domain/telemetry";
import { formatMs } from "../domain/timing";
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

export function TelemetryPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const outlierFactor = useAppStore((s) => s.outlierFactor);
  const setOutlierFactor = useAppStore((s) => s.setOutlierFactor);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const [searchParams] = useSearchParams();
  const paramEvent = searchParams.get("event") ?? "";
  const paramRider = searchParams.get("rider") ?? "";

  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [eventId, setEventId] = useState(() => paramEvent);
  const [sessionId, setSessionId] = useState("");
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(null);
  const [loadingTel, setLoadingTel] = useState(false);
  const [tab, setTab] = useState<"pace" | "consistency" | "sectors" | "ideal">("pace");
  const [selectedRiders, setSelectedRiders] = useState<string[]>([]);
  const [drillSectorIdx, setDrillSectorIdx] = useState<number>(1);

  const seasonEvents = useMemo(
    () =>
      effectiveEvents
        .filter((e) => e.season === season)
        .sort((a, b) => a.round_number - b.round_number),
    [effectiveEvents, season],
  );

  useEffect(() => {
    let active = true;
    loadEffectiveSeasonResults(season)
      .then((rb) => active && setResults(rb.results))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  useEffect(() => {
    if (!seasonEvents.length) return;
    if (paramEvent && seasonEvents.some((e) => e.event_id === paramEvent) && eventId !== paramEvent) {
      setEventId(paramEvent);
      return;
    }
    if (!seasonEvents.some((e) => e.event_id === eventId)) {
      const daytona = seasonEvents.find((e) => e.event_name.toLowerCase().includes("daytona"));
      setEventId(daytona?.event_id ?? seasonEvents[0].event_id);
    }
  }, [seasonEvents, eventId, paramEvent]);

  useEffect(() => {
    if (!eventId) return;
    const cached = getCachedEventTelemetry(eventId);
    if (cached) {
      setTelemetry(cached);
      setLoadingTel(false);
      return;
    }
    let active = true;
    setLoadingTel(true);
    loadEventTelemetry(eventId)
      .then((t) => {
        if (!active) return;
        setTelemetry(t);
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
  }, [eventId]);

  const evSessions = useMemo(
    () =>
      (overview?.sessions ?? [])
        .filter((s) => s.event_id === eventId)
        .sort((a, b) => a.session_order - b.session_order),
    [overview, eventId],
  );

  useEffect(() => {
    if (!evSessions.length) return;
    const preferred = pickDivSession(evSessions, division);
    if (
      !evSessions.some((s) => s.session_id === sessionId) ||
      (preferred &&
        evSessions.find((s) => s.session_id === sessionId)?.championship_division !== division &&
        preferred.championship_division === division)
    ) {
      setSessionId(preferred?.session_id ?? evSessions[0].session_id);
    }
  }, [evSessions, division]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessRow = evSessions.find((s) => s.session_id === sessionId) ?? null;

  const sessRes = useMemo(
    () =>
      results
        .filter((r) => r.session_id === sessionId)
        .sort((a, b) => a.position - b.position),
    [results, sessionId],
  );
  const resById = useMemo(() => new Map(sessRes.map((r) => [r.rider_id, r])), [sessRes]);
  const nameMap = useMemo(
    () => new Map(sessRes.map((r) => [r.rider_id, r.rider_name])),
    [sessRes],
  );

  useEffect(() => {
    if (sessRes.length) {
      if (paramRider && sessRes.some((r) => r.rider_id === paramRider)) {
        const others = sessRes
          .filter((r) => r.rider_id !== paramRider)
          .slice(0, 2)
          .map((r) => r.rider_id);
        setSelectedRiders([paramRider, ...others]);
      } else {
        setSelectedRiders(sessRes.slice(0, 3).map((r) => r.rider_id));
      }
    }
  }, [sessionId, sessRes.length, paramRider]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessTel = telemetry?.sessions[sessionId];
  const taggedLaps = useMemo(
    () => (sessTel ? tagOutlierLaps(sessTel.laps, outlierFactor) : []),
    [sessTel, outlierFactor],
  );

  const consistency = useMemo(
    () => computeConsistency(taggedLaps, cleanLapsOnly),
    [taggedLaps, cleanLapsOnly],
  );
  const idealLaps = useMemo(
    () => (sessTel ? computeIdealLaps(taggedLaps, sessTel.segments, cleanLapsOnly) : []),
    [sessTel, taggedLaps, cleanLapsOnly],
  );

  const segLabels = useMemo(() => {
    if (!sessTel || !sessTel.segments.length) return [];
    return sessTel.seg_labels.length
      ? sessTel.seg_labels
      : Array.from(new Set(sessTel.segments.map((s) => s[2])))
          .sort((a, b) => a - b)
          .map((i) => `S${i}`);
  }, [sessTel]);

  useEffect(() => {
    if (drillSectorIdx > segLabels.length && segLabels.length > 0) {
      setDrillSectorIdx(1);
    }
  }, [segLabels.length, drillSectorIdx]);

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  const paceOption: EChartsOption = useMemo(() => {
    const valid = taggedLaps.filter(
      ([, , ms, , isOut]) => ms !== null && ms > 0 && (!cleanLapsOnly || isOut === 0),
    );
    const lapNums = Array.from(new Set(valid.map((l) => l[1]))).sort((a, b) => a - b);
    const median = computeFieldMedianByLap(taggedLaps, cleanLapsOnly);
    const medMap = new Map(median.map((m) => [m.lap, Number((m.medianMs / 1000).toFixed(3))]));

    return {
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 48, right: 18, top: 44, bottom: 28 },
      xAxis: {
        type: "category",
        data: lapNums.map((l) => `L${l}`),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11, formatter: (v: number) => `${v.toFixed(1)}s` },
      },
      series: [
        ...selectedRiders.map((rid, idx) => {
          const rMap = new Map(
            valid
              .filter((l) => l[0] === rid)
              .map((l) => [l[1], Number(((l[2] ?? 0) / 1000).toFixed(3))]),
          );
          const color = ct.resolveOem(resById.get(rid)?.oem);
          return {
            name: nameMap.get(rid) ?? rid,
            type: "line" as const,
            smooth: 0.22,
            symbolSize: 5,
            lineStyle: { width: idx === 0 ? 2.5 : 2, color },
            itemStyle: { color },
            data: lapNums.map((ln) => rMap.get(ln) ?? null),
          };
        }),
        {
          name: "Field Median",
          type: "line" as const,
          symbol: "none",
          lineStyle: { width: 1.5, type: "dashed", color: ct.ink3 },
          data: lapNums.map((ln) => medMap.get(ln) ?? null),
        },
      ],
    };
  }, [taggedLaps, cleanLapsOnly, selectedRiders, nameMap, resById, ct]);

  // Consistency IQR vs Degradation Slope scatter with labeled quadrant callouts
  const degOption: EChartsOption = useMemo(() => {
    const iqrs = consistency.map((c) => c.iqr_ms).sort((a, b) => a - b);
    const slopes = consistency.map((c) => c.degradation_ms_per_lap).sort((a, b) => a - b);
    const medIqr = iqrs.length ? iqrs[Math.floor(iqrs.length / 2)] : 500;
    const medSlope = slopes.length ? slopes[Math.floor(slopes.length / 2)] : 0;
    const minX = iqrs.length ? Math.max(0, Math.floor(iqrs[0] * 0.88)) : 0;
    const maxX = iqrs.length ? Math.ceil(iqrs[iqrs.length - 1] * 1.08) : 1200;
    const minY = slopes.length ? Math.floor(slopes[0] - 40) : -120;
    const maxY = slopes.length ? Math.ceil(slopes[slopes.length - 1] + 40) : 200;

    return {
      tooltip: {
        trigger: "item",
        formatter: (p: unknown) => {
          const d = (p as { data: { name: string; value: number[] } }).data;
          if (!d?.value) return "";
          return `<strong>${d.name}</strong><br/>IQR: ${d.value[0]} ms<br/>Slope: ${d.value[1]} ms/lap`;
        },
      },
      grid: { left: 58, right: 24, top: 32, bottom: 48 },
      xAxis: {
        name: "IQR Consistency (ms)  —  lower is steadier",
        nameLocation: "middle",
        nameGap: 30,
        min: minX,
        max: maxX,
        nameTextStyle: { color: ct.ink3, fontSize: 11 },
        axisLine: { lineStyle: { color: ct.axisLine } },
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        name: "Slope (ms/L)",
        min: minY,
        max: maxY,
        nameTextStyle: { color: ct.ink3, fontSize: 11 },
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      series: [
        {
          type: "scatter",
          symbolSize: 13,
          labelLayout: { hideOverlap: true },
          label: {
            show: true,
            position: "top",
            distance: 5,
            color: ct.ink2,
            fontSize: 10,
            formatter: (p: unknown) => {
              const nm = (p as { data: { name: string } }).data?.name ?? "";
              return shortLastName(nm);
            },
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: ct.axisLine, width: 1.2 },
            label: { show: false },
            data: [{ xAxis: medIqr }, { yAxis: medSlope }],
          },
          markArea: {
            silent: true,
            itemStyle: { color: "transparent" },
            label: {
              color: ct.ink3,
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: 1,
            },
            data: [
              [
                {
                  name: "STEADY · FADING",
                  xAxis: minX,
                  yAxis: medSlope,
                  label: { position: "insideTopLeft", distance: 10 },
                },
                { xAxis: medIqr, yAxis: maxY },
              ],
              [
                {
                  name: "ERRATIC · FADING",
                  xAxis: medIqr,
                  yAxis: medSlope,
                  label: { position: "insideTopRight", distance: 10 },
                },
                { xAxis: maxX, yAxis: maxY },
              ],
              [
                {
                  name: "CONSISTENT · STRONG",
                  xAxis: minX,
                  yAxis: minY,
                  label: { position: "insideBottomLeft", distance: 10 },
                },
                { xAxis: medIqr, yAxis: medSlope },
              ],
              [
                {
                  name: "WILD · LATE PACE",
                  xAxis: medIqr,
                  yAxis: minY,
                  label: { position: "insideBottomRight", distance: 10 },
                },
                { xAxis: maxX, yAxis: medSlope },
              ],
            ],
          },
          data: consistency.map((c) => {
            const oem = resById.get(c.rider_id)?.oem;
            return {
              name: nameMap.get(c.rider_id) ?? c.rider_id,
              riderId: c.rider_id,
              value: [c.iqr_ms, c.degradation_ms_per_lap],
              itemStyle: { color: ct.resolveOem(oem), opacity: 0.9 },
            };
          }),
        },
      ],
    };
  }, [consistency, nameMap, resById, ct]);

  const sectorStats = useMemo(() => {
    if (!sessTel || !sessTel.segments.length) return null;
    const validKey = new Set<string>();
    for (const [rid, lap, ms, , isOut] of taggedLaps) {
      if (ms !== null && ms > 0 && (!cleanLapsOnly || isOut === 0)) {
        validKey.add(`${rid}::${lap}`);
      }
    }
    const sums = new Map<string, { sum: number; cnt: number; best: number; bestLap: number }>();
    for (const [rawRid, lap, segIdx, segMs] of sessTel.segments) {
      const rid = rawRid.replace(/-holeshot$/, "");
      if (segMs === null || segMs <= 0 || !validKey.has(`${rid}::${lap}`)) continue;
      const k = `${rid}::${segIdx}`;
      const cur = sums.get(k) ?? { sum: 0, cnt: 0, best: segMs, bestLap: lap };
      cur.sum += segMs;
      cur.cnt += 1;
      if (segMs < cur.best) {
        cur.best = segMs;
        cur.bestLap = lap;
      }
      sums.set(k, cur);
    }
    const bestBySeg = new Map<number, number>();
    for (const [k, v] of sums.entries()) {
      const segIdx = Number(k.split("::")[1]);
      const avg = v.sum / v.cnt;
      const prev = bestBySeg.get(segIdx);
      if (prev === undefined || avg < prev) bestBySeg.set(segIdx, avg);
    }
    return { sums, bestBySeg };
  }, [sessTel, taggedLaps, cleanLapsOnly]);

  const sectorOption: EChartsOption = useMemo(() => {
    if (!sectorStats || !segLabels.length) return {};
    const { sums, bestBySeg } = sectorStats;
    const ridersShown = sessRes.slice(0, 12).map((r) => r.rider_id);
    const heatData: [number, number, number][] = [];
    let maxDelta = 0.2;
    ridersShown.forEach((rid, yIdx) => {
      segLabels.forEach((_, xIdx) => {
        const segIdx = xIdx + 1;
        const hit = sums.get(`${rid}::${segIdx}`);
        const best = bestBySeg.get(segIdx);
        if (hit && best !== undefined) {
          const delta = Number(((hit.sum / hit.cnt - best) / 1000).toFixed(3));
          if (delta > maxDelta) maxDelta = delta;
          heatData.push([xIdx, yIdx, delta]);
        }
      });
    });

    return {
      tooltip: {
        position: "top",
        formatter: (p: unknown) => {
          const d = (p as { data: [number, number, number] }).data;
          return `${nameMap.get(ridersShown[d[1]]) ?? ridersShown[d[1]]} · ${segLabels[d[0]]}: +${d[2].toFixed(3)}s`;
        },
      },
      grid: { left: 136, right: 20, top: 20, bottom: 52 },
      xAxis: { type: "category", data: segLabels, axisLabel: { color: ct.ink3, fontSize: 11 } },
      yAxis: {
        type: "category",
        data: ridersShown.map((rid) => nameMap.get(rid) ?? rid),
        inverse: true,
        axisLabel: { color: ct.ink, fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: Number(maxDelta.toFixed(2)),
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 4,
        textStyle: { color: ct.ink3, fontSize: 10 },
        inRange: { color: ct.heat },
      },
      series: [
        {
          type: "heatmap",
          data: heatData,
          label: {
            show: true,
            color: ct.heatInk,
            fontSize: 10,
            formatter: (p) => Number((p.data as number[])[2]).toFixed(3),
          },
        },
      ],
    };
  }, [sectorStats, segLabels, sessRes, nameMap, ct]);

  const drillRows = useMemo(() => {
    if (!sectorStats) return [];
    const { sums, bestBySeg } = sectorStats;
    const leaderAvg = bestBySeg.get(drillSectorIdx) ?? 0;
    const list: {
      riderId: string;
      name: string;
      bikeNumber: string;
      oem: string;
      avgMs: number;
      bestMs: number;
      bestLap: number;
      laps: number;
      deltaMs: number;
    }[] = [];
    for (const r of sessRes) {
      const hit = sums.get(`${r.rider_id}::${drillSectorIdx}`);
      if (!hit) continue;
      const avgMs = hit.sum / hit.cnt;
      list.push({
        riderId: r.rider_id,
        name: r.rider_name,
        bikeNumber: r.bike_number || String(r.position),
        oem: r.oem,
        avgMs,
        bestMs: hit.best,
        bestLap: hit.bestLap,
        laps: hit.cnt,
        deltaMs: Math.max(0, avgMs - leaderAvg),
      });
    }
    return list.sort((a, b) => a.avgMs - b.avgMs).slice(0, 8);
  }, [sectorStats, sessRes, drillSectorIdx]);

  const drillFastestSingle = useMemo(() => {
    if (!drillRows.length) return null;
    return [...drillRows].sort((a, b) => a.bestMs - b.bestMs)[0];
  }, [drillRows]);

  const consCols = useMemo<ColumnDef<ConsistencyRow, unknown>[]>(
    () => [
      {
        header: "Rider",
        accessorFn: (r) => nameMap.get(r.rider_id) ?? r.rider_id,
        cell: (c) => {
          const r = resById.get(c.row.original.rider_id);
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(c.row.original.rider_id)}
              className="flex cursor-pointer items-center gap-2 text-left hover:underline"
            >
              <NumberPlate
                number={r?.bike_number ?? "—"}
                oem={r?.oem}
                division={sessRow?.championship_division ?? division}
                size="xs"
              />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      { header: "Laps", accessorKey: "valid_laps", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Best", accessorKey: "best_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number)}</span> },
      { header: "Median", accessorKey: "median_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number)}</span> },
      { header: "IQR", accessorKey: "iqr_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number, false)}</span> },
      { header: "Std", accessorKey: "std_ms", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-2)" }}>{formatMs(c.getValue() as number, false)}</span> },
      { header: "CV %", accessorKey: "cv_pct", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}%</span> },
      {
        header: "Slope (ms/L)",
        accessorKey: "degradation_ms_per_lap",
        cell: (c) => {
          const v = Number(c.getValue());
          return (
            <span
              className="font-mono-tab font-semibold"
              style={{ color: v <= 0 ? "var(--sx-green)" : "var(--sx-ink-2)" }}
            >
              {v > 0 ? `+${v}` : String(v)}
            </span>
          );
        },
      },
    ],
    [nameMap, resById, sessRow?.championship_division, division, handleInspectRider],
  );

  const idealCols = useMemo<ColumnDef<IdealLapRow, unknown>[]>(
    () => [
      {
        header: "Rider",
        accessorFn: (r) => nameMap.get(r.rider_id) ?? r.rider_id,
        cell: (c) => {
          const r = resById.get(c.row.original.rider_id);
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(c.row.original.rider_id)}
              className="flex cursor-pointer items-center gap-2 text-left hover:underline"
            >
              <NumberPlate
                number={r?.bike_number ?? "—"}
                oem={r?.oem}
                division={sessRow?.championship_division ?? division}
                size="xs"
              />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      { header: "Actual Best", accessorKey: "actual_best_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number)}</span> },
      { header: "Ideal Lap", accessorKey: "ideal_lap_ms", cell: (c) => <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-green)" }}>{formatMs(c.getValue() as number)}</span> },
      { header: "Potential Gain", accessorKey: "potential_gain_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number, false)}</span> },
      { header: "Sectors", accessorKey: "segments_covered", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
    ],
    [nameMap, resById, sessRow?.championship_division, division, handleInspectRider],
  );

  const toggleRider = (rid: string) => {
    setSelectedRiders((cur) =>
      cur.includes(rid) ? cur.filter((x) => x !== rid) : [...cur, rid],
    );
  };

  const applyPreset = (mode: "top3" | "duel" | "top5" | "clear") => {
    if (mode === "top3") setSelectedRiders(sessRes.slice(0, 3).map((r) => r.rider_id));
    if (mode === "duel") setSelectedRiders(sessRes.slice(0, 2).map((r) => r.rider_id));
    if (mode === "top5") setSelectedRiders(sessRes.slice(0, 5).map((r) => r.rider_id));
    if (mode === "clear") setSelectedRiders([]);
  };

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 Lap Telemetry" />;
  }

  return (
    <div>
      <PageHeader
        subtitle={
          segLabels.length
            ? `Per-round lap pace, consistency quadrants, degradation slope, and ${segLabels.length}-loop LiveTime sector drill-in`
            : "Per-round lap pace, consistency quadrants, degradation slope, and ideal-lap analysis"
        }
      />

      <div className="sx-card mb-5 grid gap-4 p-5 sm:grid-cols-3">
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Event</span>
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
          >
            {seasonEvents.map((e) => (
              <option key={e.event_id} value={e.event_id}>
                R{String(e.round_number).padStart(2, "0")} · {e.event_name.replace(/^\d{4}\s+/, "")}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Session</span>
          <select
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
          >
            {evSessions.map((s) => (
              <option key={s.session_id} value={s.session_id}>
                {s.session_name} ({s.championship_division})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col justify-center gap-2.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="sx-kicker">Outlier Cutoff</span>
            <strong
              className="font-mono-tab text-[12.5px] font-semibold"
              style={{ color: "var(--sx-ink)" }}
            >
              {outlierFactor.toFixed(2)}× median
            </strong>
          </span>
          <input
            type="range"
            min={1.15}
            max={2.0}
            step={0.05}
            value={outlierFactor}
            onChange={(e) => setOutlierFactor(Number(e.target.value))}
            className="sx-slider"
          />
        </label>
      </div>

      {loadingTel ? (
        <SkeletonCard height={400} />
      ) : !sessTel || !taggedLaps.length ? (
        <EmptyState
          title="No telemetry slice available"
          body="Run `python scripts/run_ingest.py --mode export-web --sync-web-public` to generate per-round telemetry JSONs."
        />
      ) : (
        <>
          {/* Quick compare presets + NumberPlate rider chips with thin OEM stripes */}
          <div className="sx-card mb-5 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="sx-kicker">Compare Riders</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "top3" as const, label: "Top 3" },
                  { id: "duel" as const, label: "Leader vs P2" },
                  { id: "top5" as const, label: "Top 5" },
                  { id: "clear" as const, label: "Clear" },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="sx-btn-ghost cursor-pointer px-3 py-1 text-[11px] font-semibold"
                    style={{ color: "var(--sx-ink-2)" }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {sessRes.slice(0, 12).map((r) => {
                const active = selectedRiders.includes(r.rider_id);
                return (
                  <button
                    key={r.rider_id}
                    type="button"
                    onClick={() => toggleRider(r.rider_id)}
                    aria-pressed={active}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full py-1 pl-1.5 pr-3 text-[11.5px] font-semibold"
                    style={{
                      background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                      color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                      boxShadow: active ? "var(--sx-shadow-capsule)" : "none",
                    }}
                  >
                    <NumberPlate
                      number={r.bike_number || r.position}
                      oem={r.oem}
                      division={sessRow?.championship_division ?? division}
                      size="xs"
                    />
                    <span
                      aria-hidden="true"
                      className="h-3 w-[2.5px] rounded-full"
                      style={{ background: oemColorVar(r.oem) }}
                    />
                    <span className="font-mono-tab opacity-75">P{r.position}</span>
                    <span>{shortLastName(r.rider_name)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <SegmentedTabs
            tabs={[
              { id: "pace", label: "Lap Pace" },
              { id: "consistency", label: "Consistency & Slope" },
              { id: "sectors", label: "Sector Heatmap" },
              { id: "ideal", label: "Ideal Lap" },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === "pace" ? (
            <ChartCard
              title="Lap-by-Lap Pace"
              subtitle={cleanLapsOnly ? "Lap 1 and crash outliers excluded" : "All recorded laps"}
              option={paceOption}
              height={380}
              filename={`laps_${sessionId}`}
            />
          ) : tab === "consistency" ? (
            <div className="space-y-5">
              <ChartCard
                title="Consistency (IQR) vs. Degradation Slope"
                subtitle="Quadrant guides mark median IQR and median slope — bottom-left represents repeatable late-race speed"
                option={degOption}
                height={360}
                filename={`consistency_${sessionId}`}
              />
              <DataTable data={consistency} columns={consCols} maxHeight={420} />
            </div>
          ) : tab === "sectors" ? (
            sessTel.segments.length ? (
              <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
                <ChartCard
                  title="Average Sector Delta vs. Fastest Rider (s)"
                  subtitle="0.000 marks fastest average split in that loop"
                  option={sectorOption}
                  height={440}
                  filename={`sectors_${sessionId}`}
                />
                {/* Clean Sector Drill-In Panel */}
                <section className="sx-card flex flex-col justify-between p-5">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="sx-kicker">Sector Drill-In</div>
                        <h3
                          className="font-display mt-0.5 text-[22px] font-bold tracking-[-0.01em]"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          Loop {segLabels[drillSectorIdx - 1] ?? `S${drillSectorIdx}`}
                        </h3>
                      </div>
                      <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                        {cleanLapsOnly ? "Clean laps avg" : "All laps avg"}
                      </span>
                    </div>

                    <div className="mb-4 flex flex-wrap gap-1.5">
                      {segLabels.map((lbl, idx) => {
                        const sIdx = idx + 1;
                        const active = sIdx === drillSectorIdx;
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => setDrillSectorIdx(sIdx)}
                            className="font-mono-tab cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                            style={{
                              background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                              color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                            }}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>

                    {drillFastestSingle ? (
                      <button
                        type="button"
                        onClick={() => handleInspectRider(drillFastestSingle.riderId)}
                        className="mb-4 flex w-full cursor-pointer items-center justify-between gap-3 rounded-[16px] p-3.5 text-left transition-colors hover:opacity-90"
                        style={{ background: "var(--sx-well)" }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <NumberPlate
                            number={drillFastestSingle.bikeNumber}
                            oem={drillFastestSingle.oem}
                            division={sessRow?.championship_division ?? division}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="sx-kicker">Fastest Single Split</div>
                            <div
                              className="truncate text-[13.5px] font-semibold"
                              style={{ color: "var(--sx-ink)" }}
                            >
                              {drillFastestSingle.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                              <OemBadge oem={drillFastestSingle.oem} />
                              <span>Lap {drillFastestSingle.bestLap}</span>
                            </div>
                          </div>
                        </div>
                        <span
                          className="font-display font-mono-tab text-[26px] font-bold"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {(drillFastestSingle.bestMs / 1000).toFixed(2)}s
                        </span>
                      </button>
                    ) : null}

                    <div className="space-y-2">
                      {drillRows.map((row, idx) => {
                        const maxDelta = Math.max(0.25, (drillRows[drillRows.length - 1]?.deltaMs ?? 250) / 1000);
                        const ratio = Math.max(0.18, 1 - row.deltaMs / 1000 / (maxDelta * 1.25));
                        return (
                          <button
                            key={row.riderId}
                            type="button"
                            onClick={() => handleInspectRider(row.riderId)}
                            className="block w-full cursor-pointer rounded-[12px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className="font-mono-tab w-4 text-[11px] font-semibold"
                                  style={{ color: "var(--sx-ink-3)" }}
                                >
                                  {idx + 1}
                                </span>
                                <NumberPlate
                                  number={row.bikeNumber}
                                  oem={row.oem}
                                  division={sessRow?.championship_division ?? division}
                                  size="xs"
                                />
                                <span
                                  className="truncate text-[12.5px] font-semibold"
                                  style={{ color: "var(--sx-ink)" }}
                                >
                                  {row.name}
                                </span>
                              </div>
                              <div className="shrink-0 text-right">
                                <div
                                  className="font-mono-tab text-[12px] font-semibold"
                                  style={{ color: "var(--sx-ink)" }}
                                >
                                  {(row.avgMs / 1000).toFixed(2)}s
                                </div>
                                <div className="font-mono-tab text-[10px]" style={{ color: "var(--sx-ink-3)" }}>
                                  {idx === 0 ? "LEAD" : `+${(row.deltaMs / 1000).toFixed(3)}s`}
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5 pl-6">
                              <TickMeter
                                ratio={ratio}
                                ticks={22}
                                height={7}
                                activeColor={idx === 0 ? "var(--sx-meter-active)" : oemColorVar(row.oem)}
                                label={`${row.name} ${segLabels[drillSectorIdx - 1]} pace`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            ) : (
              <EmptyState
                title="No sector splits for this session"
                body="Official LiveTime S1–S8 loops are published for 2025+ Main Events and Triple Crown races."
              />
            )
          ) : idealLaps.length ? (
            <div className="space-y-4">
              <SectionHeading title="Actual Best vs. Theoretical Ideal Lap" />
              <DataTable data={idealLaps} columns={idealCols} maxHeight={460} />
              <ExportBar
                rows={idealLaps.map((r) => ({
                  ...r,
                  rider_name: nameMap.get(r.rider_id) ?? r.rider_id,
                }))}
                filenameStem={`ideal_laps_${sessionId}`}
              />
            </div>
          ) : (
            <EmptyState
              title="Sector splits required"
              body="Theoretical ideal laps are computed from 2025+ LiveTime S1–S8 splits."
            />
          )}
        </>
      )}
    </div>
  );
}
