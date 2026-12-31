import { useEffect, useState } from "react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveOemLogoUrl,
  subscribeAssetManifests,
} from "../../data/assets";
import { oemColorVar } from "../overview/overviewUtils";

const OEM_CODES: Record<string, string> = {
  honda: "HON",
  yamaha: "YAM",
  ktm: "KTM",
  kawasaki: "KAW",
  husqvarna: "HUS",
  gasgas: "GAS",
  suzuki: "SUZ",
  triumph: "TRI",
  beta: "BET",
  ducati: "DUC",
  stark: "STK",
};

/**
 * Displays a local drop-in OEM SVG mark when present in `public/assets/oems/manifest.json`,
 * otherwise renders a clean editorial manufacturer monogram pill with a thin OEM accent stripe.
 */
export function OemBadge({
  oem,
  showName = false,
}: {
  oem: string | null | undefined;
  showName?: boolean;
}) {
  const [, bump] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  const label = oem || "Other";
  const key = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const logoUrl = resolveOemLogoUrl(label);
  const showLogo = Boolean(logoUrl) && logoUrl !== brokenUrl;
  const code = OEM_CODES[key] ?? label.slice(0, 3).toUpperCase();

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
      style={{
        background: "var(--sx-well)",
        color: "var(--sx-ink-2)",
      }}
      title={label}
    >
      {showLogo && logoUrl ? (
        <img
          src={logoUrl}
          alt={label}
          onError={() => setBrokenUrl(logoUrl)}
          className="h-3.5 w-3.5 object-contain"
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden="true"
          className="h-2.5 w-[2.5px] rounded-full"
          style={{ background: oemColorVar(label) }}
        />
      )}
      <span className={showName ? "" : "font-mono-tab tracking-[0.04em]"}>
        {showName ? label : code}
      </span>
    </span>
  );
}
