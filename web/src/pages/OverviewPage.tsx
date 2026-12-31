import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";

import { useAppData } from "../components/AppContext";
import { EmptyState, SkeletonCard } from "../components/Primitives";
import { PointsTrajectoryCard } from "../components/overview/PointsTrajectoryCard";
import { RoundSpotlightCard } from "../components/overview/RoundSpotlightCard";
import { RoundStrip } from "../components/overview/RoundStrip";
import { ScheduleCard } from "../components/overview/ScheduleCard";
import { StandingsLedgerCard } from "../components/overview/StandingsLedgerCard";
import {
  buildRiderLedger,
  buildTrajectory,
  computeMainHighlights,
  computeSpotlightData,
  findPointsPayingSession,
} from "../components/overview/overviewUtils";
import {
  getCachedEventTelemetry,
  getCachedSeasonAnalytics,
  getCachedSeasonResults,
  getCachedStandings,
  loadEventTelemetry,
  loadSeasonAnalytics,
  loadStandings,
} from "../data/loader";
import type {
  EventTelemetryBundle,
  ResultRow,
  SeasonAnalyticsBundle,
  StandingsRow,
} from "../data/types";
import { useAppStore } from "../store/useAppStore";

const loadTourMap = () =>
  import("../components/overview/TourMapCard").then((m) => ({ default: m.TourMapCard }));
const LazyTourMapCard = lazy(loadTourMap);

const TOGGLE_SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.72 };

