import { memo, useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import type {
  Division,
  EventRow,
  HoleshotConversion,
  SessionRow,
} from "../../data/types";
import { useGlideIndicator } from "../useGlideIndicator";
import { RiderAvatar } from "../identity/RiderAvatar";
import {
  formatDateEditorial,
  formatFormatTag,
  formatGapShort,
  formatLapShort,
  formatSegShort,
  oemColorVar,
  shortLastName,
  type SpotlightRider,
} from "./overviewUtils";

/** Memoized bank of thin parallel vertical tick marks — avoids re-rendering 130+ spans on unrelated hover. */
const VerticalTickMeter = memo(function VerticalTickMeter({
  ratio,
  ticks = 28,
  activeColor = "var(--sx-meter-active)",
  height = 14,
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

const PrecisionTickHistogram = memo(function PrecisionTickHistogram({
  bars,
  captionLeft,
  captionRight,
  helperNote,
}: {
  bars: { id: string; label: string; value: number; detail: string; accent?: boolean }[];
  captionLeft: string;
  captionRight: string;
  helperNote: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hovered = bars.find((b) => b.id === hoveredId) ?? null;

  return (
    <div
      className="relative rounded-[18px] p-4"
      style={{ background: "var(--sx-well)" }}
      onMouseLeave={() => setHoveredId(null)}
    >
      <div className="mb-3 flex min-h-[22px] items-center justify-between gap-2">
        <span className="sx-kicker">{captionLeft}</span>
        {hovered ? (
          <span
            className="tabular-nums rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              background: "var(--sx-tooltip-bg)",
              color: "var(--sx-tooltip-ink)",
              boxShadow: "var(--sx-shadow-float)",
            }}
          >
            {hovered.label} · {hovered.detail}
          </span>
        ) : (
          <span className="tabular-nums text-[11px] font-medium" style={{ color: "var(--sx-ink-3)" }}>
            {captionRight}
          </span>
        )}
      </div>

      <div className="flex h-[68px] items-end justify-between gap-1.5">
        {bars.map((b) => {
          const pct = Math.max(18, Math.min(100, Math.round(b.value * 100)));
          const isHot = hoveredId === b.id;
          return (
            <button
              key={b.id}
              type="button"
              title={`${b.label} — ${b.detail}`}
              onMouseEnter={() => setHoveredId(b.id)}
              onFocus={() => setHoveredId(b.id)}
              aria-label={`${b.label}: ${b.detail}`}
              className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1.5"
            >
              <span
                className="w-[4px] rounded-full"
                style={{
                  height: `${pct}%`,
                  background: isHot || b.accent
                    ? "var(--sx-meter-active)"
                    : "var(--sx-chart-p2)",
                  opacity: hoveredId && !isHot ? 0.42 : 1,
                }}
              />
              <span
                className="tabular-nums text-[9.5px] font-semibold uppercase tracking-[0.04em]"
                style={{ color: isHot ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
              >
                {b.label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
        {helperNote}
      </div>
    </div>
  );
});

export const RoundSpotlightCard = memo(function RoundSpotlightCard({
  event,
  session,
  division,
  isFallbackDivision,
  riders,
  hasSectors,
  holeshotStats,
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
  hasSectors: boolean;
  holeshotStats: HoleshotConversion | null;
  cleanLapsOnly: boolean;
  hoveredRiderId: string | null;
  onHoverRider: (riderId: string | null) => void;
  onInspectRound: (eventId: string) => void;
  onInspectRider: (riderId: string) => void;
}) {
  const [lastFocusedIdx, setLastFocusedIdx] = useState(0);
  const glide = useGlideIndicator({ axis: "y", stretchFactor: 0.3, maxStretchPx: 26, durationMs: 310 });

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

  // Single gliding pill tracks the focused/hovered Top-5 rider (works from BOTH direct & Ledger cross-hover!)
  useEffect(() => {
    if (hoveredIdx >= 0 && riders[hoveredIdx]) {
      glide.moveToId(riders[hoveredIdx].result.rider_id);
    } else if (focused) {
      glide.moveToId(focused.result.rider_id);
    } else {
      glide.hide();
    }
  }, [hoveredIdx, focused, riders, event?.event_id, glide]);

  const histBars = useMemo(() => {
    if (hasSectors && focused && focused.sectorMetrics.length) {
      return focused.sectorMetrics.map((sm) => ({
        id: sm.label,
        label: sm.label,
        value: sm.ratio,
        detail: `${formatSegShort(sm.avgMs)} · #${sm.rank}`,
        accent: sm.rank === 1,
      }));
    }
    return riders.map((r) => ({
      id: r.result.rider_id,
      label: `#${r.result.bike_number || r.result.position}`,
      value: r.paceRatio,
      detail: `${shortLastName(r.result.rider_name)} · ${formatLapShort(r.result.best_lap_ms)}`,
      accent: r.result.position === 1,
    }));
  }, [hasSectors, focused, riders]);

  if (!event) return null;

  const cityLabel = event.city_state || event.event_name.replace(/^\d{4}\s+/, "");
  const hsWinner = riders.find(
    (r) =>
      r.result.holeshot &&
      (r.result.holeshot_source === "official" || r.result.holeshot_source === "manual"),
  );

  const histCaptionLeft =
    hasSectors && focused
      ? `${shortLastName(focused.result.rider_name)} Sector Pace`
      : "Top 5 Best-Lap Index";
  const histCaptionRight = hasSectors
    ? `${cleanLapsOnly ? "Clean laps" : "All laps"} · LiveTime`
    : "No sector loop data";

  const hsWinPct = holeshotStats?.win_rate_pct ?? 0;
  const hsPodPct = holeshotStats?.podium_rate_pct ?? 0;
  const hsTop5Pct = holeshotStats?.top5_rate_pct ?? 0;

  return (
    <section
      className="sx-card flex h-full flex-col justify-between p-5 sm:p-6"
      onMouseLeave={() => onHoverRider(null)}
    >
      <div>
        {/* Header with explicit "Inspect Round" action */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="sx-kicker tabular-nums">
              R{String(event.round_number).padStart(2, "0")} · {formatFormatTag(event.format_type)}
              {isFallbackDivision && session ? ` · ${session.championship_division}` : ` · ${division}`}
            </div>
            <h2
              className="sx-venue-title mt-1.5"
              style={{ color: "var(--sx-ink)" }}
            >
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
                  HS · {shortLastName(hsWinner.result.rider_name)}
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
            const meterLabel = hasSectors
              ? `${result.rider_name} sector pace index`
              : `${result.rider_name} lap pace index`;
            const meterRatio = hasSectors && item.sectorMetrics.length
              ? item.sectorMetrics.reduce((a, b) => a + b.ratio, 0) / item.sectorMetrics.length
              : item.paceRatio;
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
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="truncate text-[14px] font-semibold tracking-[-0.015em]"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {result.rider_name}
                        </span>
                        {result.holeshot && (result.holeshot_source === "official" || result.holeshot_source === "manual") ? (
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

                  {/* Right-aligned timing & points + purely visual hover indicator arrow */}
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

                {/* Precision segmented vertical tick bar */}
                <div className="mt-2.5 flex items-center justify-between gap-3 pl-[46px]">
                  <VerticalTickMeter
                    ratio={meterRatio}
                    ticks={26}
                    height={10}
                    activeColor={isFocused ? "var(--sx-meter-active)" : "var(--sx-chart-p2)"}
                    label={meterLabel}
                    title={
                      hasSectors
                        ? `${shortLastName(result.rider_name)}: avg sector pace ${Math.round(meterRatio * 100)} / 100 vs fastest in Top 5`
                        : `${shortLastName(result.rider_name)}: best lap pace ${Math.round(meterRatio * 100)} / 100 vs fastest lap`
                    }
                  />
                  <span
                    className="tabular-nums shrink-0 text-[10px] font-semibold uppercase tracking-[0.05em]"
                    style={{ color: "var(--sx-ink-3)" }}
                    title={
                      hasSectors
                        ? "Average clean lap time; tick bar shows relative sector pace vs Top 5 leader"
                        : "Pace index out of 100 relative to fastest lap in round"
                    }
                  >
                    {hasSectors ? `AVG ${formatLapShort(item.avgCleanLapMs)}` : `PACE ${Math.round(meterRatio * 100)}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom precision meters */}
      <div className="mt-5 space-y-3">
        {histBars.length > 0 ? (
          <PrecisionTickHistogram
            bars={histBars}
            captionLeft={histCaptionLeft}
            captionRight={histCaptionRight}
            helperNote={
              hasSectors
                ? "Highlighted bars mark #1 avg split in Top 5. Hover a rider above to preview, or a loop (S1–S9) for exact avg time & rank."
                : "Bar height scales best lap vs round fastest. Hover any rider bar for exact lap time."
            }
          />
        ) : null}

        <div className="rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <span className="sx-kicker">Holeshot Conversion</span>
            <span className="tabular-nums text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
              {holeshotStats?.holeshot_races ?? 0} tracked starts
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Win", pct: hsWinPct },
              { label: "Podium", pct: hsPodPct },
              { label: "Top 5", pct: hsTop5Pct },
            ].map((m) => (
              <div key={m.label}>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[10.5px] font-medium" style={{ color: "var(--sx-ink-3)" }}>
                    {m.label}
                  </span>
                  <span
                    className="font-display tabular-nums text-[15px] font-semibold tracking-[-0.02em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {m.pct}%
                  </span>
                </div>
                <div className="mt-1.5">
                  <VerticalTickMeter
                    ratio={Math.max(0.05, m.pct / 100)}
                    ticks={12}
                    height={11}
                    label={`${m.label} holeshot conversion`}
                    title={`${m.pct}% of holeshot winners finished ${m.label === "Win" ? "P1" : m.label === "Podium" ? "Top 3" : "Top 5"}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
});
