import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { Play } from "lucide-react";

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
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { TickMeter } from "../components/identity/TickMeter";
import { oemColorVar, shortLastName } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { getCachedEventTelemetry, getCachedSeasonResults, loadEventTelemetry } from "../data/loader";
import type { Division, EventTelemetryBundle, LapChartTuple, ResultRow, SessionRow } from "../data/types";
import { computeLapFlow, type LapFlowRow } from "../domain/telemetry";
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

interface BattleSummary {
  riderA: string;
  riderB: string;
  swaps: number;
  closeLaps: number;
  bestPos: number;
}

function computeBiggestBattle(rows: LapChartTuple[]): BattleSummary | null {
  if (!rows.length) return null;
  const byLap = new Map<number, Map<string, number>>();
  for (const [rid, lap, pos] of rows) {
    const m = byLap.get(lap) ?? new Map<string, number>();
    m.set(rid, pos);
    byLap.set(lap, m);
  }
  const laps = Array.from(byLap.keys()).sort((a, b) => a - b);
  const pairStats = new Map<string, { swaps: number; closeLaps: number; bestPos: number; prevSign: number }>();

  for (const lap of laps) {
    const m = byLap.get(lap)!;
    const entries = Array.from(m.entries());
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [r1, p1] = entries[i];
        const [r2, p2] = entries[j];
        const diff = Math.abs(p1 - p2);
        if (diff > 2) continue;
        const [a, b] = r1 < r2 ? [r1, r2] : [r2, r1];
        const key = `${a}::${b}`;
        const cur = pairStats.get(key) ?? { swaps: 0, closeLaps: 0, bestPos: 22, prevSign: 0 };
        const sign = p1 < p2 ? (r1 < r2 ? 1 : -1) : r1 < r2 ? -1 : 1;
        if (cur.prevSign !== 0 && sign !== cur.prevSign) cur.swaps += 1;
        cur.prevSign = sign;
        if (diff === 1) cur.closeLaps += 1;
        cur.bestPos = Math.min(cur.bestPos, p1, p2);
        pairStats.set(key, cur);
      }
    }
  }

  let best: BattleSummary | null = null;
  let bestScore = -1;
  for (const [key, st] of pairStats.entries()) {
    // Reward swaps heavily, then close laps, with front-of-pack tiebreaker
    const score = st.swaps * 4 + st.closeLaps + Math.max(0, 10 - st.bestPos) * 0.4;
    if (score > bestScore && (st.swaps > 0 || st.closeLaps >= 3)) {
      bestScore = score;
      const [riderA, riderB] = key.split("::");
      best = { riderA, riderB, swaps: st.swaps, closeLaps: st.closeLaps, bestPos: st.bestPos };
    }
  }
  return best;
}

