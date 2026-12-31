import { Suspense, lazy, useMemo, useState } from "react";
import { motion } from "motion/react";

import {
  PRESEASON_EVENTS_2027,
  PRESEASON_ROSTER_2027,
  PRESEASON_SEASON,
  preSeasonEventsAsEventRows,
} from "../../data/preseason2027";
import { resolveStadium } from "../../data/stadiums";
import type { Division } from "../../data/types";
import { Pill } from "../Primitives";
import { formatDateEditorial, formatFormatTag } from "../overview/overviewUtils";
import { PreSeasonRosterCard } from "./PreSeasonRosterCard";

const loadTourMap = () =>
  import("../overview/TourMapCard").then((m) => ({ default: m.TourMapCard }));
const LazyTourMapCard = lazy(loadTourMap);

const TOGGLE_SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.72 };

export function PreSeasonPitBoard({ division }: { division: Division }) {
  const [view, setView] = useState<"schedule" | "map">("schedule");
  const [selectedEventId, setSelectedEventId] = useState<string>(
    PRESEASON_EVENTS_2027[0].event_id,
  );
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);

  const mapEvents = useMemo(() => preSeasonEventsAsEventRows(), []);
  const movesCount = useMemo(
    () => PRESEASON_ROSTER_2027.filter((r) => r.move_type !== "stay").length,
    [],
  );

  return (
    <div className="space-y-6">
      {/* Compact Pre-Season Banner Strip */}
      <div className="sx-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="amber">Pre-Season · No Race Data Yet</Pill>
            <span className="sx-kicker">2027 AMA Supercross Preview</span>
          </div>
          <p className="text-[12.5px]" style={{ color: "var(--sx-ink-2)" }}>
            17-round schedule (new stops in San Antonio &amp; Baltimore) plus tracked off-season rider, team, and OEM moves. East/West regional splits remain marked TBD.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-5 text-right">
          <div>
            <div className="sx-kicker">Rounds</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_EVENTS_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Riders</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_ROSTER_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Moves</div>
            <div className="font-display tabular-nums text-[24px] font-bold leading-none" style={{ color: "var(--sx-accent)" }}>
              {movesCount}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Schedule | Tour Map left, Filterable Roster right */}
      <div className="grid items-start gap-6 xl:grid-cols-[1.08fr_1.12fr]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3 px-1">
            <span className="sx-kicker">
              2027 Calendar · {view === "map" ? "US Tour Map" : "17 Rounds"}
            </span>
            <div
              role="tablist"
              aria-label="2027 Pre-Season calendar view"
              className="sx-capsule inline-flex shrink-0 items-center p-1"
            >
              {(
                [
                  { id: "schedule", label: "Schedule" },
                  { id: "map", label: "Tour Map" },
                ] as const
              ).map((opt) => {
                const active = view === opt.id;
                return (
                  <button
                    key={opt.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onMouseEnter={() => {
                      if (opt.id === "map") void loadTourMap();
                    }}
                    onClick={() => setView(opt.id)}
                    className="relative cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold"
                    style={{
                      color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                    }}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sx-2027-view-pill"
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
          </div>

          {view === "map" ? (
            <Suspense
              fallback={<div className="sx-skeleton h-[460px] w-full rounded-[22px]" />}
            >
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
          ) : null}

          <section className="sx-card p-5">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2
                className="font-display text-[20px] font-bold"
                style={{ color: "var(--sx-ink)" }}
              >
                2027 Schedule
              </h2>
              <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                Regions TBD / Pre-Season
              </span>
            </div>
            <div className="space-y-1">
              {PRESEASON_EVENTS_2027.map((ev) => {
                const isSelected = ev.event_id === selectedEventId;
                const st = resolveStadium(ev.city_state);
                return (
                  <button
                    key={ev.event_id}
                    type="button"
                    onMouseEnter={() => setHoveredEventId(ev.event_id)}
                    onMouseLeave={() => setHoveredEventId(null)}
                    onClick={() => setSelectedEventId(ev.event_id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[13px] px-3 py-2.5 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                    style={{
                      background: isSelected ? "var(--sx-well)" : "transparent",
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="font-mono-tab flex h-7 w-9 shrink-0 items-center justify-center rounded-[9px] text-[10.5px] font-bold"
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
                            className="truncate text-[13px] font-semibold"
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
                      className="hidden shrink-0 text-[10.5px] sm:inline"
                      style={{ color: "var(--sx-ink-3)" }}
                    >
                      TBD
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="min-w-0">
          <PreSeasonRosterCard
            compact
            title="Riders, Teams & Bike Changes"
            initialDivision="ALL"
          />
        </div>
      </div>
    </div>
  );
}
