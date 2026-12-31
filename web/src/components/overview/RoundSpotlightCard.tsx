import { memo, useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import type { Division, EventRow, SessionRow } from "../../data/types";
import { RiderAvatar } from "../identity/RiderAvatar";
import { useGlideIndicator } from "../useGlideIndicator";
import {
  formatDateEditorial,
  formatFormatTag,
  formatGapShort,
  formatLapShort,
  oemColorVar,
  shortLastName,
  type MainEventHighlights,
  type SpotlightRider,
} from "./overviewUtils";

/** Memoized bank of thin parallel vertical tick marks. */
const VerticalTickMeter = memo(function VerticalTickMeter({
  ratio,
  ticks = 26,
  activeColor = "var(--sx-meter-active)",
  height = 10,
  label,
  title,
}: {
  ratio: number;
  ticks?: number;
  activeColor?: string;
  height?: number;
  label: string;
  title?: string;
}) {
  const filled = Math.max(1, Math.min(ticks, Math.round(ratio * ticks)));
  return (
    <div
      className="flex items-center gap-[2px]"
      role="meter"
      aria-label={label}
      title={title ?? `${label}: ${Math.round(ratio * 100)} / 100`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
    >
      {Array.from({ length: ticks }, (_, idx) => (
        <span
          key={idx}
          className="block w-[2px] rounded-full"
          style={{
            height,
            background: idx < filled ? activeColor : "var(--sx-meter-idle)",
          }}
        />
      ))}
    </div>
  );
});

export const RoundSpotlightCard = memo(function RoundSpotlightCard({
  event,
  session,
  division,
  isFallbackDivision,
  riders,
  highlights,
  cleanLapsOnly,
  hoveredRiderId,
  onHoverRider,
  onInspectRound,
  onInspectRider,
}: {
  event: EventRow | null;
  session: SessionRow | null;
  division: Division;
  isFallbackDivision: boolean;
  riders: SpotlightRider[];
  highlights: MainEventHighlights;
  cleanLapsOnly: boolean;
  hoveredRiderId: string | null;
  onHoverRider: (riderId: string | null) => void;
  onInspectRound: (eventId: string) => void;
  onInspectRider: (riderId: string) => void;
}) {
  const [lastFocusedIdx, setLastFocusedIdx] = useState(0);
  const glide = useGlideIndicator({
    axis: "y",
    stretchFactor: 0.3,
    maxStretchPx: 26,
    durationMs: 310,
  });

  const hoveredIdx = hoveredRiderId
    ? riders.findIndex((r) => r.result.rider_id === hoveredRiderId)
    : -1;
  const safeIdx =
    hoveredIdx >= 0
      ? hoveredIdx
      : lastFocusedIdx < riders.length
        ? lastFocusedIdx
        : 0;
  const focused = riders[safeIdx];

  useEffect(() => {
    if (hoveredIdx >= 0 && riders[hoveredIdx]) {
      glide.moveToId(riders[hoveredIdx].result.rider_id);
    } else if (focused) {
      glide.moveToId(focused.result.rider_id);
    } else {
      glide.hide();
    }
  }, [hoveredIdx, focused, riders, event?.event_id, glide]);

  if (!event) return null;

  const cityLabel = event.city_state || event.event_name.replace(/^\d{4}\s+/, "");
  const hsWinner = highlights.holeshot;
  const fastestSingle = highlights.fastestSingle;
  const fastestAvg = highlights.fastestAvg;

  return (
    <section
      className="sx-card flex flex-col justify-between p-5 sm:p-6"
      onMouseLeave={() => onHoverRider(null)}
    >
      <div>
        {/* Header with explicit "Inspect Round" action */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="sx-kicker tabular-nums">
              R{String(event.round_number).padStart(2, "0")} · {formatFormatTag(event.format_type)}
              {isFallbackDivision && session
                ? ` · ${session.championship_division}`
                : ` · ${division}`}
            </div>
            <h2 className="sx-venue-title mt-1.5" style={{ color: "var(--sx-ink)" }}>
              {cityLabel}
            </h2>
            <div
              className="tabular-nums mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium"
              style={{ color: "var(--sx-ink-3)" }}
            >
              <span>{formatDateEditorial(event.event_date)}</span>
              {hsWinner ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-[1px] text-[10px] font-semibold uppercase tracking-[0.05em]"
                  style={{
                    background: "var(--sx-surface-subtle)",
                    color: "var(--sx-ink-2)",
                  }}
                >
                  HS · {shortLastName(hsWinner.rider_name)}
                </span>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onInspectRound(event.event_id)}
            className="sx-btn-ghost inline-flex shrink-0 cursor-pointer items-center gap-1 px-3 py-1.5 text-[11.5px] font-semibold"
            style={{ color: "var(--sx-ink-2)" }}
          >
            <span>Inspect Round</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>

        {/* Full-row clickable Top-5 rows with single GPU-composited gliding highlight */}
        <div ref={glide.containerRef} className="relative space-y-1">
          <div
            ref={glide.pillRef}
            aria-hidden="true"
            className="sx-glide-pill sx-glide-pill-ledger left-0 top-0 rounded-[16px]"
          />
          {riders.map((item, idx) => {
            const { result } = item;
            const isFocused = idx === safeIdx;
            const meterRatio = item.paceRatio;
            return (
              <button
                key={result.rider_id}
                ref={glide.registerItem(result.rider_id)}
                type="button"
                onClick={() => {
                  setLastFocusedIdx(idx);
                  onInspectRider(result.rider_id);
                }}
                onMouseEnter={() => {
                  glide.moveToId(result.rider_id);
                  setLastFocusedIdx(idx);
                  onHoverRider(result.rider_id);
                }}
                onFocus={() => {
                  setLastFocusedIdx(idx);
                  onHoverRider(result.rider_id);
                }}
                aria-label={`Inspect ${result.rider_name}, P${result.position}`}
                className="group relative z-10 block w-full cursor-pointer rounded-[16px] px-3 py-3 text-left"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="sx-pos-num w-[36px] shrink-0"
                      style={{
                        color: result.position === 1 ? "var(--sx-ink)" : "var(--sx-ink-3)",
                      }}
                    >
                      {String(result.position).padStart(2, "0")}
                    </span>

                    <RiderAvatar
                      riderId={result.rider_id}
                      riderName={result.rider_name}
                      number={result.bike_number || result.position}
                      oem={result.oem}
                      division={session?.championship_division ?? division}
                      size="sm"
                      eager
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="truncate text-[14px] font-semibold tracking-[-0.015em]"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {result.rider_name}
                        </span>
                        {result.holeshot &&
                        (result.holeshot_source === "official" ||
                          result.holeshot_source === "manual") ? (
                          <span
                            className="shrink-0 rounded-full px-1.5 py-[1px] text-[9.5px] font-bold uppercase tracking-[0.06em]"
                            style={{
                              background: "var(--sx-pill-active-bg)",
                              color: "var(--sx-pill-active-ink)",
                            }}
                          >
                            HS
                          </span>
                        ) : null}
                      </div>
                      <div
                        className="tabular-nums mt-0.5 flex items-center gap-1.5 text-[11px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-[2px] shrink-0 rounded-full"
                          style={{ background: oemColorVar(result.oem) }}
                        />
                        <span>
                          {result.oem} · Best {formatLapShort(result.best_lap_ms)}
                          {item.posDelta !== null && item.posDelta !== 0
                            ? ` · Q${item.qualPos} ${item.posDelta > 0 ? `+${item.posDelta}` : item.posDelta}`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right-aligned timing & points */}
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <div
                        className="font-mono-tab text-[13px] font-semibold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {formatGapShort(result.gap_leader_ms, result.position)}
                      </div>
                      <div
                        className="tabular-nums mt-0.5 text-[10.5px] font-medium"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        +{result.points_earned} pts
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 items-center justify-center rounded-full opacity-0 transition-opacity duration-100 group-hover:opacity-90 group-focus-visible:opacity-90"
                      style={{ color: "var(--sx-ink-2)" }}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                  </div>
                </div>

                {/* Precision pace tick bar */}
                <div className="mt-2.5 flex items-center justify-between gap-3 pl-[46px]">
                  <VerticalTickMeter
                    ratio={meterRatio}
                    ticks={26}
                    height={10}
                    activeColor={isFocused ? "var(--sx-meter-active)" : "var(--sx-chart-p2)"}
                    label={`${result.rider_name} lap pace index`}
                    title={`${shortLastName(result.rider_name)}: best lap pace ${Math.round(meterRatio * 100)} / 100 vs fastest lap`}
                  />
                  <span
                    className="tabular-nums shrink-0 text-[10px] font-semibold uppercase tracking-[0.05em]"
                    style={{ color: "var(--sx-ink-3)" }}
                    title="Average clean lap time"
                  >
                    AVG {formatLapShort(item.avgCleanLapMs)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Event Highlights Strip — clicks into RoundDrawer for Heats, LCQ, Qualifying & Gate Picks */}
      <button
        type="button"
        onClick={() => onInspectRound(event.event_id)}
        className="group mt-5 block w-full cursor-pointer rounded-[18px] p-4 text-left transition-colors hover:bg-[var(--sx-surface-hover)]"
        style={{ background: "var(--sx-well)" }}
        aria-label="Open full round details including heats, LCQ, qualifying, and gate picks"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="sx-kicker">Main Event Highlights</span>
          <span
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold"
            style={{ color: "var(--sx-ink-3)" }}
          >
            Heats, Qual &amp; Gates
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Holeshot */}
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Holeshot
            </div>
            {hsWinner ? (
              <div className="mt-1">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-[2px] shrink-0 rounded-full"
                    style={{ background: oemColorVar(hsWinner.oem) }}
                  />
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {shortLastName(hsWinner.rider_name)}
                  </span>
                </div>
                <div className="font-mono-tab mt-0.5 text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  #{hsWinner.bike_number || hsWinner.position} · P{hsWinner.position} Fin
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                Not published
              </div>
            )}
          </div>

          {/* Fastest Single Lap */}
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Fastest Lap
            </div>
            {fastestSingle ? (
              <div className="mt-1">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-[2px] shrink-0 rounded-full"
                    style={{ background: oemColorVar(fastestSingle.rider.oem) }}
                  />
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {shortLastName(fastestSingle.rider.rider_name)}
                  </span>
                </div>
                <div className="font-mono-tab mt-0.5 text-[11px]" style={{ color: "var(--sx-ink-2)" }}>
                  {formatLapShort(fastestSingle.lapMs)}
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                —
              </div>
            )}
          </div>

          {/* Fastest Average Lap */}
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Fastest Avg ({cleanLapsOnly ? "Clean" : "All"})
            </div>
            {fastestAvg ? (
              <div className="mt-1">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-[2px] shrink-0 rounded-full"
                    style={{ background: oemColorVar(fastestAvg.rider.oem) }}
                  />
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {shortLastName(fastestAvg.rider.rider_name)}
                  </span>
                </div>
                <div className="font-mono-tab mt-0.5 text-[11px]" style={{ color: "var(--sx-ink-2)" }}>
                  {formatLapShort(fastestAvg.avgMs)}
                </div>
              </div>
            ) : (
              <div className="mt-1 text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                —
              </div>
            )}
          </div>
        </div>
      </button>
    </section>
  );
});
