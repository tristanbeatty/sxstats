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
import { shortLastName } from "./overviewUtils";

/**
 * Compact Red Plate Leader Showcase card at the top-left of Pit Board.
 * Keeps the hero high-level so the Standings Ledger sits cleanly above the fold.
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

  return (
    <section
      aria-label="Red plate points leader showcase"
      className="sx-card relative overflow-hidden p-5 sm:p-6"
    >
      {/* Subtle top red-plate accent hairline */}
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
            <div className="flex shrink-0 items-center gap-2.5">
              <NumberPlate
                number={bikeNumber}
                oem={leader.oem}
                division={division}
                isLeader
                size="xl"
                title={`${leader.rider_name} · #${bikeNumber} · Red Plate Leader`}
              />
              {showPortrait && portraitUrl ? (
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
                    onError={() => setBrokenUrl(portraitUrl)}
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
                  <span style={{ color: "var(--sx-ink-3)" }}>
                    <TeamBadge team={leader.team} className="max-w-[260px]" />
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
            <div
              className="text-[10px] font-semibold uppercase tracking-[0.07em]"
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
              className="text-[10px] font-semibold uppercase tracking-[0.07em]"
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
              className="text-[10px] font-semibold uppercase tracking-[0.07em]"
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
      </button>
    </section>
  );
});
