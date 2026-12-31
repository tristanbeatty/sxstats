import { useEffect, useState } from "react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveTeamLogoUrl,
  subscribeAssetManifests,
} from "../../data/assets";

/**
 * Displays a local drop-in team logo when indexed in `public/assets/teams/manifest.json`;
 * otherwise renders clean team text with zero 404s or broken image icons.
 */
export function TeamBadge({
  team,
  className = "",
}: {
  team: string | null | undefined;
  className?: string;
}) {
  const [, bump] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bump((n) => n + 1));
  }, []);

  if (!team) return null;
  const logoUrl = resolveTeamLogoUrl(team);
  const showLogo = Boolean(logoUrl) && logoUrl !== brokenUrl;

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}
      title={team}
    >
      {showLogo && logoUrl ? (
        <img
          src={logoUrl}
          alt={team}
          onError={() => setBrokenUrl(logoUrl)}
          className="h-3.5 w-auto max-w-[44px] shrink-0 object-contain"
          loading="lazy"
        />
      ) : null}
      <span className="truncate">{team}</span>
    </span>
  );
}
