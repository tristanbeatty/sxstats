import { memo } from "react";

export interface TrackZoneDef {
  index: number;
  label: string;
  name: string;
  d: string;
  pillX: number;
  pillY: number;
}

/**
 * Stylized overhead Daytona Supercross sector map (not GPS telemetry).
 * Captures the signature tri-oval grass infield, long start straight, sweeping sand turn,
 * split lane, wall/over-under rhythm, and finish straight.
 * Supports both 8-sector (2026: S1-S8) and 7-sector (2025: S1-S7) timing loops.
 */
const DAYTONA_ZONES_8: TrackZoneDef[] = [
  {
    index: 1,
    label: "S1",
    name: "Start Straight & Turn 1",
    d: "M 132 252 L 320 252 C 352 252, 366 238, 366 212",
    pillX: 230,
    pillY: 280,
  },
  {
    index: 2,
    label: "S2",
    name: "Tri-Oval Rhythm",
    d: "M 366 212 C 366 184, 392 172, 428 172 L 494 172",
    pillX: 432,
    pillY: 146,
  },
  {
    index: 3,
    label: "S3",
    name: "Sand Section",
    d: "M 494 172 C 556 172, 578 118, 520 88 C 482 68, 434 74, 396 86",
    pillX: 548,
    pillY: 74,
  },
  {
    index: 4,
    label: "S4",
    name: "Split Lane Sweeper",
    d: "M 396 86 C 356 98, 336 128, 314 128 C 282 128, 270 96, 232 84",
    pillX: 308,
    pillY: 64,
  },
  {
    index: 5,
    label: "S5",
    name: "West Infield Bowl",
    d: "M 232 84 C 170 64, 96 92, 92 150 C 90 176, 114 188, 152 188",
    pillX: 68,
    pillY: 112,
  },
  {
    index: 6,
    label: "S6",
    name: "Wall & Dragonback",
    d: "M 152 188 L 258 188 C 286 188, 300 202, 286 220 C 276 232, 248 224, 214 220",
    pillX: 204,
    pillY: 162,
  },
  {
    index: 7,
    label: "S7",
    name: "Backstretch Whoops",
    d: "M 214 220 C 168 214, 146 218, 114 218 C 86 218, 72 232, 72 246",
    pillX: 62,
    pillY: 222,
  },
  {
    index: 8,
    label: "S8",
    name: "Finish Jump & Tri-Oval",
    d: "M 72 246 C 72 262, 94 252, 132 252",
    pillX: 98,
    pillY: 282,
  },
];

