"""Refresh zero-404 asset manifests for local drop-in rider portraits and OEM marks.

Usage:
    python scripts/sync_web_assets.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "web" / "public" / "assets"
RIDER_EXTS = {".webp", ".png", ".jpg", ".jpeg"}
OEM_EXTS = {".svg", ".webp", ".png"}


def _sync_folder(folder: Path, allowed_exts: set[str]) -> int:
    folder.mkdir(parents=True, exist_ok=True)
    files: dict[str, str] = {}
    for entry in sorted(folder.iterdir()):
        if not entry.is_file() or entry.name == "manifest.json":
            continue
        if entry.suffix.lower() not in allowed_exts:
            continue
        key = entry.stem.strip().lower()
        # Keep deterministic preference if multiple formats exist for the same stem
        if key not in files:
            files[key] = entry.name
    manifest_path = folder / "manifest.json"
    manifest_path.write_text(
        json.dumps({"schema_version": "1.0.0", "files": files}, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(files)


def main() -> None:
    rider_count = _sync_folder(ASSETS_DIR / "riders", RIDER_EXTS)
    oem_count = _sync_folder(ASSETS_DIR / "oems", OEM_EXTS)
    print(f"Synced asset manifests: {rider_count} riders, {oem_count} oems.")


if __name__ == "__main__":
    main()
