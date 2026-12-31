import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

import { useAppStore } from "../../store/useAppStore";
import { Pill } from "../Primitives";

/**
 * Clean pre-season notice displayed on race-results pages when 2027 is selected
 * so no chart or table ever shows a broken empty error or missing-data 404.
 */
export function PreSeasonEmptyState({ feature }: { feature: string }) {
  const navigate = useNavigate();
  const setSeason = useAppStore((s) => s.setSeason);

  return (
    <div className="sx-card px-6 py-12 text-center">
      <div className="mb-3 flex justify-center">
        <Pill tone="amber">2027 Pre-Season</Pill>
      </div>
      <h2
        className="font-display text-[24px] font-bold tracking-[-0.015em]"
        style={{ color: "var(--sx-ink)" }}
      >
        {feature} starts after Anaheim 1
      </h2>
      <p
        className="mx-auto mt-2 max-w-md text-[13px]"
        style={{ color: "var(--sx-ink-2)" }}
      >
        No 2027 race results or points have been recorded yet. Browse the 2027 schedule, Tour Map, and silly-season rosters, or switch back to 2026 for full official telemetry.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
        >
          Open 2027 Pit Board
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => navigate("/riders")}
          className="sx-btn-ghost cursor-pointer px-4 py-2 text-[12px] font-semibold"
        >
          2027 Rosters
        </button>
        <button
          type="button"
          onClick={() => setSeason(2026)}
          className="sx-btn-ghost cursor-pointer px-4 py-2 text-[12px] font-medium"
          style={{ color: "var(--sx-ink-2)" }}
        >
          Switch to 2026
        </button>
      </div>
    </div>
  );
}
