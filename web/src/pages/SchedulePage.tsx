import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";

import { useAppData } from "../components/AppContext";
import { EmptyState, PageHeader, Pill, SkeletonCard } from "../components/Primitives";
import { ScheduleCard } from "../components/overview/ScheduleCard";
import { formatDateEditorial, formatFormatTag } from "../components/overview/overviewUtils";
import {
  PRESEASON_EVENTS_2027,
  PRESEASON_SEASON,
  preSeasonEventsAsEventRows,
} from "../data/preseason2027";
import { resolveStadium } from "../data/stadiums";
import { getCachedSeasonResults } from "../data/loader";
import type { ResultRow } from "../data/types";
import { useAppStore } from "../store/useAppStore";

const LazyTourMapCard = lazy(() =>
  import("../components/overview/TourMapCard").then((m) => ({ default: m.TourMapCard })),
);

function PreSeasonScheduleView() {
  const division = useAppStore((s) => s.division);
  const [selectedEventId, setSelectedEventId] = useState(PRESEASON_EVENTS_2027[0].event_id);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const mapEvents = useMemo(() => preSeasonEventsAsEventRows(), []);
  const newVenues = useMemo(
    () => PRESEASON_EVENTS_2027.filter((e) => e.badge === "New Venue").length,
    [],
  );
  const tripleCrowns = useMemo(
    () => PRESEASON_EVENTS_2027.filter((e) => e.format_type === "triple_crown").length,
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader subtitle="Published 2027 17-round tour map including new stops in San Antonio (SAT) and Baltimore (BAL)" />

      <div className="sx-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Pill tone="amber">Pre-Season Calendar</Pill>
          <span className="text-[12.5px]" style={{ color: "var(--sx-ink-2)" }}>
            East/West regional assignments remain TBD until official AMA release.
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-6 text-right">
          <div>
            <div className="sx-kicker">Rounds</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_EVENTS_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">New Stops</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-accent)" }}>
              {newVenues}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Triple Crowns</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-amber)" }}>
              {tripleCrowns}
            </div>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[1.04fr_0.96fr]">
        <div className="min-w-0 xl:sticky xl:top-6">
          <Suspense fallback={<div className="sx-skeleton h-[460px] w-full rounded-[22px]" />}>
            <LazyTourMapCard
              season={PRESEASON_SEASON}
              division={division}
              events={mapEvents}
              sessions={[]}
              results={[]}
              selectedEventId={selectedEventId}
              hoveredEventId={hoveredEventId}
              onHoverEvent={setHoveredEventId}
              onSelectEvent={setSelectedEventId}
              onInspectRound={setSelectedEventId}
            />
          </Suspense>
        </div>

        <section className="sx-card min-w-0 p-5 sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <div className="sx-kicker">2027 AMA Supercross</div>
              <h2
                className="font-display mt-1 text-[20px] font-bold tracking-[-0.02em]"
                style={{ color: "var(--sx-ink)" }}
              >
                17-Round Tour Schedule
              </h2>
            </div>
            <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
              Regions TBD
            </span>
          </div>

          <div className="space-y-1">
            {PRESEASON_EVENTS_2027.map((ev) => {
              const isSelected = ev.event_id === selectedEventId;
              const isDimmed = Boolean(hoveredEventId) && hoveredEventId !== ev.event_id;
              const st = resolveStadium(ev.city_state);
              return (
                <button
                  key={ev.event_id}
                  type="button"
                  onMouseEnter={() => setHoveredEventId(ev.event_id)}
                  onMouseLeave={() => setHoveredEventId(null)}
                  onClick={() => setSelectedEventId(ev.event_id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left transition-opacity duration-150 hover:bg-[var(--sx-surface-wash)]"
                  style={{
                    background: isSelected ? "var(--sx-well)" : "transparent",
                    opacity: isDimmed ? 0.68 : 1,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="font-mono-tab flex h-8 w-10 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold"
                      style={{
                        background: isSelected
                          ? "var(--sx-pill-active-bg)"
                          : "var(--sx-well)",
                        color: isSelected
                          ? "var(--sx-pill-active-ink)"
                          : "var(--sx-ink-2)",
                      }}
                    >
                      R{String(ev.round_number).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="truncate text-[13.5px] font-semibold"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {ev.venue}
                        </span>
                        {ev.badge ? (
                          <Pill
                            tone={
                              ev.badge === "New Venue"
                                ? "blue"
                                : ev.badge === "Triple Crown"
                                  ? "amber"
                                  : "neutral"
                            }
                          >
                            {ev.badge}
                          </Pill>
                        ) : null}
                      </div>
                      <div
                        className="tabular-nums mt-0.5 text-[11px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        {ev.city_state}
                        {st ? `, ${st.state}` : ""} · {formatDateEditorial(ev.event_date)} ·{" "}
                        {ev.roof_type} · {formatFormatTag(ev.format_type)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline"
                    style={{
                      background: "var(--sx-surface-subtle)",
                      color: "var(--sx-ink-3)",
                    }}
                  >
                    TBD
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

export function SchedulePage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);

  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [loading, setLoading] = useState(() => !getCachedSeasonResults(season));
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);

  useEffect(() => {
    if (season === PRESEASON_SEASON) {
      setLoading(false);
      return;
    }
    let active = true;
    const cached = getCachedSeasonResults(season);
    if (cached) {
      setResults(cached.results);
      setLoading(false);
    } else {
      setLoading(true);
    }
    loadEffectiveSeasonResults(season)
      .then((rb) => {
        if (!active) return;
        setResults(rb.results);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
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
    if (!selectedEventId || !seasonEvents.some((e) => e.event_id === selectedEventId)) {
      const latest = [...seasonEvents].sort(
        (a, b) => b.event_date.localeCompare(a.event_date) || b.round_number - a.round_number,
      )[0];
      setSelectedEventId(latest.event_id);
    }
  }, [seasonEvents, selectedEventId]);

  const handleInspectRound = useCallback(
    (eventId: string) => openDrawer({ kind: "round", eventId }),
    [openDrawer],
  );

  const formatCounts = useMemo(() => {
    const tc = seasonEvents.filter((e) => e.format_type === "triple_crown").length;
    const sd = seasonEvents.filter((e) => e.format_type === "east_west_showdown").length;
    return { tc, sd };
  }, [seasonEvents]);

  if (season === PRESEASON_SEASON) {
    return <PreSeasonScheduleView />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        subtitle={`${season} ${division} interactive US tour map and full ${seasonEvents.length}-round results calendar`}
      />

      {loading ? (
        <SkeletonCard height={500} />
      ) : !seasonEvents.length ? (
        <EmptyState title="No schedule events" body="Select another season in the header." />
      ) : (
        <>
          <div className="sx-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3 text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
              <span>Click any round row or map pin to open the Round Drawer.</span>
            </div>
            <div className="flex shrink-0 items-center gap-6 text-right">
              <div>
                <div className="sx-kicker">Rounds</div>
                <div className="font-display tabular-nums text-[22px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
                  {seasonEvents.length}
                </div>
              </div>
              <div>
                <div className="sx-kicker">Triple Crowns</div>
                <div className="font-display tabular-nums text-[22px] font-bold leading-none" style={{ color: "var(--sx-amber)" }}>
                  {formatCounts.tc}
                </div>
              </div>
              <div>
                <div className="sx-kicker">Showdowns</div>
                <div className="font-display tabular-nums text-[22px] font-bold leading-none" style={{ color: "var(--sx-accent)" }}>
                  {formatCounts.sd}
                </div>
              </div>
            </div>
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[1.04fr_0.96fr]">
            <div className="min-w-0 xl:sticky xl:top-6">
              <Suspense fallback={<div className="sx-skeleton h-[460px] w-full rounded-[22px]" />}>
                <LazyTourMapCard
                  season={season}
                  division={division}
                  events={seasonEvents}
                  sessions={seasonSessions}
                  results={results}
                  selectedEventId={selectedEventId}
                  hoveredEventId={hoveredEventId}
                  onHoverEvent={setHoveredEventId}
                  onSelectEvent={setSelectedEventId}
                  onInspectRound={handleInspectRound}
                />
              </Suspense>
            </div>

            <div className="min-w-0">
              <ScheduleCard
                season={season}
                division={division}
                events={seasonEvents}
                sessions={seasonSessions}
                results={results}
                selectedEventId={selectedEventId}
                hoveredEventId={hoveredEventId}
                onHoverEvent={setHoveredEventId}
                onSelectEvent={setSelectedEventId}
                onInspectRound={handleInspectRound}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
