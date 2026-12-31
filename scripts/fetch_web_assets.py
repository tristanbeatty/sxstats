"""Opt-in local downloader for user-supplied rider headshots, OEM marks, and team logos.

Reads a JSON or CSV mapping of `{slug, url}` entries (with category `riders`, `oems`, or `teams`),
validates URL scheme, image Content-Type, file size, and basic file signatures, writes files into
`web/public/assets/{riders,oems,teams}/`, and refreshes manifests via `scripts/sync_web_assets.py`.

This tool never scrapes search results, never runs in CI, and never commits binaries automatically.

Supported input formats:
  1. Grouped JSON object:
     {"riders": [{"slug": "ken-roczen", "url": "https://..."}], "oems": [...], "teams": [...]}
  2. Flat JSON array:
     [{"category": "riders", "slug": "ken-roczen", "url": "https://..."}]
     (or [{"slug": "...", "url": "..."}] when --category is supplied)
  3. CSV:
     Header `category,slug,url` (or `slug,url` when --category is supplied)

Usage:
    python scripts/fetch_web_assets.py --input path/to/assets.json --dry-run
    python scripts/fetch_web_assets.py --input path/to/riders.csv --category riders
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "web" / "public" / "assets"
SYNC_SCRIPT = ROOT / "scripts" / "sync_web_assets.py"

VALID_CATEGORIES = ("riders", "oems", "teams")
CONTENT_TYPE_EXT: dict[str, str] = {
    "image/webp": ".webp",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/svg+xml": ".svg",
}
ALLOWED_EXTS_BY_CATEGORY: dict[str, set[str]] = {
    "riders": {".webp", ".png", ".jpg"},
    "oems": {".svg", ".webp", ".png", ".jpg"},
    "teams": {".svg", ".webp", ".png", ".jpg"},
}
DEFAULT_MAX_BYTES = 5 * 1024 * 1024


@dataclass(frozen=True)
class AssetEntry:
    category: str
    slug: str
    url: str


def normalize_slug(category: str, raw_slug: str) -> str:
    stem = raw_slug.strip().lower()
    if category == "oems":
        key = re.sub(r"[^a-z0-9]+", "", stem)
    else:
        key = re.sub(r"[^a-z0-9]+", "-", stem).strip("-")
    if not key or ".." in raw_slug or "/" in raw_slug or "\\" in raw_slug:
        raise ValueError(f"Invalid slug for {category!r}: {raw_slug!r}")
    return key


def validate_url(url: str) -> str:
    cleaned = url.strip()
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError(f"Unsupported or invalid URL (http/https required): {url!r}")
    return cleaned


def load_entries(input_path: Path, default_category: str | None = None) -> list[AssetEntry]:
    if not input_path.is_file():
        raise FileNotFoundError(f"Input mapping file not found: {input_path}")
    if default_category and default_category not in VALID_CATEGORIES:
        raise ValueError(f"Invalid --category {default_category!r}; choose from {VALID_CATEGORIES}")

    suffix = input_path.suffix.lower()
    entries: list[AssetEntry] = []

    if suffix == ".json":
        payload = json.loads(input_path.read_text(encoding="utf-8"))
        if isinstance(payload, dict):
            for cat, items in payload.items():
                if cat not in VALID_CATEGORIES:
                    raise ValueError(f"Unknown category key in JSON: {cat!r}")
                if not isinstance(items, list):
                    raise ValueError(f"Category {cat!r} must map to a list of {{slug, url}} objects")
                for item in items:
                    if not isinstance(item, dict):
                        raise ValueError(f"Expected object inside {cat!r}, got {type(item).__name__}")
                    entries.append(
                        AssetEntry(
                            category=cat,
                            slug=normalize_slug(cat, str(item.get("slug", ""))),
                            url=validate_url(str(item.get("url", ""))),
                        )
                    )
        elif isinstance(payload, list):
            for item in payload:
                if not isinstance(item, dict):
                    raise ValueError(f"Expected JSON object in array, got {type(item).__name__}")
                cat = str(item.get("category") or default_category or "").strip().lower()
                if cat not in VALID_CATEGORIES:
                    raise ValueError(
                        f"Missing or invalid category {cat!r}; include 'category' or pass --category"
                    )
                entries.append(
                    AssetEntry(
                        category=cat,
                        slug=normalize_slug(cat, str(item.get("slug", ""))),
                        url=validate_url(str(item.get("url", ""))),
                    )
                )
        else:
            raise ValueError("JSON input must be a grouped object or list of {slug, url} objects")
    elif suffix == ".csv":
        with input_path.open("r", encoding="utf-8-sig", newline="") as fh:
            reader = csv.DictReader(fh)
            for row in reader:
                cat = str(row.get("category") or default_category or "").strip().lower()
                if cat not in VALID_CATEGORIES:
                    raise ValueError(
                        f"Missing or invalid CSV category {cat!r}; include 'category' column or pass --category"
                    )
                slug_raw = str(row.get("slug") or "")
                url_raw = str(row.get("url") or "")
                if not slug_raw.strip() and not url_raw.strip():
                    continue
                entries.append(
                    AssetEntry(
                        category=cat,
                        slug=normalize_slug(cat, slug_raw),
                        url=validate_url(url_raw),
                    )
                )
    else:
        raise ValueError(f"Unsupported input format {suffix!r}; use .json or .csv")

    return entries


def resolve_extension(content_type_header: str, category: str) -> str:
    mime = content_type_header.split(";", 1)[0].strip().lower()
    ext = CONTENT_TYPE_EXT.get(mime)
    if not ext:
        raise ValueError(f"Disallowed Content-Type {mime!r}; expected one of {sorted(CONTENT_TYPE_EXT)}")
    if ext not in ALLOWED_EXTS_BY_CATEGORY[category]:
        raise ValueError(f"Content-Type {mime!r} ({ext}) is not allowed for category {category!r}")
    return ext


def validate_magic_bytes(data: bytes, ext: str) -> None:
    if not data:
        raise ValueError("Downloaded payload is empty")
    if ext == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Payload does not match PNG signature")
    elif ext == ".jpg":
        if not data.startswith(b"\xff\xd8\xff"):
            raise ValueError("Payload does not match JPEG signature")
    elif ext == ".webp":
        if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise ValueError("Payload does not match WebP signature")
    elif ext == ".svg":
        head = data[:512].lstrip().lower()
        if b"<svg" not in head:
            raise ValueError("Payload does not appear to contain an <svg> document")
        if b"<script" in data.lower():
            raise ValueError("Refusing SVG containing <script> tag")


def fetch_and_save(
    entry: AssetEntry,
    assets_dir: Path,
    *,
    timeout: float = 15.0,
    max_bytes: int = DEFAULT_MAX_BYTES,
    overwrite: bool = False,
) -> tuple[str, Path | None, str]:
    target_dir = assets_dir / entry.category
    target_dir.mkdir(parents=True, exist_ok=True)

    existing = [
        p
        for p in target_dir.iterdir()
        if p.is_file() and p.name != "manifest.json" and p.stem.lower() == entry.slug
    ]
    if existing and not overwrite:
        return ("skipped", existing[0], "already exists (use --overwrite to replace)")

    req = urllib.request.Request(
        entry.url,
        headers={"User-Agent": "sxstats-local-asset-fetch/1.0 (opt-in local tool)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
        status = getattr(resp, "status", 200)
        if status != 200:
            raise ValueError(f"HTTP {status}")
        ctype = resp.headers.get("Content-Type", "")
        ext = resolve_extension(ctype, entry.category)
        clen_header = resp.headers.get("Content-Length")
        if clen_header and clen_header.isdigit() and int(clen_header) > max_bytes:
            raise ValueError(f"Content-Length {clen_header} exceeds limit ({max_bytes} bytes)")

        data = resp.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise ValueError(f"Downloaded file exceeds limit ({max_bytes} bytes)")
        validate_magic_bytes(data, ext)

    dest = target_dir / f"{entry.slug}{ext}"
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(dest)
    return ("saved", dest, f"{len(data)} bytes ({ext})")


def run_sync_script(sync_script: Path = SYNC_SCRIPT) -> None:
    subprocess.run([sys.executable, str(sync_script)], check=True)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Opt-in local downloader for user-supplied rider, OEM, and team image assets."
    )
    parser.add_argument("--input", required=True, type=Path, help="Path to JSON or CSV mapping file")
    parser.add_argument(
        "--category",
        choices=VALID_CATEGORIES,
        default=None,
        help="Default category when rows omit 'category' (riders, oems, or teams)",
    )
    parser.add_argument(
        "--assets-dir",
        type=Path,
        default=ASSETS_DIR,
        help="Target assets root (default: web/public/assets)",
    )
    parser.add_argument("--timeout", type=float, default=15.0, help="HTTP timeout in seconds")
    parser.add_argument("--max-mb", type=float, default=5.0, help="Maximum file size in MB")
    parser.add_argument("--overwrite", action="store_true", help="Replace existing local files")
    parser.add_argument("--dry-run", action="store_true", help="Validate mapping without downloading")
    parser.add_argument("--no-sync", action="store_true", help="Skip running sync_web_assets.py")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    max_bytes = max(1, int(args.max_mb * 1024 * 1024))
    entries = load_entries(args.input, default_category=args.category)

    if not entries:
        print("No asset entries found in input file.")
        return 0

    if args.dry_run:
        print(f"Dry run validated {len(entries)} entries (no files written):")
        for e in entries:
            print(f"  [{e.category}] {e.slug} <- {e.url}")
        return 0

    saved = 0
    skipped = 0
    failed = 0
    for e in entries:
        try:
            state, path, detail = fetch_and_save(
                e,
                args.assets_dir,
                timeout=args.timeout,
                max_bytes=max_bytes,
                overwrite=args.overwrite,
            )
            if state == "saved":
                saved += 1
                print(f"SAVED   [{e.category}] {path.name if path else e.slug} ({detail})")
            else:
                skipped += 1
                print(f"SKIPPED [{e.category}] {e.slug} ({detail})")
        except (urllib.error.URLError, ValueError, OSError) as exc:
            failed += 1
            print(f"FAILED  [{e.category}] {e.slug}: {exc}")

    print(f"Summary: {saved} saved, {skipped} skipped, {failed} failed.")
    if not args.no_sync and saved > 0:
        run_sync_script()
    elif args.no_sync:
        print("Skipped sync_web_assets.py (--no-sync).")
    return 1 if failed > 0 and saved == 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
