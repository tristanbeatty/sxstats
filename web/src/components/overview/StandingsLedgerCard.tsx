import { memo, useEffect } from "react";

import type { Division } from "../../data/types";
import { useGlideIndicator } from "../useGlideIndicator";
import { RiderAvatar } from "../identity/RiderAvatar";
import {
  oemColorVar,
  tierColorVar,
  type FinishTier,
  type RiderLedgerEntry,
} from "./overviewUtils";

const TIER_LEGEND: { tier: FinishTier; label: string; samplePos?: number }[] = [
  { tier: "win", label: "W" },
  { tier: "podium", label: "P2–3" },
  { tier: "top5", label: "T5" },
  { tier: "top10", label: "P6+", samplePos: 6 },
  { tier: "dnf", label: "DNF" },
  { tier: "empty", label: "DNS" },
];

const LedgerRow = memo(function LedgerRow({
  division,
  entry,
  isDimmed,
  hoveredEventId,
  registerRef,
  onDirectHover,
  onHoverEvent,
  onHoverRider,
  onSelectEvent,
  onInspectRider,
}: {
  division: Division;
  entry: RiderLedgerEntry;
  isDimmed: boolean;
  hoveredEventId: string | null;
  registerRef: (el: HTMLElement | null) => void;
  onDirectHover: (riderId: string) => void;
  onHoverEvent: (eventId: string | null) => void;
  onHoverRider: (riderId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
  onInspectRider: (riderId: string) => void;
}) {
  const { row, bikeNumber, form } = entry;
  const isLeader = row.rank === 1;

  return (
    <div
      ref={registerRef}
      onClick={() => onInspectRider(row.rider_id)}
      onMouseEnter={() => {
        onDirectHover(row.rider_id);
        onHoverRider(row.rider_id);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInspectRider(row.rider_id);
        }
      }}
      className="relative z-10 grid cursor-pointer grid-cols-[20px_44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-[14px] px-2 py-2.5 sm:grid-cols-[20px_44px_minmax(135px,1fr)_auto_68px]"
      style={{
        opacity: isDimmed ? 0.72 : 1,
        transition: "opacity 220ms ease",
      }}
    >
      {/* Rank */}
      <span
        className="tabular-nums text-center text-[12px] font-semibold"
        style={{ color: isLeader ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
      >
        {row.rank}
      </span>

      {/* Unboxed cutout portrait with overlaid shoulder number (or NumberPlate fallback) */}
      <RiderAvatar
        riderId={row.rider_id}
        riderName={row.rider_name}
        number={bikeNumber}
        oem={row.oem}
        division={division}
        isLeader={isLeader}
        size="sm"
        eager={row.rank <= 8}
      />

      {/* Rider identity */}
      <div className="min-w-0">
        <div
          className="truncate text-[13.5px] font-semibold tracking-[-0.01em]"
          style={{ color: "var(--sx-ink)" }}
        >
          {row.rider_name}
        </div>
        <div className="flex items-center gap-1.5 truncate text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
          <span
            aria-hidden="true"
            className="h-2.5 w-[2px] shrink-0 rounded-full"
            style={{ background: oemColorVar(row.oem) }}
          />
          <span>{row.oem} · {row.wins}W · {row.podiums}P</span>
        </div>
      </div>

      {/* Dot-matrix season form strip */}
      <div
        className="hidden items-center gap-[5px] sm:flex"
        onClick={(e) => e.stopPropagation()}
      >
        {form.map((dot) => {
          const isLinkedHover = !dot.isSelected && dot.eventId === hoveredEventId;
          const title =
            dot.position !== null
              ? `R${dot.roundNumber} ${dot.cityFull}: P${dot.position} (${dot.status}) · ${dot.points ?? 0} pts`
              : `R${dot.roundNumber} ${dot.cityFull}: —`;
          return (
            <button
              key={dot.eventId}
              type="button"
              title={title}
              aria-label={title}
              onMouseEnter={() => onHoverEvent(dot.eventId)}
              onClick={() => onSelectEvent(dot.eventId)}
              className={
                dot.tier === "win"
                  ? "h-[8.5px] w-[8.5px] shrink-0 cursor-pointer rounded-full"
                  : "h-[7px] w-[7px] shrink-0 cursor-pointer rounded-full"
              }
              style={{
                background: tierColorVar(dot.tier, dot.position),
                boxShadow:
                  dot.tier === "win"
                    ? "0 0 8px var(--sx-tier-win-glow)"
                    : dot.tier === "empty"
                      ? "inset 0 0 0 1.2px var(--sx-tier-empty-ring)"
                      : undefined,
                transform: isLinkedHover ? "scale(1.45)" : "scale(1)",
                outline: dot.isSelected
                  ? "1.5px solid var(--sx-tier-ring)"
                  : isLinkedHover
                    ? "1.5px solid var(--sx-hover-ring)"
                    : "none",
                outlineOffset: "1px",
              }}
            />
          );
        })}
      </div>

      {/* Right-aligned points & diff */}
      <div className="text-right">
        <div
          className="font-display tabular-nums text-[16px] font-semibold leading-tight tracking-[-0.02em]"
          style={{ color: "var(--sx-ink)" }}
        >
          {row.cumulative_points}
        </div>
        <div
          className="tabular-nums text-[10.5px] font-medium"
          style={{ color: "var(--sx-ink-3)" }}
        >
          {row.gap_to_leader === 0 ? "LEAD" : row.gap_to_leader}
        </div>
      </div>

      {/* Mobile wrapped form strip */}
      <div
        className="col-span-4 flex flex-wrap items-center gap-[5px] pl-[74px] sm:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {form.map((dot) => (
          <button
            key={dot.eventId}
            type="button"
            aria-label={`R${dot.roundNumber} P${dot.position ?? "none"}`}
            onClick={() => onSelectEvent(dot.eventId)}
            className={
              dot.tier === "win"
                ? "h-[7.5px] w-[7.5px] shrink-0 rounded-full"
                : "h-[6px] w-[6px] shrink-0 rounded-full"
            }
            style={{
              background: tierColorVar(dot.tier, dot.position),
              boxShadow:
                dot.tier === "win"
                  ? "0 0 6px var(--sx-tier-win-glow)"
                  : dot.tier === "empty"
                    ? "inset 0 0 0 1.1px var(--sx-tier-empty-ring)"
                    : undefined,
              outline: dot.isSelected ? "1.5px solid var(--sx-tier-ring)" : "none",
              outlineOffset: "1px",
            }}
          />
        ))}
      </div>
    </div>
  );
});

