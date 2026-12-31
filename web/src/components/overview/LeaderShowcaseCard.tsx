import { memo, useEffect, useState } from "react";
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
import { TeamBadge } from "../identity/TeamBadge";
import { oemColorVar, shortLastName, splitRiderName } from "./overviewUtils";

/**
 * Broadcast Red Plate Leader Showcase card at the top-left of Pit Board.
 * Anchors an unboxed transparent cutout flush to the bottom-left edge over a restrained
 * OEM radial glow and ghosted race number watermark, with stacked broadcast typography.
 */
export const LeaderShowcaseCard = memo(function LeaderShowcaseCard({
  division,
  leader,
  runnerUp,
  bikeNumber,
  avgFinish,
  onInspectRider,
}: {
  division: Division;
  leader: StandingsRow | undefined;
  runnerUp: StandingsRow | undefined;
  bikeNumber: string;
  avgFinish: string;
  onInspectRider: (riderId: string) => void;
}) {
  const [, bump] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  if (!leader) return null;

  const portraitUrl = resolveRiderPortraitUrl(leader.rider_id);
  const showPortrait = Boolean(portraitUrl) && portraitUrl !== brokenUrl;
  const gapPts = runnerUp ? leader.cumulative_points - runnerUp.cumulative_points : 0;
  const oemColor = oemColorVar(leader.oem);
  const { firstName, lastName } = splitRiderName(leader.rider_name);

  return (
    <section
      aria-label="Red plate points leader showcase"
      className="sx-card relative overflow-hidden"
    >
      {/* Subtle top red-plate accent hairline */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-20 h-[3px]"
        style={{ background: "var(--sx-red-plate-bg)" }}
      />

      {/* Restrained OEM-tinted radial glow strictly clipped inside card bounds */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background: `radial-gradient(circle at 18% 82%, color-mix(in srgb, ${oemColor} var(--sx-hero-glow-mix), transparent) 0%, transparent 60%)`,
        }}
      />

      {/* Clickable Leader Profile Region -> opens RiderDrawer */}
      <button
        type="button"
        onClick={() => onInspectRider(leader.rider_id)}
        className="group relative z-10 block w-full cursor-pointer text-left"
        aria-label={`Inspect ${leader.rider_name}, ${division} points leader`}
      >
        <div className="relative flex min-h-[172px] items-stretch gap-2 sm:min-h-[190px] sm:gap-4">
          {/* Ghosted oversized race number watermark behind rider head & shoulders */}
          <span
            aria-hidden="true"
            className="sx-watermark-num pointer-events-none absolute bottom-1 left-3 z-0 text-[122px] sm:bottom-2 sm:left-5 sm:text-[152px]"
            style={{ color: "var(--sx-ink)" }}
          >
            {bikeNumber}
          </span>

          {/* Left anchor: unboxed cutout flush to bottom-left, or red plate fallback */}
          {showPortrait && portraitUrl ? (
            <div className="relative z-10 flex w-[132px] shrink-0 items-end justify-center self-end pl-2 pt-4 sm:w-[178px] sm:pl-4 sm:pt-3">
              <img
                src={portraitUrl}
                alt={leader.rider_name}
                onError={() => setBrokenUrl(portraitUrl)}
                loading="eager"
                decoding="async"
                className="sx-cutout-mask-hero block h-[146px] w-full select-none object-contain object-bottom sm:h-[178px]"
              />
            </div>
          ) : (
            <div className="relative z-10 flex w-[108px] shrink-0 items-center justify-center pl-4 sm:w-[132px] sm:pl-6">
              <NumberPlate
                number={bikeNumber}
                oem={leader.oem}
                division={division}
                isLeader
                size="xl"
                title={`${leader.rider_name} · #${bikeNumber} · Red Plate Leader`}
              />
            </div>
          )}

          {/* Right broadcast content stack */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between gap-3 py-4 pr-4 sm:py-5 sm:pr-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {showPortrait ? (
                    <NumberPlate
                      number={bikeNumber}
                      oem={leader.oem}
                      division={division}
                      isLeader
                      size="xs"
                      title={`${leader.rider_name} · #${bikeNumber} · Red Plate Leader`}
                    />
                  ) : null}
                  <span className="sx-kicker">Red Plate Leader</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 opacity-0 transition-opacity duration-100 group-hover:opacity-80"
                    style={{ color: "var(--sx-ink-2)" }}
                  />
                </div>

                {/* Stacked broadcast name */}
                <div className="mt-2 min-w-0">
                  {firstName ? (
                    <div
                      className="truncate text-[12px] font-semibold uppercase leading-none tracking-[0.16em] sm:text-[13px]"
                      style={{ color: "var(--sx-ink-2)" }}
                    >
                      {firstName}
                    </div>
                  ) : null}
                  <h2
                    className="font-display mt-0.5 truncate text-[38px] font-extrabold uppercase leading-[0.88] tracking-[-0.02em] sm:text-[50px]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {lastName}
                  </h2>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px]">
                  <OemBadge oem={leader.oem} showName />
                  {leader.team ? (
                    <span className="min-w-0" style={{ color: "var(--sx-ink-3)" }}>
                      <TeamBadge team={leader.team} className="max-w-[280px]" />
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Hero points readout + gap pill */}
              <div className="shrink-0 text-left sm:text-right">
                <div className="flex items-baseline gap-1 sm:justify-end">
                  <span
                    className="font-display tabular-nums text-[44px] font-bold leading-[0.86] tracking-[-0.02em] sm:text-[54px]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {leader.cumulative_points}
                  </span>
                  <span
                    className="text-[10.5px] font-semibold uppercase tracking-[0.09em]"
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

            {/* Clean unboxed bottom season stat strip aligned beside flush portrait */}
            <div
              className="grid grid-cols-3 gap-3 pt-3"
              style={{ borderTop: "1px solid var(--sx-divider-soft)" }}
            >
              <div>
                <div
                  className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: "var(--sx-ink-3)" }}
                >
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
                <div
                  className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: "var(--sx-ink-3)" }}
                >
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
                <div
                  className="text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: "var(--sx-ink-3)" }}
                >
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
          </div>
        </div>
      </button>
    </section>
  );
});
