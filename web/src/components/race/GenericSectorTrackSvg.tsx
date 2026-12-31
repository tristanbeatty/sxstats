import { Fragment, memo } from "react";
import { ArrowRight } from "lucide-react";

import { formatSegShort, oemColorVar, shortLastName } from "../overview/overviewUtils";
import type { SectorBreakdown } from "./sectorUtils";

/**
 * Honest interactive linear sector timeline (`S1 -> S2 -> ... -> SN`) used for
 * all stadium rounds where official GPS track geometry is not published.
 * Never fabricates a racetrack loop; surfaces loop leader, avg time, and field spread cues.
 */
export const GenericSectorTrackSvg = memo(function GenericSectorTrackSvg({
  breakdowns,
  venueName,
  activeSector,
  hoveredSector,
  onHoverSector,
  onSelectSector,
}: {
  breakdowns: SectorBreakdown[];
  venueName: string;
  activeSector: number;
  hoveredSector: number | null;
  onHoverSector: (idx: number | null) => void;
  onSelectSector: (idx: number) => void;
}) {
  const maxSpread = Math.max(150, ...breakdowns.map((b) => b.spreadMs));

  return (
    <div
      className="space-y-4"
      onMouseLeave={() => onHoverSector(null)}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-[11.5px]"
        style={{ background: "var(--sx-well)", color: "var(--sx-ink-3)" }}
      >
        <span>
          Linear LiveTime loop order for <strong style={{ color: "var(--sx-ink-2)" }}>{venueName}</strong> — no schematic track shape shown (GPS layout unavailable).
        </span>
        <span className="font-mono-tab shrink-0 text-[10.5px] uppercase tracking-[0.06em]">
          {breakdowns.length} Timing Loops
        </span>
      </div>

      {/* Interactive linear S1 -> S2 -> ... -> SN sequence */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {breakdowns.map((b, idx) => {
          const isSelected = b.segmentIndex === activeSector;
          const isHot = b.segmentIndex === hoveredSector;
          const isLit = isSelected || isHot;
          const lead = b.topRiders[0] ?? null;
          const spreadRatio = Math.max(0.14, Math.min(1, b.spreadMs / maxSpread));

          return (
            <Fragment key={b.label}>
              <button
                type="button"
                onMouseEnter={() => onHoverSector(b.segmentIndex)}
                onFocus={() => onHoverSector(b.segmentIndex)}
                onClick={() => onSelectSector(b.segmentIndex)}
                aria-pressed={isSelected}
                aria-label={`${b.label}: ${lead ? `${lead.riderName} leads at ${formatSegShort(lead.avgMs)}` : "no data"}`}
                className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] p-3.5 text-left transition-transform duration-150 hover:-translate-y-0.5"
                style={{
                  background: isSelected ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                  color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink)",
                  boxShadow: isLit ? "var(--sx-shadow-capsule)" : "none",
                }}
              >
                {/* Thin OEM lead stripe across top edge when unselected */}
                {lead && !isSelected ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2.5px]"
                    style={{ background: oemColorVar(lead.oem), opacity: 0.9 }}
                  />
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[22px] font-bold leading-none">
                    {b.label}
                  </span>
                  {idx < breakdowns.length - 1 ? (
                    <ArrowRight
                      className="h-3.5 w-3.5 opacity-45"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="font-mono-tab text-[9.5px] font-semibold uppercase tracking-[0.06em] opacity-60"
                    >
                      S/F
                    </span>
                  )}
                </div>

                <div className="mt-3">
                  <div
                    className="font-mono-tab text-[15px] font-bold leading-tight"
                    style={{
                      color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink)",
                    }}
                  >
                    {lead ? formatSegShort(lead.avgMs) : "—"}
                  </div>
                  <div
                    className="mt-0.5 truncate text-[11px]"
                    style={{
                      color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink-3)",
                      opacity: isSelected ? 0.78 : 1,
                    }}
                  >
                    {lead ? `${shortLastName(lead.riderName)} · ${lead.oem}` : "No split"}
                  </div>
                </div>

                {/* Field spread cue bar */}
                <div className="mt-3 space-y-1">
                  <div className="flex items-baseline justify-between text-[9.5px]">
                    <span
                      className="uppercase tracking-[0.06em]"
                      style={{
                        color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink-3)",
                        opacity: isSelected ? 0.7 : 1,
                      }}
                    >
                      Spread
                    </span>
                    <span
                      className="font-mono-tab font-semibold"
                      style={{
                        color: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                      }}
                    >
                      {formatSegShort(b.spreadMs)}
                    </span>
                  </div>
                  <div
                    className="h-[3px] w-full overflow-hidden rounded-full"
                    style={{
                      background: isSelected
                        ? "color-mix(in srgb, var(--sx-pill-active-ink) 22%, transparent)"
                        : "var(--sx-divider-soft)",
                    }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.round(spreadRatio * 100)}%`,
                        background: isSelected
                          ? "var(--sx-pill-active-ink)"
                          : lead
                            ? oemColorVar(lead.oem)
                            : "var(--sx-ink-3)",
                        opacity: isSelected ? 0.85 : 0.9,
                      }}
                    />
                  </div>
                </div>
              </button>
            </Fragment>
          );
        })}
      </div>

      {/* Horizontal compact flow summary rail showing sequence at a glance */}
      <div className="flex flex-wrap items-center gap-1.5 px-1 text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
        <span className="font-semibold uppercase tracking-[0.07em]">Flow:</span>
        {breakdowns.map((b, idx) => (
          <span key={`flow-${b.label}`} className="inline-flex items-center gap-1.5">
            <span
              className="font-mono-tab font-semibold"
              style={{
                color: b.segmentIndex === (hoveredSector ?? activeSector)
                  ? "var(--sx-ink)"
                  : "var(--sx-ink-3)",
              }}
            >
              {b.label}
            </span>
            {idx < breakdowns.length - 1 ? <span aria-hidden="true">→</span> : null}
          </span>
        ))}
      </div>
    </div>
  );
});