export const StandingsLedgerCard = memo(function StandingsLedgerCard({
  division,
  entries,
  hoveredEventId,
  hoveredRiderId,
  onHoverEvent,
  onHoverRider,
  onSelectEvent,
  onInspectRider,
}: {
  division: Division;
  entries: RiderLedgerEntry[];
  hoveredEventId: string | null;
  hoveredRiderId: string | null;
  onHoverEvent: (eventId: string | null) => void;
  onHoverRider: (riderId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
  onInspectRider: (riderId: string) => void;
}) {
  const glide = useGlideIndicator({ axis: "y", stretchFactor: 0.28, maxStretchPx: 22, durationMs: 300 });

  // Single gliding pill responds to BOTH direct sweeps and linked hovers from Spotlight
  useEffect(() => {
    glide.moveToId(hoveredRiderId);
  }, [hoveredRiderId, glide]);

  return (
    <section
      className="sx-card p-5 sm:p-6"
      onMouseLeave={() => {
        onHoverRider(null);
        onHoverEvent(null);
      }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="sx-kicker">{division} Championship Ledger</div>
          <h2
            className="font-display mt-1 text-[18px] font-semibold tracking-[-0.025em]"
            style={{ color: "var(--sx-ink)" }}
          >
            Standings &amp; Season Form
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {TIER_LEGEND.map((item) => (
            <span
              key={item.tier}
              className="inline-flex items-center gap-1.5 text-[10.5px] font-medium"
              style={{ color: "var(--sx-ink-3)" }}
            >
              <span
                className={
                  item.tier === "win"
                    ? "h-[8.5px] w-[8.5px] rounded-full"
                    : "h-2 w-2 rounded-full"
                }
                style={{
                  background: tierColorVar(item.tier, item.samplePos),
                  boxShadow:
                    item.tier === "win"
                      ? "0 0 7px var(--sx-tier-win-glow)"
                      : item.tier === "empty"
                        ? "inset 0 0 0 1.2px var(--sx-tier-empty-ring)"
                        : undefined,
                }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Relative wrapper hosting the single GPU gliding row backdrop */}
      <div ref={glide.containerRef} className="relative space-y-0.5">
        <div
          ref={glide.pillRef}
          aria-hidden="true"
          className="sx-glide-pill sx-glide-pill-ledger left-0 top-0 rounded-[14px]"
        />
        {entries.map((entry) => {
          const isHovered = hoveredRiderId === entry.row.rider_id;
          const isDimmed = Boolean(hoveredRiderId) && !isHovered;
          return (
            <LedgerRow
              key={entry.row.rider_id}
              division={division}
              entry={entry}
              isDimmed={isDimmed}
              hoveredEventId={hoveredEventId}
              registerRef={glide.registerItem(entry.row.rider_id)}
              onDirectHover={glide.moveToId}
              onHoverEvent={onHoverEvent}
              onHoverRider={onHoverRider}
              onSelectEvent={onSelectEvent}
              onInspectRider={onInspectRider}
            />
          );
        })}
      </div>
    </section>
  );
});
