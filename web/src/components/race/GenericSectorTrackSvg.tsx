import { memo, useMemo } from "react";

interface Pt {
  x: number;
  y: number;
}

/** Sample a smooth closed supercross-inspired stadium circuit into equal-arc-length sector zones. */
function buildCircuitZones(segLabels: string[]) {
  const cx = 310;
  const cy = 156;
  const totalSamples = 360;
  const pts: Pt[] = [];
  for (let i = 0; i < totalSamples; i++) {
    const t = (i / totalSamples) * Math.PI * 2;
    // Rounded stadium oval with subtle infield chicane undulations
    const rx = 212 + Math.sin(t * 2) * 18 - Math.cos(t * 3) * 12;
    const ry = 88 + Math.sin(t * 4) * 14 + Math.cos(t * 2) * 10;
    pts.push({
      x: cx + Math.cos(t) * rx,
      y: cy + Math.sin(t) * ry,
    });
  }

  // Cumulative arc length
  const cumLen = [0];
  let total = 0;
  for (let i = 1; i <= totalSamples; i++) {
    const a = pts[i - 1];
    const b = pts[i % totalSamples];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen.push(total);
  }

  const n = Math.max(1, segLabels.length);
  const segLen = total / n;

  const pointAtDist = (dist: number): Pt => {
    const target = ((dist % total) + total) % total;
    for (let i = 1; i < cumLen.length; i++) {
      if (cumLen[i] >= target) {
        const span = Math.max(0.001, cumLen[i] - cumLen[i - 1]);
        const frac = (target - cumLen[i - 1]) / span;
        const a = pts[i - 1];
        const b = pts[i % totalSamples];
        return { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
      }
    }
    return pts[0];
  };

  return segLabels.map((lbl, idx) => {
    const dStart = idx * segLen;
    const dEnd = (idx + 1) * segLen;
    const steps = 20;
    let d = "";
    for (let s = 0; s <= steps; s++) {
      const p = pointAtDist(dStart + ((dEnd - dStart) * s) / steps);
      d += s === 0 ? `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}` : ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    const mid = pointAtDist((dStart + dEnd) / 2);
    // Push label pill slightly outward along radial vector from circuit center
    const vx = mid.x - cx;
    const vy = mid.y - cy;
    const mag = Math.max(1, Math.hypot(vx, vy));
    const pillX = mid.x + (vx / mag) * 34;
    const pillY = mid.y + (vy / mag) * 30;
    return {
      index: idx + 1,
      label: lbl,
      d,
      pillX,
      pillY,
    };
  });
}

export const GenericSectorTrackSvg = memo(function GenericSectorTrackSvg({
  segLabels,
  venueName,
  activeSector,
  hoveredSector,
  onHoverSector,
  onSelectSector,
}: {
  segLabels: string[];
  venueName: string;
  activeSector: number;
  hoveredSector: number | null;
  onHoverSector: (idx: number | null) => void;
  onSelectSector: (idx: number) => void;
}) {
  const zones = useMemo(() => buildCircuitZones(segLabels), [segLabels]);
  const highlighted = hoveredSector ?? activeSector;

  return (
    <div onMouseLeave={() => onHoverSector(null)}>
      <svg
        viewBox="0 0 620 318"
        className="h-auto w-full select-none"
        role="img"
        aria-label={`${venueName} interactive ${segLabels.length}-sector circuit map`}
      >
        {/* Stadium floor silhouette */}
        <rect
          x="42"
          y="34"
          width="536"
          height="244"
          rx="96"
          style={{ fill: "var(--sx-track-base)" }}
        />

        {/* Continuous backing ribbon */}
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

        {/* Clickable equal-loop sector segments */}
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
              aria-label={`Sector ${z.label}`}
              onMouseEnter={() => onHoverSector(z.index)}
              onClick={() => onSelectSector(z.index)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectSector(z.index);
                }
              }}
            >
              <path d={z.d} fill="none" stroke="transparent" strokeWidth="36" strokeLinecap="round" />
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
              <g transform={`translate(${z.pillX.toFixed(1)}, ${z.pillY.toFixed(1)})`}>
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

        {/* Center label */}
        <text
          x="310"
          y="150"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          letterSpacing="0.08em"
          style={{ fill: "var(--sx-ink-2)" }}
        >
          {venueName.toUpperCase()}
        </text>
        <text
          x="310"
          y="168"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          letterSpacing="0.06em"
          style={{ fill: "var(--sx-ink-3)" }}
        >
          {`SECTOR ${highlighted} OF ${segLabels.length} · SCHEMATIC CIRCUIT`}
        </text>
      </svg>
    </div>
  );
});