const DAYTONA_ZONES_7: TrackZoneDef[] = [
  {
    index: 1,
    label: "S1",
    name: "Start & Turn 1",
    d: "M 128 252 L 324 252 C 354 252, 366 238, 366 210",
    pillX: 230,
    pillY: 280,
  },
  {
    index: 2,
    label: "S2",
    name: "Tri-Oval Rhythm",
    d: "M 366 210 C 366 182, 396 172, 438 172 L 496 172",
    pillX: 432,
    pillY: 146,
  },
  {
    index: 3,
    label: "S3",
    name: "Sand Sweeper",
    d: "M 496 172 C 556 172, 578 118, 520 88 C 482 68, 434 74, 396 86",
    pillX: 548,
    pillY: 74,
  },
  {
    index: 4,
    label: "S4",
    name: "Split Lane",
    d: "M 396 86 C 356 98, 336 128, 314 128 C 282 128, 270 96, 232 84",
    pillX: 308,
    pillY: 64,
  },
  {
    index: 5,
    label: "S5",
    name: "West Bowl",
    d: "M 232 84 C 170 64, 96 92, 92 150 C 90 176, 114 188, 152 188",
    pillX: 68,
    pillY: 112,
  },
  {
    index: 6,
    label: "S6",
    name: "Infield Whoops & Wall",
    d: "M 152 188 L 258 188 C 286 188, 300 202, 286 220 C 272 236, 224 220, 170 218",
    pillX: 204,
    pillY: 162,
  },
  {
    index: 7,
    label: "S7",
    name: "Finish Rhythm",
    d: "M 170 218 C 122 216, 72 224, 72 246 C 72 260, 96 252, 128 252",
    pillX: 90,
    pillY: 282,
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export function getDaytonaZoneName(segCount: number, segIdx: number): string {
  const list = segCount === 7 ? DAYTONA_ZONES_7 : DAYTONA_ZONES_8;
  return list.find((z) => z.index === segIdx)?.name ?? `Sector ${segIdx}`;
}

export const DaytonaTrackSvg = memo(function DaytonaTrackSvg({
  segCount,
  activeSector,
  hoveredSector,
  onHoverSector,
  onSelectSector,
}: {
  segCount: 7 | 8;
  activeSector: number;
  hoveredSector: number | null;
  onHoverSector: (idx: number | null) => void;
  onSelectSector: (idx: number) => void;
}) {
  const zones = segCount === 7 ? DAYTONA_ZONES_7 : DAYTONA_ZONES_8;
  const highlighted = hoveredSector ?? activeSector;

  return (
    <div onMouseLeave={() => onHoverSector(null)}>
      <svg
        viewBox="0 0 620 338"
        className="h-auto w-full select-none"
        role="img"
        aria-label={`Stylized Daytona Supercross ${segCount}-sector map`}
      >
        {/* Subtle tri-oval stadium backdrop */}
        <path
          d="M 46 250 C 46 110, 150 38, 310 38 C 470 38, 578 106, 578 190 C 578 262, 514 290, 392 290 L 146 290 C 80 290, 46 276, 46 250 Z"
          style={{ fill: "var(--sx-track-base)" }}
        />

        {/* Split-lane hint decoration inside S4 */}
        <path
          d="M 392 98 C 362 110, 344 136, 314 136 C 288 136, 274 110, 244 96"
          fill="none"
          style={{ stroke: "var(--sx-divider-track)" }}
          strokeWidth="2.5"
          strokeDasharray="4 4"
        />

        {/* Faint base track shadow under all segments for continuous ribbon feel */}
        {zones.map((z) => (
          <path
            key={`base-${z.index}`}
            d={z.d}
            fill="none"
            style={{ stroke: "var(--sx-track-divider)" }}
            strokeWidth="24"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Interactive sector zone ribbons */}
        {zones.map((z) => {
          const isSelected = z.index === activeSector;
          const isHot = z.index === hoveredSector;
          const isLit = isSelected || isHot;
          return (
            <g
              key={z.index}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${z.label}: ${z.name}`}
              onMouseEnter={() => onHoverSector(z.index)}
              onClick={() => onSelectSector(z.index)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectSector(z.index);
                }
              }}
            >
              {/* Wide invisible hit target for easy click/hover */}
              <path d={z.d} fill="none" stroke="transparent" strokeWidth="34" strokeLinecap="round" />

              {/* Colored track ribbon */}
              <path
                d={z.d}
                fill="none"
                style={{
                  stroke: isSelected
                    ? "var(--sx-track-ribbon-active)"
                    : isHot
                      ? "var(--sx-track-ribbon-hot)"
                      : "var(--sx-track-ribbon)",
                }}
                strokeWidth={isLit ? "18" : "15"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Subtle center groove */}
              <path
                d={z.d}
                fill="none"
                style={{
                  stroke: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-track-divider)",
                }}
                strokeWidth="1.5"
                strokeDasharray="4 6"
                opacity={isSelected ? 0.36 : 0.45}
              />

              {/* Callout badge */}
              <g transform={`translate(${z.pillX}, ${z.pillY})`}>
                <rect
                  x="-18"
                  y="-11"
                  width="36"
                  height="22"
                  rx="11"
                  style={{
                    fill: isLit ? "var(--sx-pill-active-bg)" : "var(--sx-track-label-bg)",
                    stroke: isLit ? "var(--sx-pill-active-bg)" : "var(--sx-divider-track)",
                    strokeWidth: "1",
                  }}
                />
                <text
                  y="3.8"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  className="font-mono-tab"
                  style={{
                    fill: isLit ? "var(--sx-pill-active-ink)" : "var(--sx-track-label-ink)",
                  }}
                >
                  {z.label}
                </text>
              </g>
            </g>
          );
        })}

        {/* Start / Finish gate marker */}
        <g transform="translate(132, 252)">
          <line
            x1="0"
            y1="-14"
            x2="0"
            y2="14"
            style={{ stroke: "var(--sx-ink)" }}
            strokeWidth="3"
            strokeDasharray="3.5 3"
          />
          <text
            x="0"
            y="-20"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            letterSpacing="0.08em"
            style={{ fill: "var(--sx-ink-3)" }}
          >
            S/F
          </text>
        </g>

        {/* Active sector micro-label cleanly below the track & S1/S8 pills */}
        <text
          x="310"
          y="322"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          letterSpacing="0.07em"
          style={{ fill: "var(--sx-ink-3)" }}
        >
          {`${zones.find((z) => z.index === highlighted)?.name.toUpperCase() ?? "DAYTONA"} · STYLIZED SECTOR MAP`}
        </text>
      </svg>
    </div>
  );
});
