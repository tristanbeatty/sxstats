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
 * Stylized overhead Daytona Supercross silhouette (NOT GPS telemetry).
 * Emphasizes the venue's signature long, narrow frontstretch corridor between pit road
 * and the tri-oval grass apron, tight switchback infield lanes, sand bowl, split lane,
 * wall/rhythm lane, and finish jump straight.
 * Supports both 8-sector (2026: S1–S8) and 7-sector (2025: S1–S7) LiveTime loops.
 */
const DAYTONA_ZONES_8: TrackZoneDef[] = [
  {
    index: 1,
    label: "S1",
    name: "Long Frontstretch & Turn 1",
    d: "M 122 224 L 548 224 C 588 224, 606 206, 606 184",
    pillX: 342,
    pillY: 248,
  },
  {
    index: 2,
    label: "S2",
    name: "East Switchback Rhythm",
    d: "M 606 184 C 606 164, 588 156, 558 156 L 456 156 C 430 156, 420 144, 420 132",
    pillX: 520,
    pillY: 184,
  },
  {
    index: 3,
    label: "S3",
    name: "Sand Bowl (East Apex)",
    d: "M 420 132 C 420 112, 444 102, 488 102 L 556 102 C 594 102, 598 68, 556 68 L 444 68",
    pillX: 536,
    pillY: 46,
  },
  {
    index: 4,
    label: "S4",
    name: "Split Lane Sweeper",
    d: "M 444 68 L 284 68 C 254 68, 240 84, 240 100 C 240 114, 224 122, 198 122",
    pillX: 356,
    pillY: 46,
  },
  {
    index: 5,
    label: "S5",
    name: "West Infield Hairpin",
    d: "M 198 122 L 106 122 C 66 122, 66 72, 114 72 L 178 72",
    pillX: 120,
    pillY: 48,
  },
  {
    index: 6,
    label: "S6",
    name: "Wall & Switchback Lane",
    d: "M 178 72 C 194 72, 198 92, 198 106 L 198 140 C 198 158, 218 164, 248 164 L 352 164 C 378 164, 382 192, 352 192 L 222 192",
    pillX: 306,
    pillY: 140,
  },
  {
    index: 7,
    label: "S7",
    name: "Backstretch Whoops",
    d: "M 222 192 L 102 192 C 70 192, 64 210, 74 218",
    pillX: 136,
    pillY: 168,
  },
  {
    index: 8,
    label: "S8",
    name: "Finish Jump & Tri-Oval",
    d: "M 74 218 C 82 224, 98 224, 122 224",
    pillX: 88,
    pillY: 248,
  },
];

const DAYTONA_ZONES_7: TrackZoneDef[] = [
  {
    index: 1,
    label: "S1",
    name: "Long Frontstretch & Turn 1",
    d: "M 122 224 L 548 224 C 588 224, 606 206, 606 184",
    pillX: 342,
    pillY: 248,
  },
  {
    index: 2,
    label: "S2",
    name: "East Switchback Rhythm",
    d: "M 606 184 C 606 164, 588 156, 558 156 L 456 156 C 430 156, 420 144, 420 132",
    pillX: 520,
    pillY: 184,
  },
  {
    index: 3,
    label: "S3",
    name: "Sand Sweeper",
    d: "M 420 132 C 420 112, 444 102, 488 102 L 556 102 C 594 102, 598 68, 556 68 L 444 68",
    pillX: 536,
    pillY: 46,
  },
  {
    index: 4,
    label: "S4",
    name: "Split Lane",
    d: "M 444 68 L 284 68 C 254 68, 240 84, 240 100 C 240 114, 224 122, 198 122",
    pillX: 356,
    pillY: 46,
  },
  {
    index: 5,
    label: "S5",
    name: "West Bowl Hairpin",
    d: "M 198 122 L 106 122 C 66 122, 66 72, 114 72 L 178 72",
    pillX: 120,
    pillY: 48,
  },
  {
    index: 6,
    label: "S6",
    name: "Infield Wall & Whoops",
    d: "M 178 72 C 194 72, 198 92, 198 106 L 198 140 C 198 158, 218 164, 248 164 L 352 164 C 378 164, 382 192, 352 192 L 188 192",
    pillX: 306,
    pillY: 140,
  },
  {
    index: 7,
    label: "S7",
    name: "Finish Rhythm & Straight",
    d: "M 188 192 L 102 192 C 64 192, 66 224, 122 224",
    pillX: 112,
    pillY: 248,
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
        viewBox="0 0 680 300"
        className="h-auto w-full select-none"
        role="img"
        aria-label={`Stylized Daytona Supercross narrow frontstretch ${segCount}-sector map (approximate, not GPS)`}
      >
        {/* Narrow Daytona frontstretch tri-oval grass corridor */}
        <path
          d="M 42 230 C 42 168, 42 96, 42 64 C 42 40, 180 26, 340 26 C 500 26, 638 40, 638 64 L 638 230 C 638 248, 622 254, 600 254 L 80 254 C 58 254, 42 248, 42 230 Z"
          style={{ fill: "var(--sx-track-base)" }}
        />

        {/* Pit-wall & tri-oval apron guide lines */}
        <line
          x1="54"
          y1="241"
          x2="626"
          y2="241"
          style={{ stroke: "var(--sx-divider-soft)" }}
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        <text
          x="614"
          y="236"
          textAnchor="end"
          fontSize="7.5"
          fontWeight="600"
          letterSpacing="0.09em"
          style={{ fill: "var(--sx-ink-3)" }}
        >
          PIT WALL
        </text>

        {/* Split-lane hint decoration parallel to S4 */}
        <path
          d="M 426 80 L 298 80 C 272 80, 260 92, 256 106"
          fill="none"
          style={{ stroke: "var(--sx-divider-track)" }}
          strokeWidth="2.2"
          strokeDasharray="4 4"
        />

        {/* Faint base track shadow under all segments for continuous ribbon feel */}
        {zones.map((z) => (
          <path
            key={`base-${z.index}`}
            d={z.d}
            fill="none"
            style={{ stroke: "var(--sx-track-divider)" }}
            strokeWidth="18"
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
              <path
                d={z.d}
                fill="none"
                stroke="transparent"
                strokeWidth="28"
                strokeLinecap="round"
              />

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
                strokeWidth={isLit ? "14" : "11.5"}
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
                strokeWidth="1.2"
                strokeDasharray="3.5 5"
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
        <g transform="translate(122, 224)">
          <line
            x1="0"
            y1="-11"
            x2="0"
            y2="11"
            style={{ stroke: "var(--sx-ink)" }}
            strokeWidth="3"
            strokeDasharray="3 2.5"
          />
          <text
            x="0"
            y="-16"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            letterSpacing="0.08em"
            style={{ fill: "var(--sx-ink-3)" }}
          >
            S/F
          </text>
        </g>

        {/* Honest caption cleanly below the corridor & S1/S8 pills */}
        <text
          x="340"
          y="286"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          letterSpacing="0.06em"
          style={{ fill: "var(--sx-ink-3)" }}
        >
          {`${zones.find((z) => z.index === highlighted)?.name.toUpperCase() ?? "DAYTONA"} · STYLIZED / APPROXIMATE (NOT GPS TELEMETRY)`}
        </text>
      </svg>
    </div>
  );
});
