# sxstats

Interactive analytics, telemetry, and data-manipulation platform for **Monster Energy AMA Supercross** (`450SX`, `250SX-East`, `250SX-West`), including Triple Crowns and East/West Showdowns (**2023–2026**, 68/68 real official rounds from `supermotocross.com` and LiveTime Scoring).

## Architecture

- **Data & Analytics Source of Truth (Python):**
  - `data/parquet/` — Snappy-compressed partitioned Parquet tables (`2.19 MB` total across 2023–2026; 0 synthetic rows)
  - `data/overrides/` — human-maintained corrections (`result_patches.json`, `event_metadata.json`, `rider_aliases.json`, `custom_scoring_presets.json`), never overwritten by CI
  - `src/sxstats/ingestion/smx_web_adapter.py` — live Supercross scraper (`supermotocross.com` HTML + LiveTime S1–S8 sectors for 2025+)
  - `src/sxstats/export_web.py` — emits compact columnar JSON under `data/exports/web/v1/` (heavy per-round `telemetry/` slices are gitignored and built locally / in CI)
- **Web Frontend (`web/`):** React 19 + TypeScript + Vite 7 + Tailwind CSS v4 + Apache ECharts + TanStack Table + Zustand, styled with Apple Dark HIG tokens and zero emoji chrome.
- **Legacy Streamlit UI (`app.py`, `.streamlit/`, `src/sxstats/ui/`):** Kept intact and isolated until you approve removing/archiving it.

## Quick Start

### React Frontend (`web/`)
```powershell
# Export JSON artifacts + lazy per-round telemetry slices
python scripts\run_ingest.py --mode export-web --sync-web-public

# Run frontend dev server (desktop + phone on same Wi-Fi)
npm --prefix web run dev
```

### Live Supercross Ingestion CLI
```powershell
# Ingest a single round (e.g. 2026 Daytona Round 8)
python scripts\run_ingest.py --mode single-round --season 2026 --round 8

# Incremental current-season check (daily GitHub Actions job)
python scripts\run_ingest.py --mode incremental --series SX

# Full 2023-2026 backfill
python scripts\run_ingest.py --mode backfill --season 2023,2024,2025,2026 --replace-synthetic
```

### Legacy Streamlit UI (Still Available)
```powershell
.\.venv\Scripts\Activate.ps1
streamlit run app.py
```

## GitHub Pages & Daily Automation

1. Push this repo to GitHub (`main` branch, public repo for free Pages & Actions).
2. In GitHub **Settings -> Pages**, set **Source** to **GitHub Actions**.
3. Workflows in `.github/workflows/`:
   - `ingest_race_data.yml` — runs daily at `08:30 UTC` (+ manual trigger), ingests new rounds/revisions, exports lightweight summary JSONs, runs QA tests, commits `data/parquet/` + `data/exports/`, and chains directly into `deploy_pages.yml`.
   - `deploy_pages.yml` — regenerates all JSON + `telemetry/` slices into `web/public/data/v1`, runs `typecheck`, `lint`, `test`, `vite build`, and deploys `web/dist` to GitHub Pages.

## Verification

```powershell
# Python
ruff check src tests scripts
pytest -v

# Frontend
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web test
npm --prefix web run build
```
