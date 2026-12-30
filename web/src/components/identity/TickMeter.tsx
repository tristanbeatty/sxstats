import { memo } from "react";

/**
 * Compact bank of parallel vertical tick marks rendered strictly with CSS tokens.
 * Shared across Overview-parity cards (Standings, Teams & OEMs, Lap Chart, What-If).
 */
export const TickMeter = memo(function TickMeter({
  ratio,
  ticks = 20,
  activeColor = "var(--sx-meter-active)",
  height = 11,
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
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const filled = clamped <= 0 ? 0 : Math.max(1, Math.min(ticks, Math.round(clamped * ticks)));
  return (
    <div
      className="flex items-center gap-[2px]"
      role="meter"
      aria-label={label}
      title={title ?? `${label}: ${Math.round(clamped * 100)} / 100`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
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
