import { memo, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";

import type { Division, EventRow, SessionRow } from "../../data/types";
import { useGlideIndicator } from "../useGlideIndicator";
import { cityShortLabel } from "./overviewUtils";

const ROUND_SPRING = { type: "spring" as const, stiffness: 360, damping: 30, mass: 0.72 };

export const RoundStrip = memo(function RoundStrip({
  events,
  sessions,
  division,
  selectedEventId,
  hoveredEventId,
  onHoverEvent,
  onSelect,
}: {
  events: EventRow[];
  sessions: SessionRow[];
  division: Division;
  selectedEventId: string | null;
  hoveredEventId: string | null;
  onHoverEvent: (eventId: string | null) => void;
  onSelect: (eventId: string) => void;
}) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const glide = useGlideIndicator({ axis: "x", stretchFactor: 0.52, maxStretchPx: 44, durationMs: 320 });

  const sorted = useMemo(
    () => [...events].sort((a, b) => a.round_number - b.round_number),
    [events],
  );

  const divEvents = useMemo(
    () =>
      new Set(
        sessions
          .filter((s) => s.is_points_paying && s.championship_division === division)
          .map((s) => s.event_id),
      ),
    [sessions, division],
  );

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [selectedEventId]);

  // Glide smoothly on BOTH direct hover and linked hover from Trajectory / Ledger dots
  useEffect(() => {
    if (!hoveredEventId || hoveredEventId === selectedEventId) {
      glide.hide();
      return;
    }
    glide.moveToId(hoveredEventId);
  }, [hoveredEventId, selectedEventId, glide]);

  return (
    <div
      aria-label="Season rounds"
      className="space-y-1.5"
      onMouseLeave={() => onHoverEvent(null)}
    >
      <div className="sx-card px-2 py-2 sm:px-3">
        <div
          ref={glide.containerRef}
          className="sx-no-scrollbar relative flex snap-x items-center justify-between gap-1 overflow-x-auto"
        >
          {/* Single GPU-composited gliding hover capsule behind round buttons */}
          <div
            ref={glide.pillRef}
            aria-hidden="true"
            className="sx-glide-pill left-0 top-0 rounded-[15px]"
          />

          {sorted.map((ev) => {
            const isActive = ev.event_id === selectedEventId;
            const isLinkedHover = !isActive && ev.event_id === hoveredEventId;
            const matchesDivision = divEvents.has(ev.event_id);
            const isTriple = ev.format_type === "triple_crown";
            const isShowdown = ev.format_type === "east_west_showdown";
            const shortCity = cityShortLabel(ev.city_state || ev.event_name);
            const roundLabel = `R${ev.round_number}`;
            const register = glide.registerItem(ev.event_id);
            return (
              <button
                key={ev.event_id}
                ref={(el) => {
                  register(el);
                  if (isActive) activeRef.current = el;
                }}
                type="button"
                onClick={() => onSelect(ev.event_id)}
                onMouseEnter={() => {
                  if (!isActive) glide.moveToId(ev.event_id);
                  else glide.hide();
                  onHoverEvent(ev.event_id);
                }}
                onFocus={() => onHoverEvent(ev.event_id)}
                onBlur={() => onHoverEvent(null)}
                title={`${roundLabel} · ${ev.city_state || ev.event_name}${
                  isTriple ? " — Triple Crown" : isShowdown ? " — East/West Showdown" : ""
                }${!matchesDivision && division !== "450SX" ? ` (no ${division} points round)` : ""}`}
                aria-pressed={isActive}
                className="relative z-10 flex min-w-[46px] shrink-0 snap-center cursor-pointer flex-col items-center justify-center rounded-[15px] px-2 py-2 sm:min-w-[48px] sm:flex-1"
                style={{
                  color: isActive
                    ? "var(--sx-pill-active-ink)"
                    : matchesDivision
                      ? "var(--sx-ink)"
                      : "var(--sx-ink-3)",
                  opacity: isActive || isLinkedHover ? 1 : matchesDivision ? 1 : 0.56,
                }}
              >
                {isActive ? (
                  <motion.span
                    layoutId="sx-round-pill"
                    transition={ROUND_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[15px]"
                    style={{ background: "var(--sx-pill-active-bg)" }}
                  />
                ) : null}
                <span
                  className="tabular-nums relative z-10 text-[12px] font-semibold leading-none tracking-[-0.01em]"
                  style={{
                    color: isActive ? "var(--sx-pill-active-ink)" : undefined,
                  }}
                >
                  {roundLabel}
                </span>
                <span
                  className="relative z-10 mt-1.5 text-[9.5px] font-medium uppercase leading-none tracking-[0.06em]"
                  style={{
                    color: isActive ? "var(--sx-pill-active-ink)" : "var(--sx-ink-3)",
                    opacity: isActive ? 0.78 : 1,
                  }}
                >
                  {shortCity}
                </span>
                {(isTriple || isShowdown) && (
                  <span
                    aria-hidden="true"
                    className="relative z-10 mt-1 h-[3.5px] w-[3.5px] rounded-full"
                    style={{
                      background: isActive
                        ? "var(--sx-pill-active-ink)"
                        : isTriple
                          ? "var(--sx-amber)"
                          : "var(--sx-accent)",
                      opacity: isActive ? 0.78 : 0.9,
                    }}
                  />
                )}
                {!isTriple && !isShowdown && <span className="relative z-10 mt-1 h-[3.5px] w-[3.5px]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tiny inline legend explaining the round marker dots */}
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 px-2 text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[5px] w-[5px] rounded-full" style={{ background: "var(--sx-amber)" }} />
          Triple Crown
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[5px] w-[5px] rounded-full" style={{ background: "var(--sx-accent)" }} />
          East/West Showdown
        </span>
      </div>
    </div>
  );
});
