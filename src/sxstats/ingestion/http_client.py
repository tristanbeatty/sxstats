"""Polite, rate-limited HTTP client with SHA-256 disk caching for timing sheets."""

from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass
from pathlib import Path

import httpx

from sxstats.config import RAW_CACHE_DIR

DEFAULT_USER_AGENT = "sxstats-data-pipeline/0.1 (+https://github.com/sxstats; polite-research-bot)"


@dataclass
class FetchedAsset:
    """Result of fetching a remote URL or reading from the local disk cache."""

    url: str
    content: bytes
    content_sha256: str
    from_cache: bool
    status_code: int
    content_type: str = ""


class PoliteHTTPClient:
    """Rate-limited httpx wrapper with retries, exponential backoff, and SHA-256 cache."""

    def __init__(
        self,
        cache_dir: Path = RAW_CACHE_DIR,
        min_interval_sec: float = 0.75,
        timeout_sec: float = 25.0,
        max_retries: int = 3,
        user_agent: str = DEFAULT_USER_AGENT,
    ) -> None:
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.min_interval_sec = min_interval_sec
        self.max_retries = max_retries
        self._last_request_ts = 0.0
        self._client = httpx.Client(
            headers={"User-Agent": user_agent},
            follow_redirects=True,
            timeout=timeout_sec,
        )

    def _cache_path(self, url: str) -> Path:
        digest = hashlib.sha256(url.encode("utf-8")).hexdigest()[:24]
        suffix = ".pdf" if url.lower().split("?")[0].endswith(".pdf") else ".bin"
        return self.cache_dir / f"{digest}{suffix}"

    def _throttle(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if elapsed < self.min_interval_sec:
            time.sleep(self.min_interval_sec - elapsed)
        self._last_request_ts = time.monotonic()

    def fetch(self, url: str, force_refresh: bool = False) -> FetchedAsset:
        """Fetch bytes from URL, using local cache unless force_refresh=True."""
        cache_file = self._cache_path(url)
        if cache_file.exists() and not force_refresh:
            data = cache_file.read_bytes()
            return FetchedAsset(
                url=url,
                content=data,
                content_sha256=hashlib.sha256(data).hexdigest(),
                from_cache=True,
                status_code=200,
            )

        last_exc: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                self._throttle()
                resp = self._client.get(url)
                if resp.status_code in {429, 500, 502, 503, 504}:
                    time.sleep(2 ** attempt)
                    continue
                resp.raise_for_status()
                data = resp.content
                cache_file.write_bytes(data)
                return FetchedAsset(
                    url=url,
                    content=data,
                    content_sha256=hashlib.sha256(data).hexdigest(),
                    from_cache=False,
                    status_code=resp.status_code,
                    content_type=resp.headers.get("content-type", ""),
                )
            except (httpx.HTTPError, OSError) as exc:
                last_exc = exc
                if attempt < self.max_retries - 1:
                    time.sleep(2 ** attempt)
        raise RuntimeError(f"Failed to fetch {url} after {self.max_retries} attempts: {last_exc}")

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> PoliteHTTPClient:
        return self

    def __exit__(self, *args: object) -> None:
        self.close()
