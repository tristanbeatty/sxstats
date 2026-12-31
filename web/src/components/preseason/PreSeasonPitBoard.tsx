import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import {
  PRESEASON_EVENTS_2027,
  PRESEASON_ROSTER_2027,
  formatMoveBadge,
} from "../../data/preseason2027";
import { resolveStadium } from "../../data/stadiums";
import { Pill } from "../Primitives";
import { RiderAvatar } from "../identity/RiderAvatar";
import { OemBadge } from "../identity/OemBadge";
import { formatDateEditorial, formatFormatTag, oemColorVar } from "../overview/overviewUtils";

/**
 * Focused 2027 Pre-Season Pit Board:
 * - Season summary banner
 * - Next-up & milestone schedule highlights (links to dedicated Schedule page)
 * - Key off-season moves (links to reorganized Riders directory)
 */
export function PreSeasonPitBoard() {
  const highlights = useMemo(() => {
    const picked = PRESEASON_EVENTS_2027.filter(
      (e) =>
        e.round_number === 1 ||
        e.round_number === 2 ||
        e.badge === "New Venue" ||
        e.badge === "Triple Crown" ||
        e.badge === "Finale",
    );
    return picked.slice(0, 6);
  }, []);

  const keyMoves = useMemo(
    () => PRESEASON_ROSTER_2027.filter((r) => r.move_type !== "stay").slice(0, 8),
    [],
  );

  const movesCount = useMemo(
    () => PRESEASON_ROSTER_2027.filter((r) => r.move_type !== "stay").length,
    [],
  );

  return (
    <div className="space-y-6">
      {/* Compact Season Summary Banner */}
      <div className="sx-card flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="amber">Pre-Season · No Race Data Yet</Pill>
            <span className="sx-kicker">2027 AMA Supercross Preview</span>
          </div>
          <p className="text-[12.5px]" style={{ color: "var(--sx-ink-2)" }}>
            17-round schedule (new stops in San Antonio &amp; Baltimore) plus tracked off-season rider, team, and OEM moves. East/West regional splits remain marked TBD.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-6 text-right">
          <div>
            <div className="sx-kicker">Rounds</div>
            <div className="font-display tabular-nums text-[26px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_EVENTS_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Riders</div>
            <div className="font-display tabular-nums text-[26px] font-bold leading-none" style={{ color: "var(--sx-ink)" }}>
              {PRESEASON_ROSTER_2027.length}
            </div>
          </div>
          <div>
            <div className="sx-kicker">Moves</div>
            <div className="font-display tabular-nums text-[26px] font-bold leading-none" style={{ color: "var(--sx-accent)" }}>
              {movesCount}
            </div>
          </div>
        </div>
      </div>

      {/* Focused 2-Column Preview */}
      <div className="grid items-start gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        {/* Next-Up & Key Schedule Highlights */}
        <section className="sx-card p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="sx-kicker">Next-Up &amp; Milestones</div>
              <h2
                className="font-display mt-1 text-[22px] font-bold tracking-[-0.015em]"
                style={{ color: "var(--sx-ink)" }}
              >
                2027 Schedule Highlights
              </h2>
            </div>
            <Link
              to="/schedule"
              className="sx-btn-ghost inline-flex shrink-0 items-center gap-1 px-3 py-1.5 text-[11.5px] font-semibold"
              style={{ color: "var(--sx-ink-2)" }}
            >
              <span>Full Schedule &amp; Map</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-1.5">
            {highlights.map((ev) => {
              const st = resolveStadium(ev.city_state);
              return (
                <Link
                  key={ev.event_id}
                  to="/schedule"
                  className="flex items-center justify-between gap-3 rounded-[14px] px-3.5 py-3 transition-colors hover:bg-[var(--sx-surface-hover)]"
                  style={{ background: "var(--sx-well)" }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="font-mono-tab flex h-8 w-10 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold"
                      style={{
                        background:
                          ev.round_number === 1
                            ? "var(--sx-pill-active-bg)"
                            : "var(--sx-surface)",
                        color:
                          ev.round_number === 1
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
                        {formatFormatTag(ev.format_type)}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--sx-ink-3)" }} />
                </Link>
              );
            })}
          </div>
        </section>

        {/* Key Off-Season Moves */}
        <section className="sx-card p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="sx-kicker">Silly Season Tracker</div>
              <h2
                className="font-display mt-1 text-[22px] font-bold tracking-[-0.015em]"
                style={{ color: "var(--sx-ink)" }}
              >
                Key Off-Season Moves
              </h2>
            </div>
            <Link
              to="/riders"
              className="sx-btn-ghost inline-flex shrink-0 items-center gap-1 px-3 py-1.5 text-[11.5px] font-semibold"
              style={{ color: "var(--sx-ink-2)" }}
            >
              <span>Full 2027 Roster</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {keyMoves.map((rider) => {
              const moveLabel = formatMoveBadge(rider);
              return (
                <Link
                  key={rider.rider_id}
                  to="/riders"
                  className="relative flex items-center gap-3 overflow-hidden rounded-[14px] px-3 py-2.5 transition-colors hover:bg-[var(--sx-surface-hover)]"
                  style={{ background: "var(--sx-well)" }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full"
                    style={{ background: oemColorVar(rider.oem) }}
                  />
                  <div className="pl-1">
                    <RiderAvatar
                      riderId={rider.rider_id}
                      riderName={rider.name}
                      number={rider.number === "TBD" ? "?" : rider.number}
                      oem={rider.oem}
                      division={rider.division === "250SX-TBD" ? "250SX-East" : rider.division}
                      size="sm"
                      eager
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="truncate text-[13px] font-semibold"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rider.name}
                      </span>
                      <OemBadge oem={rider.oem} />
                    </div>
                    <div className="truncate text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                      {rider.team}
                    </div>
                    {moveLabel ? (
                      <div
                        className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold"
                        style={{ color: "var(--sx-accent)" }}
                      >
                        <ArrowRight className="h-3 w-3 shrink-0" />
                        <span className="truncate">{moveLabel}</span>
                      </div>
                    ) : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
