# Local Media Assets

Drop local images into these folders so `sxstats` can render them with zero external hotlinks, zero 404 errors, and zero broken image icons. This repository never scrapes or downloads external rider photos, team logos, or OEM trademarks automatically.

## Naming Conventions

1. **Rider headshots (`web/public/assets/riders/`):**
   - Pattern: `{rider_id}.{webp|png|jpg|jpeg}`
   - Examples: `ken-roczen.webp`, `hunter-lawrence.png`, `haiden-deegan.jpg`
   - Match the exact `rider_id` slug shown in `data/exports/web/v1/overview.json` (or `web/src/data/preseason2027.ts`).

2. **OEM marks (`web/public/assets/oems/`):**
   - Pattern: `{oem_slug}.{svg|webp|png|jpg|jpeg}` (lowercased alphanumeric)
   - Examples: `honda.svg`, `yamaha.svg`, `ktm.svg`, `kawasaki.svg`, `husqvarna.svg`, `gasgas.svg`, `suzuki.svg`, `triumph.svg`, `ducati.svg`, `beta.svg`

3. **Team logos (`web/public/assets/teams/`):**
   - Pattern: `{team-slug}.{svg|webp|png|jpg|jpeg}` (lowercased, non-alphanumerics collapsed to `-`)
   - Examples:
     - `honda-hrc-progressive.svg`
     - `monster-energy-star-racing-yamaha.png`
     - `red-bull-ktm-factory-racing.svg`
     - `monster-energy-kawasaki.svg`
     - `quad-lock-honda-racing.png`
     - `progressive-insurance-cycle-gear-ecstar-suzuki.png`

## Syncing Manifests After Adding or Removing Files

Run from the repository root:

```powershell
python scripts/sync_web_assets.py
```

The app checks `riders/manifest.json`, `oems/manifest.json`, and `teams/manifest.json` under `import.meta.env.BASE_URL` (supporting both `/` locally and `/sxstats/` on GitHub Pages) before rendering any `<img>`. Missing or unreadable files fall back automatically to code-generated Supercross number plates, OEM badges, and clean text team names.
