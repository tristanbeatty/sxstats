import type { Division } from "../../data/types";
import { oemColorVar } from "../overview/overviewUtils";

export type PlateSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_MAP: Record<PlateSize, { w: number; h: number; font: number }> = {
  xs: { w: 30, h: 25, font: 19 },
  sm: { w: 42, h: 35, font: 24 },
  md: { w: 50, h: 41, font: 28 },
  lg: { w: 58, h: 48, font: 31 },
  xl: { w: 78, h: 64, font: 32 },
};

/**
 * Authentic Supercross front number plate badge rendered purely via CSS tokens.
 * - Active division points leader: muted crimson red plate
 * - 450SX: crisp light plate with dark ink numerals
 * - 250SX East / West: crisp dark plate with light ink numerals
 * - Thin OEM accent stripe along the top visor edge
 */
export function NumberPlate({
  number,
  oem,
  division,
  isLeader = false,
  size = "sm",
  title,
}: {
  number: string | number;
  oem?: string | null;
  division?: Division | string;
  isLeader?: boolean;
  size?: PlateSize;
  title?: string;
}) {
  const dim = SIZE_MAP[size];
  const str = String(number || "—");
  const is250 = typeof division === "string" && division.startsWith("250");
  const fontSize = str.length >= 3 ? Math.round(dim.font * 0.78) : dim.font;

  const bgVar = isLeader
    ? "var(--sx-red-plate-bg)"
    : is250
      ? "var(--sx-plate-250-bg)"
      : "var(--sx-plate-450-bg)";
  const inkVar = isLeader
    ? "var(--sx-red-plate-ink)"
    : is250
      ? "var(--sx-plate-250-ink)"
      : "var(--sx-plate-450-ink)";
  const ringVar = isLeader
    ? "transparent"
    : is250
      ? "var(--sx-plate-250-ring)"
      : "var(--sx-plate-450-ring)";

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center align-middle"
      title={title ?? `#${str}${isLeader ? " · Points Leader" : ""}`}
      style={{ width: dim.w, height: dim.h }}
    >
      <svg
        viewBox="0 0 64 52"
        width={dim.w}
        height={dim.h}
        role="img"
        aria-label={`Number plate ${str}`}
      >
        {/* Rounded SX trapezoid silhouette */}
        <path
          d="M11 5.5C12.2 3.2 14.5 2 17.2 2H46.8C49.5 2 51.8 3.2 53 5.5L59.4 17.8C60.7 20.3 60.8 23.2 59.7 25.8L54.1 40.5C52.4 44.8 48.2 47.6 43.6 48.1C35.9 48.9 28.1 48.9 20.4 48.1C15.8 47.6 11.6 44.8 9.9 40.5L4.3 25.8C3.2 23.2 3.3 20.3 4.6 17.8L11 5.5Z"
          style={{
            fill: bgVar,
            stroke: ringVar,
            strokeWidth: isLeader ? 0 : 1.75,
          }}
        />
        {/* Slim neutral backing on red plates so true OEM visor bar separates cleanly from digits */}
        {isLeader ? (
          <rect
            x="15"
            y="2.6"
            width="34"
            height="5.2"
            rx="2.6"
            style={{ fill: "var(--sx-red-plate-bar-bg)" }}
          />
        ) : null}
        {/* True manufacturer color accent stripe across visor edge */}
        <rect
          x="16.5"
          y={isLeader ? "3.8" : "4.2"}
          width="31"
          height={isLeader ? "2.8" : "3.2"}
          rx="1.4"
          style={{
            fill: oemColorVar(oem),
            opacity: 1,
          }}
        />
        {/* Bold race numeral nudged lower for generous visor clearance */}
        <text
          x="32"
          y="38.2"
          textAnchor="middle"
          style={{
            fill: inkVar,
            fontFamily: "var(--sx-font-display)",
            fontWeight: 700,
            fontSize,
            letterSpacing: "-0.02em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {str}
        </text>
      </svg>
    </span>
  );
}
