# Local Media Assets

Drop local images into these folders so `sxstats` can render them offline with zero external hotlinks and zero 404 console errors.

## Naming Conventions
- **Rider portraits:** `web/public/assets/riders/{rider_id}.{webp|png|jpg|jpeg}`
  - Example: `eli-tomac.webp`, `ken-roczen.png`, `hunter-lawrence.jpg`
  - Match the exact `rider_id` slug shown in `data/exports/web/v1/overview.json`.
- **OEM marks:** `web/public/assets/oems/{oem_slug}.{svg|webp|png}`
  - Example: `honda.svg`, `yamaha.svg`, `ktm.svg`, `kawasaki.svg`, `husqvarna.svg`, `gasgas.svg`, `suzuki.svg`, `triumph.svg`

## Refresh Manifests After Dropping Files
Run from the repository root:

```bash
python scripts/sync_web_assets.py
```

The app checks `riders/manifest.json` and `oems/manifest.json` before rendering any `<img>`. Missing assets automatically fall back to code-generated Supercross front number plates and geometric OEM badges.
