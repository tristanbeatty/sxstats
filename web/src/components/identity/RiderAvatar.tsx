import { useEffect, useState } from "react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../../data/assets";
import type { Division } from "../../data/types";
import { NumberPlate, type PlateSize } from "./NumberPlate";

const AVATAR_PX: Record<PlateSize, number> = {
  xs: 26,
  sm: 36,
  md: 42,
  lg: 50,
  xl: 64,
};

/**
 * Displays a local drop-in rider portrait when present in `public/assets/riders/manifest.json`;
 * otherwise falls back instantaneously to the code-generated SX `NumberPlate` (zero 404s).
 */
export function RiderAvatar({
  riderId,
  riderName,
  number,
  oem,
  division,
  isLeader = false,
  size = "sm",
}: {
  riderId: string;
  riderName: string;
  number: string | number;
  oem?: string | null;
  division?: Division | string;
  isLeader?: boolean;
  size?: PlateSize;
}) {
  const [, bump] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  const portraitUrl = resolveRiderPortraitUrl(riderId);
  if (!portraitUrl || portraitUrl === brokenUrl) {
    return (
      <NumberPlate
        number={number}
        oem={oem}
        division={division}
        isLeader={isLeader}
        size={size}
        title={`${riderName} · #${number}${isLeader ? " · Leader" : ""}`}
      />
    );
  }

  const px = AVATAR_PX[size];
  return (
    <span
      className="relative inline-flex shrink-0 overflow-hidden rounded-[11px]"
      style={{
        width: px,
        height: px,
        background: "var(--sx-well)",
        boxShadow: isLeader
          ? "0 0 0 2px var(--sx-red-plate-bg)"
          : "0 0 0 1px var(--sx-divider-soft)",
      }}
      title={`${riderName} · #${number}`}
    >
      <img
        src={portraitUrl}
        alt={riderName}
        onError={() => setBrokenUrl(portraitUrl)}
        className="h-full w-full object-cover object-top"
        loading="lazy"
      />
    </span>
  );
}
