import { memo, useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../../data/assets";
import type { Division, StandingsRow } from "../../data/types";
import { NumberPlate } from "../identity/NumberPlate";
import { OemBadge } from "../identity/OemBadge";
import { oemColorVar, shortLastName, type TrajectoryPoint } from "./overviewUtils";

/**
 * Red Plate Leader Showcase card at the top-left of Pit Board.
 * Keeps the hero compact above the fold with a sleek horizontal R1–R17 gap-to-P2 momentum bar,
 * pulling the Standings Ledger up cleanly.
 */
export const LeaderShowcaseCard = memo(function LeaderShowcaseCard({
  division,
  leader,
  runnerUp,
  bikeNumber,
  avgFinish,
  points,
  selectedEventId,
  hoveredEventId,
  onHoverEvent,
  onSelectEvent,
  onInspectRider,
}: {
  division: Division;
  leader: StandingsRow | undefined;
  runnerUp: StandingsRow | undefined;
  bikeNumber: string;
  avgFinish: string;
  points: TrajectoryPoint[];
  selectedEventId: string | null;
  hoveredEventId: string | null;
  onHoverEvent: (eventId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
  onInspectRider: (riderId: string) => void;
}) {
  const [, bump] = useState(0);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  const momentum = useMemo(() => {
    const gaps = points.map((pt) => {
      const diff =
        pt.p1Points !== null && pt.p2Points !== null
          ? pt.p1Points - pt.p2Points
          : null;
      return { pt, diff };
    });
    const maxAbs = Math.max(
      8,
      ...gaps.map((g) => (g.diff !== null ? Math.abs(g.diff) : 0)),
    );
    return { gaps, maxAbs };
  }, [points]);

  if (!leader) return null;

  const portraitUrl = resolveRiderPortraitUrl(leader.rider_id);
  const gapPts = runnerUp ? leader.cumulative_points - runnerUp.cumulative_points : 0;
  const activeEventId = hoveredEventId ?? selectedEventId;
  const hoveredGap = momentum.gaps.find((g) => g.pt.eventId === hoveredEventId) ?? null;

  return (
    <section
      aria-label="Red plate points leader showcase"
      className="sx-card relative overflow-hidden p-5 sm:p-6"
    >
      {/* Subtle top manufacturer/red-plate accent hairline */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: "var(--sx-red-plate-bg)" }}
      />

      {/* Clickable Leader Profile Region -> opens RiderDrawer */}
      <button
        type="button"
        onClick={() => onInspectRider(leader.rider_id)}
        className="group block w-full cursor-pointer text-left"
        aria-label={`Inspect ${leader.rider_name}, ${division} points leader`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {/* Large Red Leader NumberPlate (+ optional headshot tile automatically when dropped in) */}
            <div className="flex shrink-0 items-center gap-2.5">
              <NumberPlate
                number={bikeNumber}
                oem={leader.oem}
                division={division}
                isLeader
                size="xl"
                title={`${leader.rider_name} · #${bikeNumber} · Red Plate Leader`}
              />
              {portraitUrl ? (
                <span
                  className="inline-flex h-[64px] w-[64px] shrink-0 overflow-hidden rounded-[16px]"
                  style={{
                    background: "var(--sx-well)",
                    boxShadow: "0 0 0 1px var(--sx-divider-soft)",
                  }}
                >
                  <img
                    src={portraitUrl}
                    alt={leader.rider_name}
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                  />
                </span>
              ) : null}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="sx-kicker">Red Plate Leader</span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 opacity-0 transition-opacity duration-100 group-hover:opacity-80"
                  style={{ color: "var(--sx-ink-2)" }}
                />
              </div>
              <h2
                className="font-display mt-0.5 truncate text-[32px] font-bold leading-[1.02] tracking-[-0.015em] sm:text-[36px]"
                style={{ color: "var(--sx-ink)" }}
              >
                {leader.rider_name}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                <OemBadge oem={leader.oem} showName />
                {leader.team ? (
                  <span
                    className="truncate"
                    style={{ color: "var(--sx-ink-3)" }}
                  >
                    {leader.team}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Hero points readout + gap pill */}
          <div className="shrink-0 text-left sm:text-right">
            <div className="flex items-baseline gap-1.5 sm:justify-end">
              <span
                className="font-display tabular-nums text-[46px] font-bold leading-[0.88] tracking-[-0.02em] sm:text-[54px]"
                style={{ color: "var(--sx-ink)" }}
              >
                {leader.cumulative_points}
              </span>
              <span
                className="text-[11px] font-semibold uppercase tracking-[0.09em]"
                style={{ color: "var(--sx-ink-3)" }}
              >
                PTS
              </span>
            </div>
            {runnerUp ? (
              <div className="mt-2 flex sm:justify-end">
                <span
                  className="tabular-nums inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    background: "var(--sx-pill-active-bg)",
                    color: "var(--sx-pill-active-ink)",
                  }}
                >
                  {gapPts === 0 ? "TIED" : `+${gapPts}`} vs {shortLastName(runnerUp.rider_name)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Compact key season stats strip */}
        <div
          className="mt-4 grid grid-cols-3 gap-3 rounded-[14px] px-3.5 py-2.5"
          style={{ background: "var(--sx-well)" }}
        >
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Wins
            </div>
            <div
              className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none"
              style={{ color: "var(--sx-ink)" }}
            >
              {leader.wins}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Podiums
            </div>
            <div
              className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none"
              style={{ color: "var(--sx-ink)" }}
            >
              {leader.podiums}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
              Avg Finish
            </div>
            <div
              className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none"
              style={{ color: "var(--sx-ink)" }}
            >
              {avgFinish}
            </div>
          </div>
        </div>
      </button>

      {/* Sleek compact horizontal Gap-to-P2 Momentum Bar (~42px plot height) across R1–R17 */}
      {momentum.gaps.length > 0 && runnerUp ? (
        <div
          className="mt-4 pt-3"
          style={{ borderTop: "1px solid var(--sx-divider-soft)" }}
          onMouseLeave={() => onHoverEvent(null)}
        >
          <div className="mb-2 flex min-h-[18px] items-center justify-between gap-2">
            <span className="sx-kicker">
              Gap to P2 Momentum · {shortLastName(leader.rider_name)} vs {shortLastName(runnerUp.rider_name)}
            </span>
            {hoveredGap && hoveredGap.diff !== null ? (
              <span
                className="font-mono-tab rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                style={{
                  background: "var(--sx-tooltip-bg)",
                  color: "var(--sx-tooltip-ink)",
                }}
              >
                R{hoveredGap.pt.roundNumber} {hoveredGap.pt.cityShort} ·{" "}
                {hoveredGap.diff > 0
                  ? `+${hoveredGap.diff}`
                  : hoveredGap.diff === 0
                    ? "TIED"
                    : `${hoveredGap.diff}`}{" "}
                pts
              </span>
            ) : (
              <span className="font-mono-tab text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                R1–R{momentum.gaps.length}
              </span>
            )}
          </div>

          {/* Symmetric diverging micro-bar strip centered on zero baseline */}
          <div className="relative flex h-[44px] items-center gap-[3px]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2"
              style={{ background: "var(--sx-divider-track)" }}
            />
            {momentum.gaps.map(({ pt, diff }) => {
              const isActive = pt.eventId === activeEventId;
              const isAhead = diff !== null && diff >= 0;
              const hPct =
                diff === null || diff === 0
                  ? 8
                  : Math.max(18, Math.round((Math.abs(diff) / momentum.maxAbs) * 92));
              const title =
                diff === null
                  ? `R${pt.roundNumber} ${pt.cityFull}: —`
                  : `R${pt.roundNumber} ${pt.cityFull}: ${diff > 0 ? `+${diff}` : diff === 0 ? "Tied" : diff} pts vs ${shortLastName(runnerUp.rider_name)}`;

              return (
                <button
                  key={pt.roundNumber}
                  type="button"
                  title={title}
                  aria-label={title}
                  onMouseEnter={() => onHoverEvent(pt.eventId)}
                  onFocus={() => onHoverEvent(pt.eventId)}
                  onClick={() => onSelectEvent(pt.eventId)}
                  className="relative flex h-full flex-1 cursor-pointer flex-col items-center justify-center rounded-[4px]"
                  style={{
                    background: isActive ? "var(--sx-surface-wash)" : "transparent",
                  }}
                >
                  {/* Upper half (leader ahead of P2) */}
                  <div className="flex h-1/2 w-full items-end justify-center pb-[1px]">
                    {diff !== null && isAhead ? (
                      <span
                        className="w-full max-w-[14px] rounded-t-[3px] transition-opacity duration-100"
                        style={{
                          height: `${hPct}%`,
                          background: isActive
                            ? "var(--sx-tier-win)"
                            : "var(--sx-tier-podium)",
                          opacity: hoveredEventId && !isActive ? 0.36 : 1,
                          boxShadow:
                            isActive && diff > 0
                              ? "0 0 8px var(--sx-tier-win-glow)"
                              : undefined,
                        }}
                      />
                    ) : null}
                  </div>
                  {/* Lower half (P2 ahead of leader at that round) */}
                  <div className="flex h-1/2 w-full items-start justify-center pt-[1px]">
                    {diff !== null && !isAhead ? (
                      <span
                        className="w-full max-w-[14px] rounded-b-[3px] transition-opacity duration-100"
                        style={{
                          height: `${hPct}%`,
                          background: isActive
                            ? oemColorVar(runnerUp.oem)
                            : "var(--sx-chart-p2)",
                          opacity: hoveredEventId && !isActive ? 0.36 : 0.78,
                        }}
                      />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
});