export function OverviewPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [standings, setStandings] = useState<StandingsRow[]>(() => getCachedStandings(season) ?? []);
  const [analytics, setAnalytics] = useState<SeasonAnalyticsBundle | null>(() =>
    getCachedSeasonAnalytics(season),
  );
  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [loading, setLoading] = useState<boolean>(
    () =>
      !(
        getCachedStandings(season) &&
        getCachedSeasonAnalytics(season) &&
        getCachedSeasonResults(season)
      ),
  );

  const [heroView, setHeroView] = useState<"trajectory" | "map">("trajectory");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [hoveredRiderId, setHoveredRiderId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(null);

  useEffect(() => {
    let active = true;
    const cachedSt = getCachedStandings(season);
    const cachedAn = getCachedSeasonAnalytics(season);
    const cachedRb = getCachedSeasonResults(season);
    if (cachedSt && cachedAn && cachedRb) {
      setStandings(cachedSt);
      setAnalytics(cachedAn);
      setResults(cachedRb.results);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([
      loadStandings(season),
      loadSeasonAnalytics(season),
      loadEffectiveSeasonResults(season),
    ])
      .then(([st, an, rb]) => {
        if (!active) return;
        setStandings(st);
        setAnalytics(an);
        setResults(rb.results);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  const seasonEvents = useMemo(
    () =>
      [...effectiveEvents]
        .filter((e) => e.season === season)
        .sort((a, b) => a.round_number - b.round_number),
    [effectiveEvents, season],
  );

  const seasonSessions = useMemo(
    () => (overview?.sessions ?? []).filter((s) => s.season === season),
    [overview, season],
  );

  useEffect(() => {
    if (!seasonEvents.length) {
      setSelectedEventId(null);
      return;
    }
    const stillValid = selectedEventId && seasonEvents.some((e) => e.event_id === selectedEventId);
    if (!stillValid) {
      const latest = [...seasonEvents].sort(
        (a, b) => b.event_date.localeCompare(a.event_date) || b.round_number - a.round_number,
      )[0];
      setSelectedEventId(latest.event_id);
    }
  }, [seasonEvents, selectedEventId]);

  const activeEvent = useMemo(() => {
    if (!seasonEvents.length) return null;
    return (
      seasonEvents.find((e) => e.event_id === selectedEventId) ??
      seasonEvents[seasonEvents.length - 1]
    );
  }, [seasonEvents, selectedEventId]);

  useEffect(() => {
    if (!activeEvent) {
      setTelemetry(null);
      return;
    }
    const cached = getCachedEventTelemetry(activeEvent.event_id);
    if (cached) {
      setTelemetry(cached);
      return;
    }
    let active = true;
    loadEventTelemetry(activeEvent.event_id)
      .then((bundle) => {
        if (active) setTelemetry(bundle);
      })
      .catch(() => {
        if (active) setTelemetry(null);
      });
    return () => {
      active = false;
    };
  }, [activeEvent]);

  const divSnap = useMemo(() => {
    const sub = standings.filter((r) => r.championship_division === division);
    if (!sub.length) return [];
    const maxRnd = Math.max(...sub.map((r) => r.round_number));
    return sub
      .filter((r) => r.round_number === maxRnd)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 10);
  }, [standings, division]);

  const leader = divSnap[0];
  const runnerUp = divSnap[1];

  const trajectoryPoints = useMemo(
    () =>
      buildTrajectory(
        standings,
        seasonEvents,
        division,
        leader?.rider_id,
        runnerUp?.rider_id,
      ),
    [standings, seasonEvents, division, leader?.rider_id, runnerUp?.rider_id],
  );

  const riderSeriesMap = useMemo(() => {
    const out = new Map<string, (number | null)[]>();
    if (!trajectoryPoints.length) return out;
    const nested = new Map<string, Map<number, number>>();
    for (const r of standings) {
      if (r.championship_division !== division) continue;
      let m = nested.get(r.rider_id);
      if (!m) {
        m = new Map<number, number>();
        nested.set(r.rider_id, m);
      }
      m.set(r.round_number, r.cumulative_points);
    }
    for (const entry of divSnap) {
      const m = nested.get(entry.rider_id);
      if (m) {
        out.set(
          entry.rider_id,
          trajectoryPoints.map((pt) => m.get(pt.roundNumber) ?? null),
        );
      }
    }
    return out;
  }, [standings, division, divSnap, trajectoryPoints]);

  const hoveredRider = useMemo(() => {
    if (!hoveredRiderId) return null;
    return divSnap.find((r) => r.rider_id === hoveredRiderId) ?? null;
  }, [divSnap, hoveredRiderId]);

  const ledgerEntries = useMemo(
    () =>
      buildRiderLedger(
        divSnap,
        seasonEvents,
        seasonSessions,
        results,
        overview?.riders ?? [],
        division,
        activeEvent?.event_id ?? null,
      ),
    [divSnap, seasonEvents, seasonSessions, results, overview?.riders, division, activeEvent],
  );

  const { session: activeSession, isFallbackDivision } = useMemo(() => {
    if (!activeEvent) return { session: null, isFallbackDivision: false };
    return findPointsPayingSession(activeEvent.event_id, division, seasonSessions);
  }, [activeEvent, division, seasonSessions]);

  const activeMainResults = useMemo(() => {
    if (!activeSession) return [];
    return results
      .filter((r) => r.session_id === activeSession.session_id)
      .sort((a, b) => a.position - b.position);
  }, [activeSession, results]);

  const activeTop5 = useMemo(() => activeMainResults.slice(0, 5), [activeMainResults]);

  const activeTelemetry =
    telemetry?.event_id === activeEvent?.event_id ? telemetry : null;

  const qualMap = useMemo(() => {
    const map = new Map<string, { qualPos: number; posDelta: number }>();
    if (!activeEvent || !analytics?.qual_to_main?.length) return map;
    const matchDiv = activeSession?.championship_division ?? division;
    for (const q of analytics.qual_to_main) {
      if (q.event_id === activeEvent.event_id && q.championship_division === matchDiv) {
        map.set(q.rider_id, { qualPos: q.qual_pos, posDelta: q.pos_delta });
      }
    }
    return map;
  }, [activeEvent, analytics, activeSession, division]);

  const spotlight = useMemo(
    () =>
      computeSpotlightData(
        activeTop5,
        activeSession,
        activeTelemetry,
        qualMap,
        cleanLapsOnly,
      ),
    [activeTop5, activeSession, activeTelemetry, qualMap, cleanLapsOnly],
  );

  const highlights = useMemo(
    () =>
      computeMainHighlights(
        activeMainResults,
        activeSession,
        activeTelemetry,
        cleanLapsOnly,
      ),
    [activeMainResults, activeSession, activeTelemetry, cleanLapsOnly],
  );

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );
  const handleInspectRound = useCallback(
    (eventId: string) => openDrawer({ kind: "round", eventId }),
    [openDrawer],
  );
  const handleSelectEvent = useCallback((eventId: string) => setSelectedEventId(eventId), []);
  const handleHoverEvent = useCallback((eventId: string | null) => setHoveredEventId(eventId), []);
  const handleHoverRider = useCallback((riderId: string | null) => setHoveredRiderId(riderId), []);

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard height={68} />
        <div className="grid gap-6 lg:grid-cols-[1.22fr_0.98fr]">
          <div className="space-y-5">
            <SkeletonCard height={290} />
            <SkeletonCard height={420} />
          </div>
          <SkeletonCard height={640} />
        </div>
      </div>
    );
  }

  if (!seasonEvents.length) {
    return (
      <EmptyState
        title="No rounds available"
        body="Select another season using the capsule selector in the header."
      />
    );
  }

  const heroToggle = (
    <div
      role="tablist"
      aria-label="Pit Board view"
      className="sx-capsule inline-flex shrink-0 items-center p-1"
    >
      {(
        [
          { id: "trajectory", label: "Trajectory" },
          { id: "map", label: "Tour Map" },
        ] as const
      ).map((opt) => {
        const active = heroView === opt.id;
        return (
          <button
            key={opt.id}
            role="tab"
            type="button"
            aria-selected={active}
            onMouseEnter={() => {
              if (opt.id === "map") void loadTourMap();
            }}
            onClick={() => setHeroView(opt.id)}
            className="relative cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors duration-150"
            style={{
              color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
            }}
          >
            {active ? (
              <motion.span
                layoutId="sx-hero-view-pill"
                transition={TOGGLE_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-full"
                style={{ background: "var(--sx-pill-active-bg)" }}
              />
            ) : null}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      <RoundStrip
        events={seasonEvents}
        sessions={seasonSessions}
        division={division}
        selectedEventId={activeEvent?.event_id ?? null}
        hoveredEventId={hoveredEventId}
        onHoverEvent={handleHoverEvent}
        onSelect={handleSelectEvent}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[1.22fr_0.98fr]">
        {/* Paired Left Column: Trajectory + Standings OR Tour Map + Schedule */}
        <div className="min-w-0 space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <span className="sx-kicker">
                {season} {division} · {heroView === "map" ? "Tour Map & Schedule" : "Points & Standings"}
              </span>
              {heroToggle}
            </div>

            {heroView === "trajectory" ? (
              <PointsTrajectoryCard
                season={season}
                division={division}
                leader={leader}
                runnerUp={runnerUp}
                points={trajectoryPoints}
                selectedEventId={activeEvent?.event_id ?? null}
                hoveredEventId={hoveredEventId}
                hoveredRider={hoveredRider}
                riderSeriesMap={riderSeriesMap}
                onHoverEvent={handleHoverEvent}
                onSelectEvent={handleSelectEvent}
              />
            ) : (
              <Suspense
                fallback={
                  <div className="sx-skeleton h-[460px] w-full rounded-[22px]" />
                }
              >
                <LazyTourMapCard
                  season={season}
                  division={division}
                  events={seasonEvents}
                  sessions={seasonSessions}
                  results={results}
                  selectedEventId={activeEvent?.event_id ?? null}
                  hoveredEventId={hoveredEventId}
                  onHoverEvent={handleHoverEvent}
                  onSelectEvent={handleSelectEvent}
                  onInspectRound={handleInspectRound}
                />
              </Suspense>
            )}
          </div>

          {heroView === "trajectory" ? (
            <StandingsLedgerCard
              division={division}
              entries={ledgerEntries}
              hoveredEventId={hoveredEventId}
              hoveredRiderId={hoveredRiderId}
              onHoverEvent={handleHoverEvent}
              onHoverRider={handleHoverRider}
              onSelectEvent={handleSelectEvent}
              onInspectRider={handleInspectRider}
            />
          ) : (
            <ScheduleCard
              season={season}
              division={division}
              events={seasonEvents}
              sessions={seasonSessions}
              results={results}
              selectedEventId={activeEvent?.event_id ?? null}
              hoveredEventId={hoveredEventId}
              onHoverEvent={handleHoverEvent}
              onSelectEvent={handleSelectEvent}
              onInspectRound={handleInspectRound}
            />
          )}
        </div>

        <div className="min-w-0">
          <RoundSpotlightCard
            event={activeEvent}
            session={activeSession}
            division={division}
            isFallbackDivision={isFallbackDivision}
            riders={spotlight.riders}
            highlights={highlights}
            cleanLapsOnly={cleanLapsOnly}
            hoveredRiderId={hoveredRiderId}
            onHoverRider={handleHoverRider}
            onInspectRound={handleInspectRound}
            onInspectRider={handleInspectRider}
          />
        </div>
      </div>
    </div>
  );
}
