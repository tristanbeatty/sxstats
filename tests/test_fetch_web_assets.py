"""Offline unit tests for scripts/fetch_web_assets.py (zero live network requests)."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

SCRIPT_PATH = Path(__file__).resolve().parent.parent / "scripts" / "fetch_web_assets.py"
SPEC = importlib.util.spec_from_file_location("fetch_web_assets", SCRIPT_PATH)
assert SPEC and SPEC.loader
mod = importlib.util.module_from_spec(SPEC)
sys.modules["fetch_web_assets"] = mod
SPEC.loader.exec_module(mod)


class _FakeHeaders(dict):
    def get(self, key: str, default: str = "") -> str:
        return super().get(key, default)


class _FakeResponse:
    def __init__(self, body: bytes, content_type: str, status: int = 200) -> None:
        self._body = body
        self.status = status
        self.headers = _FakeHeaders(
            {"Content-Type": content_type, "Content-Length": str(len(body))}
        )

    def read(self, n: int = -1) -> bytes:
        return self._body if n < 0 else self._body[:n]

    def __enter__(self) -> _FakeResponse:
        return self

    def __exit__(self, *_: object) -> bool:
        return False


def test_load_entries_grouped_json_and_csv(tmp_path: Path) -> None:
    jp = tmp_path / "assets.json"
    jp.write_text(
        json.dumps(
            {
                "riders": [{"slug": "ken-roczen", "url": "https://example.com/kr.png"}],
                "oems": [{"slug": "Suzuki", "url": "https://example.com/suz.svg"}],
                "teams": [{"slug": "Honda HRC Progressive", "url": "https://example.com/hrc.png"}],
            }
        ),
        encoding="utf-8",
    )
    entries = mod.load_entries(jp)
    assert [(e.category, e.slug) for e in entries] == [
        ("riders", "ken-roczen"),
        ("oems", "suzuki"),
        ("teams", "honda-hrc-progressive"),
    ]

    cp = tmp_path / "riders.csv"
    cp.write_text("slug,url\neli-tomac,https://example.com/et.webp\n", encoding="utf-8")
    csv_entries = mod.load_entries(cp, default_category="riders")
    assert len(csv_entries) == 1
    assert csv_entries[0].category == "riders"
    assert csv_entries[0].slug == "eli-tomac"


def test_rejects_path_traversal_and_bad_scheme() -> None:
    with pytest.raises(ValueError, match="Invalid slug"):
        mod.normalize_slug("riders", "../escape")
    with pytest.raises(ValueError, match="http/https"):
        mod.validate_url("file:///etc/passwd")


def test_validates_content_type_and_magic_bytes() -> None:
    assert mod.resolve_extension("image/png; charset=binary", "riders") == ".png"
    with pytest.raises(ValueError, match="Disallowed Content-Type"):
        mod.resolve_extension("text/html", "riders")
    with pytest.raises(ValueError, match="not allowed for category"):
        mod.resolve_extension("image/svg+xml", "riders")

    png = b"\x89PNG\r\n\x1a\n" + b"data"
    mod.validate_magic_bytes(png, ".png")
    with pytest.raises(ValueError, match="PNG signature"):
        mod.validate_magic_bytes(b"<html>not a png</html>", ".png")
    with pytest.raises(ValueError, match="<script>"):
        mod.validate_magic_bytes(b"<svg><script>alert(1)</script></svg>", ".svg")


def test_fetch_save_skip_and_sync_invocation(tmp_path: Path) -> None:
    mapping = tmp_path / "list.json"
    mapping.write_text(
        json.dumps([{"category": "oems", "slug": "honda", "url": "https://example.com/honda.svg"}]),
        encoding="utf-8",
    )
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"></svg>'
    assets_dir = tmp_path / "assets"

    with (
        patch.object(
            mod.urllib.request,
            "urlopen",
            return_value=_FakeResponse(svg, "image/svg+xml"),
        ),
        patch.object(mod, "run_sync_script") as mock_sync,
    ):
        rc = mod.main(["--input", str(mapping), "--assets-dir", str(assets_dir)])
        assert rc == 0
        assert (assets_dir / "oems" / "honda.svg").read_bytes() == svg
        mock_sync.assert_called_once()

        # Re-run skips existing file without re-running sync
        mock_sync.reset_mock()
        rc2 = mod.main(["--input", str(mapping), "--assets-dir", str(assets_dir)])
        assert rc2 == 0
        mock_sync.assert_not_called()
