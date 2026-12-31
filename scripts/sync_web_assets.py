"""Refresh zero-404 asset manifests for local drop-in rider portraits, OEM marks, and team logos.

Never scrapes or downloads external media; indexes only files already placed locally.

Usage:
    python scripts/sync_web_assets.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "web" / "public" / "assets"
RIDER_EXTS = {".webp", ".png", ".jpg", ".jpeg"}
LOGO_EXTS = {".svg", ".webp", ".png", ".jpg", ".jpeg"}


def _sync_folder(folder: Path, allowed_exts: set[str], normalize: str = "lower") -> int:
    folder.mkdir(parents=True, exist_ok=True)
    files: dict[str, str] = {}
    for entry in sorted(folder.iterdir()):
        if not entry.is_file() or entry.name == "manifest.json":
            continue
        if entry.suffix.lower() not in allowed_exts:
            continue
        stem = entry.stem.strip().lower()
        if normalize == "alnum":
            key = re.sub(r"[^a-z0-9]+", "", stem)
        elif normalize == "slug":
            key = re.sub(r"[^a-z0-9]+", "-", stem).strip("-")
        else:
            key = stem
        if key and key not in files:
            files[key] = entry.name
    manifest_path = folder / "manifest.json"
    manifest_path.write_text(
        json.dumps({"schema_version": "1.0.0", "files": files}, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(files)


def main() -> None:
    rider_count = _sync_folder(ASSETS_DIR / "riders", RIDER_EXTS, normalize="lower")
    oem_count = _sync_folder(ASSETS_DIR / "oems", LOGO_EXTS, normalize="alnum")
    team_count = _sync_folder(ASSETS_DIR / "teams", LOGO_EXTS, normalize="slug")
    print(f"Synced asset manifests: {rider_count} riders, {oem_count} oems, {team_count} teams.")


if __name__ == "__main__":
    main()
