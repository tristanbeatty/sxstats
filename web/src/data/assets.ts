/**
 * Zero-404 local drop-in asset registry.
 * Reads `public/assets/{riders,oems,teams}/manifest.json` under `import.meta.env.BASE_URL`
 * (works on both `/` locally and `/sxstats/` on GitHub Pages) so components only render `<img>`
 * when a local file is indexed; missing or unreadable files fall back immediately to SVG/text.
 */

interface AssetManifest {
  schema_version: string;
  files: Record<string, string>;
}

const BASE = `${import.meta.env.BASE_URL}assets`;

let riderMap: Record<string, string> = {};
let oemMap: Record<string, string> = {};
let teamMap: Record<string, string> = {};
let loaded = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function fetchManifest(relPath: string): Promise<AssetManifest> {
  return fetch(`${BASE}/${relPath}`)
    .then((res) =>
      res.ok ? (res.json() as Promise<AssetManifest>) : { schema_version: "1.0.0", files: {} },
    )
    .catch(() => ({ schema_version: "1.0.0", files: {} }));
}

export function ensureAssetManifestsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = Promise.all([
    fetchManifest("riders/manifest.json"),
    fetchManifest("oems/manifest.json"),
    fetchManifest("teams/manifest.json"),
  ]).then(([riders, oems, teams]) => {
    riderMap = riders.files ?? {};
    oemMap = oems.files ?? {};
    teamMap = teams.files ?? {};
    loaded = true;
    listeners.forEach((fn) => fn());
  });
  return loadPromise;
}

export function subscribeAssetManifests(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function areAssetManifestsLoaded(): boolean {
  return loaded;
}

export function resolveRiderPortraitUrl(riderId: string | null | undefined): string | null {
  if (!riderId) return null;
  const key = riderId.trim().toLowerCase();
  const filename = riderMap[key];
  return filename ? `${BASE}/riders/${filename}` : null;
}

export function resolveOemLogoUrl(oem: string | null | undefined): string | null {
  if (!oem) return null;
  const key = oem.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const filename = oemMap[key];
  return filename ? `${BASE}/oems/${filename}` : null;
}

export function slugifyTeamName(team: string): string {
  return team
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveTeamLogoUrl(team: string | null | undefined): string | null {
  if (!team) return null;
  const slug = slugifyTeamName(team);
  if (teamMap[slug]) return `${BASE}/teams/${teamMap[slug]}`;
  const compact = slug.replace(/-/g, "");
  const hit = Object.entries(teamMap).find(([k]) => k.replace(/-/g, "") === compact);
  return hit ? `${BASE}/teams/${hit[1]}` : null;
}
