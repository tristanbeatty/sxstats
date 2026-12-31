import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import {
  EditorialMetrics,
  EmptyState,
  ExportBar,
  PageHeader,
  Pill,
  SkeletonCard,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { formatFormatTag } from "../components/overview/overviewUtils";
import { RaceReplayView } from "../components/race/RaceReplayView";
import { TrackSectorExplorer } from "../components/race/TrackSectorExplorer";
import { useChartTheme } from "../components/useChartTheme";
import {
  getCachedEventTelemetry,
  getCachedSeasonResults,
  loadEventTelemetry,
} from "../data/loader";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { canonicalCityKey } from "../data/stadiums";
import type { Division, EventRow, EventTelemetryBundle, LineupRow, ResultRow, SessionRow } from "../data/types";

function pickSessionForDivision(sessions: SessionRow[], division: Division): SessionRow | null {
  if (!sessions.length) return null;
  const sorted = [...sessions].sort((a, b) => a.session_order - b.session_order);
  return (
    sorted.find((s) => s.championship_division === division && s.session_type === "main_event") ??
    sorted.find((s) => s.championship_division === division && s.session_type === "tc_race_1") ??
    sorted.find((s) => s.championship_division === division && s.is_points_paying) ??
    (division !== "450SX"
      ? sorted.find((s) => s.race_class === "250" && s.session_type === "main_event") ??
        sorted.find((s) => s.race_class === "250" && s.is_points_paying)
      : sorted.find((s) => s.race_class === "450" && s.session_type === "main_event") ??
        sorted.find((s) => s.race_class === "450" && s.is_points_paying)) ??
    sorted[0]
  );
}

function pickEventForSeasonAndDivision(
  eventsInSeason: EventRow[],
  allSessions: SessionRow[],
  division: Division,
  preferredRound: number | null,
  preferredCityKey: string,
): EventRow | null {
  if (!eventsInSeason.length) return null;
  const sorted = [...eventsInSeason].sort((a, b) => a.round_number - b.round_number);
  const hasDiv = (ev: EventRow) =>
    allSessions.some(
      (s) => s.event_id === ev.event_id && s.championship_division === division && s.is_points_paying,
    );
  const eligible = sorted.filter(hasDiv);
  const pool = eligible.length ? eligible : sorted;

  if (preferredCityKey) {
    const cityHit = pool.find((e) => canonicalCityKey(e.city_state || e.event_name) === preferredCityKey);
    if (cityHit) return cityHit;
  }
  if (preferredRound !== null) {
    const exact = pool.find((e) => e.round_number === preferredRound);
    if (exact) return exact;
    return pool.reduce((best, cur) =>
      Math.abs(cur.round_number - preferredRound) < Math.abs(best.round_number - preferredRound)
        ? cur
        : best,
    );
  }
  const daytona = pool.find((e) => e.event_name.toLowerCase().includes("daytona"));
  return daytona ?? pool[pool.length - 1] ?? null;
}
import { formatGapMs, formatMs } from "../domain/timing";
import { useAppStore } from "../store/useAppStore";

type RaceTab = "replay" | "sectors" | "classification" | "gates" | "bestlap";

export function RaceCenterPage() {
  const { overview, effectiveEvents, oemColor, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const setSeason = useAppStore((s) => s.setSeason);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const showProxy = useAppStore((s) => s.showHoleshotProxy);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [searchParams, setSearchParams] = useSearchParams();
  const paramEvent = searchParams.get("event") ?? "";
  const paramSession = searchParams.get("session") ?? "";
  const paramTab = searchParams.get("tab") as RaceTab | null;

  const [results, setResults] = useState<ResultRow[]>(() => getCachedSeasonResults(season)?.results ?? []);
  const [lineups, setLineups] = useState<LineupRow[]>(() => getCachedSeasonResults(season)?.lineups ?? []);
  const [loading, setLoading] = useState(() => !getCachedSeasonResults(season));
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(() =>
    paramEvent ? getCachedEventTelemetry(paramEvent) : null,
  );
  const tab: RaceTab =
    paramTab && ["replay", "sectors", "classification", "gates", "bestlap"].includes(paramTab)
      ? paramTab
      : "replay";

  const lastParamEventRef = useRef<string>("");
  const skipNextSeasonSyncRef = useRef<number | null>(null);
  const prevSeasonRef = useRef<number>(season);
  const prevDivisionRef = useRef<Division>(division);

  // Sync URL deep-link -> global season ONLY when the URL ?event= itself changes (never pin header clicks)
  useEffect(() => {
    if (!paramEvent || !effectiveEvents.length) return;
    if (paramEvent === lastParamEventRef.current) return;
    lastParamEventRef.current = paramEvent;
    const match = effectiveEvents.find((e) => e.event_id === paramEvent);
    if (match && match.season !== season) {
      skipNextSeasonSyncRef.current = match.season;
      setSeason(match.season);
    }
  }, [paramEvent, effectiveEvents, season, setSeason]);

  const seasonEvents = useMemo(
    () =>
      effectiveEvents
        .filter((e) => e.season === season)
        .sort((a, b) => a.round_number - b.round_number),
    [effectiveEvents, season],
  );

  const updateParams = useCallback(
    (entries: Record<string, string>) => {
      const next = new URLSearchParams();
      const toolParam = searchParams.get("tool");
      if (toolParam) next.set("tool", toolParam);
      for (const [k, v] of Object.entries(entries)) {
        if (v) next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  // Sync global header Season / Division changes -> Race Center URL params immediately
  useEffect(() => {
    const seasonChanged = prevSeasonRef.current !== season;
    const divisionChanged = prevDivisionRef.current !== division;
    prevSeasonRef.current = season;
    prevDivisionRef.current = division;

    if (!seasonChanged && !divisionChanged) return;
    if (!overview || !seasonEvents.length) return;

    if (seasonChanged && skipNextSeasonSyncRef.current === season && !divisionChanged) {
      skipNextSeasonSyncRef.current = null;
      return;
    }

    const currentEv = paramEvent
      ? effectiveEvents.find((e) => e.event_id === paramEvent) ?? null
      : null;
    const preferredRound = currentEv?.round_number ?? null;
    const preferredCity = currentEv
      ? canonicalCityKey(currentEv.city_state || currentEv.event_name)
      : "";

    const targetEv = pickEventForSeasonAndDivision(
      seasonEvents,
      overview.sessions,
      division,
      preferredRound,
      preferredCity,
    );
    if (!targetEv) return;

    const targetSessions = overview.sessions.filter((s) => s.event_id === targetEv.event_id);
    const targetSess = pickSessionForDivision(targetSessions, division);
    lastParamEventRef.current = targetEv.event_id;
    updateParams({
      event: targetEv.event_id,
      session: targetSess?.session_id ?? "",
      tab,
    });
  }, [season, division, overview, effectiveEvents, seasonEvents, paramEvent, tab, updateParams]);

  useEffect(() => {
    let active = true;
    const cached = getCachedSeasonResults(season);
    if (cached) {
      setLineups(cached.lineups);
      setLoading(false);
    } else {
      setLoading(true);
    }
    loadEffectiveSeasonResults(season)
      .then((rb) => {
        if (!active) return;
        setResults(rb.results);
        setLineups(rb.lineups);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  // Resolve active event strictly from URL param if valid, else Daytona default
  const eventId = useMemo(() => {
    if (paramEvent && seasonEvents.some((e) => e.event_id === paramEvent)) {
      return paramEvent;
    }
    const daytona = seasonEvents.find((e) => e.event_name.toLowerCase().includes("daytona"));
    return daytona?.event_id ?? seasonEvents[seasonEvents.length - 1]?.event_id ?? "";
  }, [paramEvent, seasonEvents]);

  const evRow = seasonEvents.find((e) => e.event_id === eventId) ?? null;
  const evSessions = useMemo(
    () =>
      (overview?.sessions ?? [])
        .filter((s) => s.event_id === eventId)
        .sort((a, b) => a.session_order - b.session_order),
    [overview, eventId],
  );

  const sessionId = useMemo(() => {
    if (paramSession && evSessions.some((s) => s.session_id === paramSession)) {
      return paramSession;
    }
    return pickSessionForDivision(evSessions, division)?.session_id ?? "";
  }, [paramSession, evSessions, division]);

  const sessRow = evSessions.find((s) => s.session_id === sessionId) ?? null;

  // Keep URL query params clean & shareable when user switches event/session
  const selectEvent = useCallback(
    (nextEventId: string) => {
      const nextSessions = (overview?.sessions ?? []).filter((s) => s.event_id === nextEventId);
      const nextSess = pickSessionForDivision(nextSessions, division);
      lastParamEventRef.current = nextEventId;
      updateParams({ event: nextEventId, session: nextSess?.session_id ?? "", tab });
    },
    [overview, division, updateParams, tab],
  );

  const selectSession = useCallback(
    (nextSessionId: string) => {
      updateParams({ event: eventId, session: nextSessionId, tab });
    },
    [eventId, updateParams, tab],
  );

  const selectTab = useCallback(
    (nextTab: RaceTab) => {
      if (eventId) {
        updateParams({ event: eventId, session: sessionId, tab: nextTab });
      } else {
        updateParams({ tab: nextTab });
      }
    },
    [eventId, sessionId, updateParams],
  );

  // Lazy-load per-round telemetry (replay + sectors)
  useEffect(() => {
    if (!eventId) {
      setTelemetry(null);
      return;
    }
    const cached = getCachedEventTelemetry(eventId);
    if (cached) {
      setTelemetry(cached);
      return;
    }
    let active = true;
    loadEventTelemetry(eventId)
      .then((t) => active && setTelemetry(t))
      .catch(() => active && setTelemetry(null));
    return () => {
      active = false;
    };
  }, [eventId]);

  const sessResults = useMemo(
    () =>
      results
        .filter((r) => r.session_id === sessionId)
        .sort((a, b) => a.position - b.position),
    [results, sessionId],
  );

  const sessLineups = useMemo(() => {
    const byRid = new Map(sessResults.map((r) => [r.rider_id, r]));
    return lineups
      .filter((l) => l.session_id === sessionId)
      .sort((a, b) => a.gate_pick - b.gate_pick)
      .map((l) => {
        const fin = byRid.get(l.rider_id);
        return {
          ...l,
          rider_name: fin?.rider_name ?? l.rider_id,
          team: l.team || fin?.team || "",
          finish_pos: fin?.position ?? null,
          gain: fin ? l.qualifying_position - fin.position : null,
        };
      });
  }, [lineups, sessionId, sessResults]);

  const sessTel = telemetry?.event_id === eventId ? telemetry.sessions[sessionId] : undefined;
  const segCount = sessTel?.seg_labels.length ?? 0;

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  const hasAnyNotes = useMemo(() => sessResults.some((r) => Boolean(r.penalty_note)), [sessResults]);

  const resCols = useMemo<ColumnDef<ResultRow, unknown>[]>(
    () => [
      { header: "Pos", accessorKey: "position", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "#", accessorKey: "bike_number", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => (
          <button
            type="button"
            onClick={() => handleInspectRider(c.row.original.rider_id)}
            className="cursor-pointer font-semibold underline-offset-2 hover:underline"
            style={{ color: "var(--sx-ink)" }}
          >
            {String(c.getValue())}
          </button>
        ),
      },
      {
        header: "OEM",
        accessorKey: "oem",
        cell: (c) => {
          const val = String(c.getValue());
          return (
            <span className="inline-flex items-center gap-2" style={{ color: "var(--sx-ink-2)" }}>
              <span className="h-3 w-[2.5px] rounded-full" style={{ background: oemColor(val) }} />
              {val}
            </span>
          );
        },
      },
      { header: "Team", accessorKey: "team", cell: (c) => <span className="inline-block max-w-[180px] truncate align-bottom" title={String(c.getValue() || "")} style={{ color: "var(--sx-ink-2)" }}>{String(c.getValue() || "—")}</span> },
      { header: "St", accessorKey: "status", cell: (c) => <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Laps", accessorKey: "laps_completed", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Time", accessorKey: "total_time_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Gap", accessorKey: "gap_leader_ms", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{formatGapMs(c.getValue() as number | null)}</span> },
      { header: "Best", accessorKey: "best_lap_ms", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Avg", accessorKey: "avg_lap_ms", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-2)" }}>{formatMs(c.getValue() as number | null)}</span> },
      { header: "Pts", accessorKey: "points_earned", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      {
        id: "holeshot",
        header: "HS",
        accessorFn: (r) =>
          r.holeshot
            ? r.holeshot_source === "official" || r.holeshot_source === "manual"
              ? "HS"
              : showProxy
                ? "HS (est.)"
                : ""
            : "",
        cell: (c) => {
          const val = String(c.getValue());
          return val ? <Pill tone="neutral">{val}</Pill> : null;
        },
      },
      ...(hasAnyNotes
        ? [{ header: "Note", accessorKey: "penalty_note", cell: (c: { getValue: () => unknown }) => <span className="text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue() || "")}</span> }]
        : []),
    ],
    [oemColor, showProxy, handleInspectRider, hasAnyNotes],
  );

  const gateCols = useMemo<ColumnDef<(typeof sessLineups)[number], unknown>[]>(
    () => [
      { header: "Gate", accessorKey: "gate_pick", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      { header: "#", accessorKey: "bike_number", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Rider", accessorKey: "rider_name", cell: (c) => <span className="font-semibold">{String(c.getValue())}</span> },
      { header: "OEM", accessorKey: "oem", cell: (c) => <span style={{ color: "var(--sx-ink-2)" }}>{String(c.getValue())}</span> },
      { header: "Team", accessorKey: "team", cell: (c) => <span style={{ color: "var(--sx-ink-2)" }}>{String(c.getValue() || "—")}</span> },
      { header: "Finish", accessorKey: "finish_pos", cell: (c) => <span className="font-mono-tab">{c.getValue() === null ? "—" : `P${String(c.getValue())}`}</span> },
      {
        header: "Gain",
        accessorKey: "gain",
        cell: (c) => {
          const v = c.getValue() as number | null;
          if (v === null) return "—";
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
    ],
    [],
  );

  const bestLapOption: EChartsOption = useMemo(() => {
    const valid = sessResults
      .filter((r) => r.best_lap_ms !== null && r.best_lap_ms > 0)
      .sort((a, b) => (a.best_lap_ms ?? 0) - (b.best_lap_ms ?? 0));
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 46, right: 16, top: 20, bottom: 68 },
      xAxis: {
        type: "category",
        data: valid.map((r) => r.rider_name.split(" ").pop() ?? r.rider_name),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 10.5, rotate: 35 },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11, formatter: (v: number) => `${v.toFixed(1)}s` },
      },
      series: [
        {
          type: "bar",
          data: valid.map((r) => ({
            value: Number(((r.best_lap_ms ?? 0) / 1000).toFixed(3)),
            itemStyle: { color: ct.resolveOem(r.oem), borderRadius: [5, 5, 0, 0] },
          })),
        },
      ],
    };
  }, [sessResults, ct]);

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 Race Center" />;
  }

  return (
    <div>
      <PageHeader subtitle="Broadcast lap-by-lap race replay, clickable track sector maps, classifications, and gate picks" />

      <div className="sx-card mb-5 grid gap-4 p-5 sm:grid-cols-2">
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Event</span>
          <select
            value={eventId}
            onChange={(e) => selectEvent(e.target.value)}
            className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
          >
            {seasonEvents.map((e) => (
              <option key={e.event_id} value={e.event_id}>
                R{String(e.round_number).padStart(2, "0")} · {e.event_name.replace(/^\d{4}\s+/, "")} ({e.event_date})
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sx-kicker mb-1.5 block">Session</span>
          <select
            value={sessionId}
            onChange={(e) => selectSession(e.target.value)}
            className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
          >
            {evSessions.map((s) => (
              <option key={s.session_id} value={s.session_id}>
                {s.session_name} ({s.championship_division})
              </option>
            ))}
          </select>
        </label>
      </div>

      {evRow ? (
        <div className="mb-5">
          <EditorialMetrics
            items={[
              { label: "Venue", value: evRow.city_state || evRow.venue, sub: evRow.event_date },
              {
                label: "Format",
                value: formatFormatTag(evRow.format_type),
                sub: sessRow?.is_points_paying ? "Points-paying main" : evRow.roof_type || "Standard session",
              },
              {
                label: "Scheduled Laps",
                value: sessRow?.scheduled_laps || "—",
                sub: sessRow?.clock_format || "Session",
              },
              {
                label: "Sector Loops",
                value: segCount || "—",
                sub: segCount ? `S1–S${segCount} LiveTime` : "Laps & order only",
              },
            ]}
          />
        </div>
      ) : null}

      {loading ? (
        <SkeletonCard height={420} />
      ) : !sessResults.length ? (
        <EmptyState title="No session results" body="Choose another event or session above." />
      ) : (
        <>
          <SegmentedTabs
            tabs={[
              { id: "replay", label: "Race Replay" },
              { id: "sectors", label: "Track Sectors" },
              { id: "classification", label: "Classification" },
              { id: "gates", label: "Gate Picks" },
              { id: "bestlap", label: "Best Lap" },
            ]}
            value={tab}
            onChange={selectTab}
          />

          {tab === "replay" ? (
            <RaceReplayView
              session={sessRow}
              results={sessResults}
              telemetry={telemetry}
              eventId={eventId}
              onInspectRider={handleInspectRider}
            />
          ) : tab === "sectors" ? (
            <TrackSectorExplorer
              event={evRow}
              session={sessRow}
              results={sessResults}
              telemetry={telemetry}
              cleanLapsOnly={cleanLapsOnly}
              onInspectRider={handleInspectRider}
              onJumpToReplay={() => selectTab("replay")}
            />
          ) : tab === "classification" ? (
            <>
              <DataTable data={sessResults} columns={resCols} searchable searchPlaceholder="Filter rider, OEM, team..." maxHeight={540} />
              <ExportBar rows={sessResults as unknown as Record<string, unknown>[]} filenameStem={`results_${sessionId}`} />
            </>
          ) : tab === "gates" ? (
            sessLineups.length ? (
              <DataTable data={sessLineups} columns={gateCols} maxHeight={540} />
            ) : (
              <EmptyState title="No starting lineup" body="Gate picks are recorded for Main Events and Triple Crown races." />
            )
          ) : (
            <ChartCard
              title={`${sessRow?.session_name ?? ""} Best Lap (s)`}
              option={bestLapOption}
              height={360}
              filename={`best_laps_${sessionId}`}
            />
          )}
        </>
      )}
    </div>
  );
}
