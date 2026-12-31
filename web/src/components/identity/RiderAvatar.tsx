import { useEffect, useState } from "react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../../data/assets";
import type { Division } from "../../data/types";
import { NumberPlate, type PlateSize } from "./NumberPlate";

const SLOT_DIM: Record<PlateSize, { w: number; h: number; numFont: number; plate: PlateSize }> = {
  xs: { w: 38, h: 36, numFont: 12.5, plate: "xs" },
  sm: { w: 44, h: 40, numFont: 13.5, plate: "sm" },
  md: { w: 52, h: 46, numFont: 15, plate: "md" },
  lg: { w: 62, h: 56, numFont: 17, plate: "lg" },
  xl: { w: 84, h: 74, numFont: 20, plate: "xl" },
};

/**
 * Unboxed broadcast-style rider portrait slot.
 * - When a local `.webp` cutout is indexed in `public/assets/riders/manifest.json`, renders the
 *   transparent cutout directly on the row surface with a soft bottom fade and bold italic race
 *   number overlaid on the bottom-right shoulder.
 * - When no portrait exists (or decoding fails), falls back to the hexagonal `NumberPlate`
 *   centered inside the exact same slot footprint so every row stays aligned.
 */
export function RiderAvatar({
  riderId,
  riderName,
  number,
  oem,
  division,
  isLeader = false,
  size = "sm",
  eager = false,
  showOverlayNumber = true,
}: {
  riderId: string;
  riderName: string;
  number: string | number;
  oem?: string | null;
  division?: Division | string;
  isLeader?: boolean;
  size?: PlateSize;
  eager?: boolean;
  showOverlayNumber?: boolean;
}) {
  const [, bump] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  const dim = SLOT_DIM[size];
  const portraitUrl = resolveRiderPortraitUrl(riderId);
  const numStr = String(number || "");

  if (!portraitUrl || portraitUrl === brokenUrl) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center align-middle"
        style={{ width: dim.w, height: dim.h }}
      >
        <NumberPlate
          number={number}
          oem={oem}
          division={division}
          isLeader={isLeader}
          size={dim.plate}
          title={`${riderName} · #${numStr || "—"}${isLeader ? " · Leader" : ""}`}
        />
      </span>
    );
  }

  return (
    <span
      className="relative inline-flex shrink-0 items-end justify-center overflow-visible align-middle"
      style={{ width: dim.w, height: dim.h }}
      title={`${riderName} · #${numStr || "—"}${isLeader ? " · Leader" : ""}`}
    >
      <img
        src={portraitUrl}
        alt={riderName}
        onError={() => setBrokenUrl(portraitUrl)}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="sx-cutout-mask h-full w-full select-none object-contain object-bottom"
      />
      {showOverlayNumber && numStr && numStr !== "—" ? (
        <span
          aria-hidden="true"
          className="sx-cutout-num pointer-events-none absolute bottom-[-1px] right-[-2px]"
          style={{
            fontSize: numStr.length >= 3 ? dim.numFont - 1.5 : dim.numFont,
            color: isLeader ? "var(--sx-cutout-num-leader)" : "var(--sx-ink)",
          }}
        >
          {numStr}
        </span>
      ) : null}
    </span>
  );
}
