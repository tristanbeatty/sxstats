import { memo, useEffect, useMemo } from "react";
import { ArrowUpRight } from "lucide-react";

import { resolveStadium } from "../../data/stadiums";
import type { Division, EventRow, ResultRow, SessionRow } from "../../data/types";
import { RiderAvatar } from "../identity/RiderAvatar";
import { useGlideIndicator } from "../useGlideIndicator";
import {
  findPointsPayingSession,
  formatDateEditorial,
  formatFormatTag,
  oemColorVar,
  shortLastName,
} from "./overviewUtils";

/**
 * Full 17-round interactive schedule paired alongside the US Tour Map on SchedulePage.
 * Linked bidirectionally with map pins via hover/select, displays winner & holeshot,
 * and opens RoundDrawer on click.
 */
export const ScheduleCard = memo(function ScheduleCard({
  season,
  division,
  events,
  sessions,
  results,
  selectedEventId,
  hoveredEventId,
  onHoverEvent,
  onSelectEvent,
  onInspectRound,
}: {
  season: number;
  division: Division;
  events: EventRow[];
  sessions: SessionRow[];
  results: ResultRow[];
  selectedEventId: string | null;
  hoveredEventId: string | null;
  onHoverEvent: (eventId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
  onInspectRound: (eventId: string) => void;
}) {
  const glide = useGlideIndicator({
    axis: "y",
    stretchFactor: 0.28,
    maxStretchPx: 22,
    durationMs: 300,
  });

  const sorted = useMemo(
    () => [...events].sort((a, b) => a.round_number - b.round_number),
    [events],
  );

  const rowMeta = useMemo(() => {
    const map = new Map<
      string,
      {
        winner: ResultRow | null;
        holeshot: ResultRow | null;
        sessDiv: string;
        isFallback: boolean;
      }
    >();
    for (const ev of sorted) {
      const { session, isFallbackDivision } = findPointsPayingSession(
        ev.event_id,
        division,
        sessions,
      );
      const sessResults = session
        ? results.filter((r) => r.session_id === session.session_id)
        : [];
      const winner = sessResults.find((r) => r.position === 1) ?? null;
      const holeshot =
        sessResults.find(
          (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
        ) ?? null;
      map.set(ev.event_id, {
        winner,
        holeshot,
        sessDiv: session?.championship_division ?? division,
        isFallback: isFallbackDivision,
      });
    }
    return map;
  }, [sorted, division, sessions, results]);

  useEffect(() => {
    glide.moveToId(hoveredEventId);
  }, [hoveredEventId, glide]);

  return (
    <section
      className="sx-card p-5 sm:p-6"
      onMouseLeave={() => onHoverEvent(null)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="sx-kicker">
            {season} {division} Calendar
          </div>
          <h2
            className="font-display mt-1 text-[20px] font-bold tracking-[-0.02em]"
            style={{ color: "var(--sx-ink)" }}
          >
            {sorted.length}-Round Schedule &amp; Results
          </h2>
        </div>
        <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
          Hover to sync map · Click to open Round Drawer
        </span>
      </div>

      <div ref={glide.containerRef} className="relative space-y-0.5">
        <div
          ref={glide.pillRef}
          aria-hidden="true"
          className="sx-glide-pill sx-glide-pill-ledger left-0 top-0 rounded-[14px]"
        />
        {sorted.map((ev) => {
          const isSelected = ev.event_id === selectedEventId;
          const isDimmed = Boolean(hoveredEventId) && hoveredEventId !== ev.event_id;
          const st = resolveStadium(ev.city_state || ev.venue || ev.event_name);
          const meta = rowMeta.get(ev.event_id);
          const winner = meta?.winner ?? null;
          const holeshot = meta?.holeshot ?? null;
          const isSpecial = ev.format_type !== "standard_sx";

          return (
            <button
              key={ev.event_id}
              ref={glide.registerItem(ev.event_id)}
              type="button"
              onMouseEnter={() => {
                glide.moveToId(ev.event_id);
                onHoverEvent(ev.event_id);
              }}
              onFocus={() => onHoverEvent(ev.event_id)}
              onClick={() => {
                onSelectEvent(ev.event_id);
                onInspectRound(ev.event_id);
              }}
              className="group relative z-10 grid w-full cursor-pointer grid-cols-[42px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[14px] px-2.5 py-2.5 text-left"
              style={{
                opacity: isDimmed ? 0.68 : 1,
                background: isSelected ? "var(--sx-surface-wash)" : undefined,
                transition: "opacity 200ms ease",
              }}
            >
              {/* Round badge */}
              <span
                className="font-mono-tab flex h-8 w-10 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold"
                style={{
                  background: isSelected ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                  color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                }}
              >
                R{String(ev.round_number).padStart(2, "0")}
              </span>

              {/* Venue / city / date / holeshot */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="truncate text-[13.5px] font-semibold tracking-[-0.01em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {st?.stadium ?? ev.venue ?? ev.city_state}
                  </span>
                  {isSpecial ? (
                    <span
                      className="shrink-0 rounded-full px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.05em]"
                      style={{
                        background:
                          ev.format_type === "triple_crown"
                            ? "var(--sx-amber-bg)"
                            : "var(--sx-accent-bg)",
                        color:
                          ev.format_type === "triple_crown"
                            ? "var(--sx-amber)"
                            : "var(--sx-accent)",
                      }}
                    >
                      {formatFormatTag(ev.format_type)}
                    </span>
                  ) : null}
                  {holeshot ? (
                    <span
                      className="hidden shrink-0 rounded-full px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.04em] md:inline-flex"
                      style={{
                        background: "var(--sx-well)",
                        color: "var(--sx-ink-2)",
                      }}
                    >
                      HS · {shortLastName(holeshot.rider_name)}
                    </span>
                  ) : null}
                </div>
                <div
                  className="tabular-nums mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px]"
                  style={{ color: "var(--sx-ink-3)" }}
                >
                  <span>
                    {st ? `${st.cityLabel}, ${st.state}` : ev.city_state || ev.event_name}
                  </span>
                  <span>·</span>
                  <span>{formatDateEditorial(ev.event_date)}</span>
                  {st ? (
                    <>
                      <span>·</span>
                      <span>{st.roofHint}</span>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Winner preview with unboxed RiderAvatar + inspect arrow */}
              <div className="flex shrink-0 items-center gap-2.5">
                {winner ? (
                  <div className="hidden items-center gap-2 sm:flex">
                    <RiderAvatar
                      riderId={winner.rider_id}
                      riderName={winner.rider_name}
                      number={winner.bike_number || 1}
                      oem={winner.oem}
                      division={meta?.sessDiv ?? division}
                      size="xs"
                    />
                    <div className="w-[78px] text-right">
                      <div
                        className="truncate text-[12px] font-semibold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {shortLastName(winner.rider_name)}
                      </div>
                      <div
                        className="mt-0.5 flex items-center justify-end gap-1 text-[10px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-[2px] rounded-full"
                          style={{ background: oemColorVar(winner.oem) }}
                        />
                        <span>
                          {meta?.isFallback ? meta.sessDiv.replace("SX-", "") : winner.oem}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="hidden text-[11px] sm:inline" style={{ color: "var(--sx-ink-3)" }}>
                    —
                  </span>
                )}
                <ArrowUpRight
                  className="h-3.5 w-3.5 opacity-0 transition-opacity duration-100 group-hover:opacity-80 group-focus-visible:opacity-80"
                  style={{ color: "var(--sx-ink-2)" }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