export function LapChartPage() {
  const navigate = useNavigate();
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [eventId, setEventId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [topN, setTopN] = useState(10);
  const [spotRiderId, setSpotRiderId] = useState<string | null>(null);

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
    if (!seasonEvents.some((e) => e.event_id === eventId)) {
      const daytona = seasonEvents.find((e) => e.event_name.toLowerCase().includes("daytona"));
      setEventId(daytona?.event_id ?? seasonEvents[0].event_id);
    }
  }, [seasonEvents, eventId]);

  useEffect(() => {
    if (!eventId) return;
    const cached = getCachedEventTelemetry(eventId);
    if (cached) {
      setTelemetry(cached);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    loadEventTelemetry(eventId)
      .then((t) => {
        if (!active) return;
        setTelemetry(t);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setTelemetry(null);
        setLoading(false);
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
      setSpotRiderId(null);
    }
  }, [evSessions, division]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessRow = evSessions.find((s) => s.session_id === sessionId) ?? null;
  const sessRes = useMemo(() => results.filter((r) => r.session_id === sessionId), [results, sessionId]);
  const resById = useMemo(() => new Map(sessRes.map((r) => [r.rider_id, r])), [sessRes]);
  const nameMap = useMemo(() => new Map(sessRes.map((r) => [r.rider_id, r.rider_name])), [sessRes]);
  const chartRows = useMemo(() => telemetry?.sessions[sessionId]?.lap_chart ?? [], [telemetry, sessionId]);
  const flow = useMemo(() => computeLapFlow(chartRows), [chartRows]);

  const totalLaps = useMemo(
    () => (chartRows.length ? Math.max(...chartRows.map((r) => r[1])) : 0),
    [chartRows],
  );
  const mostLed = useMemo(() => [...flow].sort((a, b) => b.laps_led - a.laps_led)[0], [flow]);
  const biggestMover = useMemo(() => [...flow].sort((a, b) => b.net_gain - a.net_gain)[0], [flow]);
  const biggestBattle = useMemo(() => computeBiggestBattle(chartRows), [chartRows]);
  const totalPasses = useMemo(() => flow.reduce((s, r) => s + r.passes_made, 0), [flow]);

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  const jumpToReplay = () => {
    navigate(
      `/studio?tool=races&event=${encodeURIComponent(eventId)}&session=${encodeURIComponent(sessionId)}&tab=replay`,
    );
  };

  const bumpOption: EChartsOption = useMemo(() => {
    const shownIds = flow.slice(0, topN).map((r) => r.rider_id);
    const laps = Array.from(new Set(chartRows.map((r) => r[1]))).sort((a, b) => a - b);
    return {
      tooltip: { trigger: "axis" },
      grid: { left: 42, right: 20, top: 22, bottom: 28 },
      xAxis: {
        type: "category",
        data: laps.map((l) => `L${l}`),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        inverse: true,
        min: 1,
        minInterval: 1,
        interval: 2,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11, formatter: (v: number) => `P${v}` },
      },
      series: shownIds.map((rid) => {
        const byL = new Map(chartRows.filter((r) => r[0] === rid).map((r) => [r[1], r[2]]));
        const oem = resById.get(rid)?.oem;
        const baseColor = ct.resolveOem(oem);
        const isSpot = spotRiderId === rid;
        const dimmed = Boolean(spotRiderId) && !isSpot;
        return {
          name: nameMap.get(rid) ?? rid,
          type: "line",
          smooth: 0.16,
          symbolSize: isSpot ? 7 : 4.5,
          z: isSpot ? 10 : 2,
          lineStyle: {
            width: isSpot ? 3.5 : 2,
            color: baseColor,
            opacity: dimmed ? 0.16 : 0.94,
          },
          itemStyle: {
            color: baseColor,
            opacity: dimmed ? 0.16 : 1,
          },
          data: laps.map((ln) => byL.get(ln) ?? null),
        };
      }),
    };
  }, [flow, chartRows, topN, nameMap, resById, spotRiderId, ct]);

  const ledOption: EChartsOption = useMemo(() => {
    const leaders = flow.filter((r) => r.laps_led > 0).sort((a, b) => b.laps_led - a.laps_led);
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 42, right: 16, top: 20, bottom: 44 },
      xAxis: {
        type: "category",
        data: leaders.map((r) => shortLastName(nameMap.get(r.rider_id) ?? r.rider_id)),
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
          barMaxWidth: 44,
          data: leaders.map((r) => ({
            value: r.laps_led,
            itemStyle: { color: ct.resolveOem(resById.get(r.rider_id)?.oem), borderRadius: [6, 6, 0, 0] },
          })),
        },
      ],
    };
  }, [flow, nameMap, resById, ct]);

  const cols = useMemo<ColumnDef<LapFlowRow, unknown>[]>(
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
      { header: "L1", accessorKey: "lap_1_pos", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
      { header: "Fin", accessorKey: "final_pos", cell: (c) => <span className="font-mono-tab font-semibold">P{String(c.getValue())}</span> },
      {
        header: "Net",
        accessorKey: "net_gain",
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
      { header: "Led", accessorKey: "laps_led", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Passes", accessorKey: "passes_made", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Lost", accessorKey: "spots_lost", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Peak", accessorKey: "peak_pos", cell: (c) => <span className="font-mono-tab">P{String(c.getValue())}</span> },
    ],
    [nameMap, resById, sessRow?.championship_division, division, handleInspectRider],
  );

  const ledRes = mostLed ? resById.get(mostLed.rider_id) : undefined;
  const moverRes = biggestMover ? resById.get(biggestMover.rider_id) : undefined;
  const battleA = biggestBattle ? resById.get(biggestBattle.riderA) : undefined;
  const battleB = biggestBattle ? resById.get(biggestBattle.riderB) : undefined;

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 Lap Chart" />;
  }

  return (
    <div>
      <PageHeader
        subtitle="Running positions lap by lap, race story highlights, overtakes, and direct Race Replay launch"
        pills={
          eventId && sessionId ? (
            <button
              type="button"
              onClick={jumpToReplay}
              className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-1.5 text-[11.5px] font-semibold"
            >
              <Play className="h-3 w-3" />
              Watch Race Replay
            </button>
          ) : undefined
        }
      />

      <div className="sx-card mb-5 grid gap-4 p-5 sm:grid-cols-3">
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Event</span>
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
            {seasonEvents.map((e) => (
              <option key={e.event_id} value={e.event_id}>
                R{String(e.round_number).padStart(2, "0")} · {e.event_name.replace(/^\d{4}\s+/, "")}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Session</span>
          <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
            {evSessions.map((s) => (
              <option key={s.session_id} value={s.session_id}>
                {s.session_name} ({s.championship_division})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col justify-center gap-2.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="sx-kicker">Riders Shown</span>
            <strong className="font-mono-tab text-[12.5px] font-semibold" style={{ color: "var(--sx-ink)" }}>
              Top {topN}
            </strong>
          </span>
          <input type="range" min={5} max={22} value={topN} onChange={(e) => setTopN(Number(e.target.value))} className="sx-slider" />
        </label>
      </div>

      {loading ? (
        <SkeletonCard height={420} />
      ) : !flow.length ? (
        <EmptyState title="No lap chart data" body="Choose another session or regenerate telemetry slices." />
      ) : (
        <div className="space-y-6">
          {/* Visual Race Story Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            {mostLed ? (
              <button
                type="button"
                onClick={() => handleInspectRider(mostLed.rider_id)}
                className="sx-card relative flex cursor-pointer flex-col justify-between overflow-hidden p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ background: oemColorVar(ledRes?.oem) }}
                />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="sx-kicker">Most Laps Led</div>
                    <div
                      className="font-display mt-1 text-[22px] font-bold leading-tight"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {nameMap.get(mostLed.rider_id) ?? mostLed.rider_id}
                    </div>
                    <div className="mt-1">
                      <OemBadge oem={ledRes?.oem} showName />
                    </div>
                  </div>
                  <NumberPlate
                    number={ledRes?.bike_number ?? "—"}
                    oem={ledRes?.oem}
                    division={sessRow?.championship_division ?? division}
                    size="md"
                  />
                </div>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <span
                      className="font-display tabular-nums text-[34px] font-bold leading-none"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {mostLed.laps_led}
                    </span>
                    <span className="ml-1.5 text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                      / {totalLaps} laps
                    </span>
                  </div>
                  <TickMeter
                    ratio={totalLaps > 0 ? mostLed.laps_led / totalLaps : 0}
                    ticks={14}
                    height={10}
                    activeColor={oemColorVar(ledRes?.oem)}
                    label="Share of laps led"
                  />
                </div>
              </button>
            ) : null}

            {biggestMover ? (
              <button
                type="button"
                onClick={() => handleInspectRider(biggestMover.rider_id)}
                className="sx-card relative flex cursor-pointer flex-col justify-between overflow-hidden p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ background: "var(--sx-green)" }}
                />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="sx-kicker">Hard Charger</div>
                    <div
                      className="font-display mt-1 text-[22px] font-bold leading-tight"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {nameMap.get(biggestMover.rider_id) ?? biggestMover.rider_id}
                    </div>
                    <div className="mt-1">
                      <OemBadge oem={moverRes?.oem} showName />
                    </div>
                  </div>
                  <NumberPlate
                    number={moverRes?.bike_number ?? "—"}
                    oem={moverRes?.oem}
                    division={sessRow?.championship_division ?? division}
                    size="md"
                  />
                </div>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div
                    className="font-display tabular-nums text-[34px] font-bold leading-none"
                    style={{ color: "var(--sx-green)" }}
                  >
                    {biggestMover.net_gain >= 0 ? `+${biggestMover.net_gain}` : biggestMover.net_gain}
                  </div>
                  <div className="font-mono-tab text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
                    L1 P{biggestMover.lap_1_pos} → Fin P{biggestMover.final_pos}
                  </div>
                </div>
              </button>
            ) : null}

            <div className="sx-card relative flex flex-col justify-between overflow-hidden p-5">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ background: "var(--sx-accent)" }}
              />
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="sx-kicker">Biggest Battle</span>
                  <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                    {totalPasses} passes field-wide
                  </span>
                </div>
                {biggestBattle ? (
                  <>
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleInspectRider(biggestBattle.riderA)}
                        className="flex cursor-pointer items-center gap-2 hover:underline"
                      >
                        <NumberPlate
                          number={battleA?.bike_number ?? "—"}
                          oem={battleA?.oem}
                          division={sessRow?.championship_division ?? division}
                          size="sm"
                        />
                        <span className="text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                          {shortLastName(nameMap.get(biggestBattle.riderA) ?? biggestBattle.riderA)}
                        </span>
                      </button>
                      <span className="text-[11px] font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                        vs
                      </span>
                      <button
                        type="button"
                        onClick={() => handleInspectRider(biggestBattle.riderB)}
                        className="flex cursor-pointer items-center gap-2 hover:underline"
                      >
                        <NumberPlate
                          number={battleB?.bike_number ?? "—"}
                          oem={battleB?.oem}
                          division={sessRow?.championship_division ?? division}
                          size="sm"
                        />
                        <span className="text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                          {shortLastName(nameMap.get(biggestBattle.riderB) ?? biggestBattle.riderB)}
                        </span>
                      </button>
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div>
                        <span
                          className="font-display tabular-nums text-[30px] font-bold leading-none"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {biggestBattle.closeLaps}
                        </span>
                        <span className="ml-1.5 text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                          laps nose-to-tail
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={jumpToReplay}
                        className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1 px-3 py-1 text-[11px] font-semibold"
                        style={{ color: "var(--sx-ink-2)" }}
                      >
                        <Play className="h-3 w-3" />
                        Replay
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-[12.5px]" style={{ color: "var(--sx-ink-3)" }}>
                    Single-file pace across the tracked field.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Bump-Chart Highlighting */}
          <div className="space-y-3">
            <div className="sx-card p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="sx-kicker">Spotlight Rider Line (Hover or Click to Isolate)</span>
                {spotRiderId ? (
                  <button
                    type="button"
                    onClick={() => setSpotRiderId(null)}
                    className="cursor-pointer text-[11.5px] font-semibold hover:underline"
                    style={{ color: "var(--sx-accent)" }}
                  >
                    Show all lines
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {flow.slice(0, topN).map((item) => {
                  const r = resById.get(item.rider_id);
                  const active = spotRiderId === item.rider_id;
                  return (
                    <button
                      key={item.rider_id}
                      type="button"
                      onMouseEnter={() => setSpotRiderId(item.rider_id)}
                      onMouseLeave={() => setSpotRiderId((cur) => (cur === item.rider_id ? null : cur))}
                      onClick={() =>
                        setSpotRiderId((cur) => (cur === item.rider_id ? null : item.rider_id))
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-[11px] font-semibold transition-opacity"
                      style={{
                        background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                        color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                        opacity: spotRiderId && !active ? 0.45 : 1,
                      }}
                    >
                      <NumberPlate
                        number={r?.bike_number ?? item.final_pos}
                        oem={r?.oem}
                        division={sessRow?.championship_division ?? division}
                        size="xs"
                      />
                      <span>{shortLastName(nameMap.get(item.rider_id) ?? item.rider_id)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <ChartCard title="Position Bump Chart (P1 at Top)" option={bumpOption} height={380} filename={`bump_${sessionId}`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.3fr]">
            <ChartCard title="Laps Led" option={ledOption} height={300} filename={`laps_led_${sessionId}`} />
            <div>
              <SectionHeading title="Race Flow Summary" detail="Click any rider for drawer profile" />
              <DataTable data={flow} columns={cols} maxHeight={340} />
              <ExportBar
                rows={flow.map((r) => ({ ...r, rider_name: nameMap.get(r.rider_id) ?? r.rider_id }))}
                filenameStem={`lap_flow_${sessionId}`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
