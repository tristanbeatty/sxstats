"""Non-destructive manual override overlay and JSON persistence helpers."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from sxstats.config import OVERRIDES_DIR
from sxstats.ingestion.normalizer import normalize_alias_key
from sxstats.schemas import ALLOWED_EVENT_METADATA_FIELDS, ALLOWED_RESULT_PATCH_FIELDS

ALIASES_FILE = "rider_aliases.json"
RESULT_PATCHES_FILE = "result_patches.json"
EVENT_METADATA_FILE = "event_metadata.json"
MANUAL_EVENTS_FILE = "manual_events.json"
SCORING_PRESETS_FILE = "custom_scoring_presets.json"


def _read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return default


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def load_alias_entries(overrides_dir: Path = OVERRIDES_DIR) -> list[dict[str, Any]]:
    data = _read_json(overrides_dir / ALIASES_FILE, [])
    return data if isinstance(data, list) else []


def load_alias_map(overrides_dir: Path = OVERRIDES_DIR) -> dict[str, str]:
    """Return normalized raw_name -> canonical rider_id dictionary."""
    mapping: dict[str, str] = {}
    for entry in load_alias_entries(overrides_dir):
        raw = entry.get("raw_name", "")
        rider_id = entry.get("rider_id", "")
        if raw and rider_id:
            mapping[normalize_alias_key(raw)] = str(rider_id)
    return mapping


def save_alias_entry(raw_name: str, rider_id: str, note: str = "", overrides_dir: Path = OVERRIDES_DIR) -> None:
    entries = load_alias_entries(overrides_dir)
    key = normalize_alias_key(raw_name)
    entries = [e for e in entries if normalize_alias_key(e.get("raw_name", "")) != key]
    entries.append(
        {
            "raw_name": raw_name,
            "rider_id": rider_id,
            "note": note,
            "updated_at_utc": datetime.now(UTC).isoformat(),
        }
    )
    _write_json(overrides_dir / ALIASES_FILE, entries)


def load_result_patches(overrides_dir: Path = OVERRIDES_DIR) -> list[dict[str, Any]]:
    data = _read_json(overrides_dir / RESULT_PATCHES_FILE, [])
    return data if isinstance(data, list) else []


def upsert_result_patch(
    session_id: str,
    rider_id: str,
    updates: dict[str, Any],
    reason: str = "",
    overrides_dir: Path = OVERRIDES_DIR,
) -> dict[str, Any]:
    """Persist or update a single keyed result patch in result_patches.json."""
    filtered = {k: v for k, v in updates.items() if k in ALLOWED_RESULT_PATCH_FIELDS}
    if not filtered:
        raise ValueError(f"No patchable fields in {list(updates.keys())}")
    patches = load_result_patches(overrides_dir)
    now = datetime.now(UTC).isoformat()
    for patch in patches:
        if patch.get("session_id") == session_id and patch.get("rider_id") == rider_id:
            patch.setdefault("set", {}).update(filtered)
            if reason:
                patch["reason"] = reason
            patch["updated_at_utc"] = now
            _write_json(overrides_dir / RESULT_PATCHES_FILE, patches)
            return patch

    new_patch = {
        "session_id": session_id,
        "rider_id": rider_id,
        "set": filtered,
        "reason": reason,
        "updated_at_utc": now,
    }
    patches.append(new_patch)
    _write_json(overrides_dir / RESULT_PATCHES_FILE, patches)
    return new_patch


def load_event_metadata(overrides_dir: Path = OVERRIDES_DIR) -> dict[str, dict[str, Any]]:
    data = _read_json(overrides_dir / EVENT_METADATA_FILE, {})
    return data if isinstance(data, dict) else {}


def upsert_event_metadata(
    event_id: str,
    updates: dict[str, Any],
    overrides_dir: Path = OVERRIDES_DIR,
) -> dict[str, Any]:
    filtered = {k: v for k, v in updates.items() if k in ALLOWED_EVENT_METADATA_FIELDS}
    all_meta = load_event_metadata(overrides_dir)
    entry = all_meta.get(event_id, {})
    entry.update(filtered)
    entry["updated_at_utc"] = datetime.now(UTC).isoformat()
    all_meta[event_id] = entry
    _write_json(overrides_dir / EVENT_METADATA_FILE, all_meta)
    return entry


def load_scoring_presets(overrides_dir: Path = OVERRIDES_DIR) -> dict[str, dict[str, Any]]:
    data = _read_json(overrides_dir / SCORING_PRESETS_FILE, {})
    return data if isinstance(data, dict) else {}


def save_scoring_preset(
    name: str,
    points: list[int],
    description: str = "",
    drop_worst_rounds: int = 0,
    apply_event_multiplier: bool = True,
    overrides_dir: Path = OVERRIDES_DIR,
) -> None:
    presets = load_scoring_presets(overrides_dir)
    presets[name] = {
        "description": description,
        "points": [int(p) for p in points],
        "drop_worst_rounds": int(drop_worst_rounds),
        "apply_event_multiplier": bool(apply_event_multiplier),
    }
    _write_json(overrides_dir / SCORING_PRESETS_FILE, presets)


def apply_event_metadata(events_df: pd.DataFrame, overrides_dir: Path = OVERRIDES_DIR) -> pd.DataFrame:
    """Overlay event_metadata.json onto raw events DataFrame."""
    meta = load_event_metadata(overrides_dir)
    if not meta or events_df.empty:
        return events_df
    out = events_df.copy()
    for event_id, fields in meta.items():
        mask = out["event_id"] == event_id
        if not mask.any():
            continue
        for field, val in fields.items():
            if field in ALLOWED_EVENT_METADATA_FIELDS and field in out.columns:
                out.loc[mask, field] = val
    return out


def apply_result_patches(
    results_df: pd.DataFrame,
    patches: list[dict[str, Any]] | None = None,
    overrides_dir: Path = OVERRIDES_DIR,
) -> pd.DataFrame:
    """Apply manual result patches without mutating raw Parquet files."""
    if results_df.empty:
        return results_df
    active_patches = patches if patches is not None else load_result_patches(overrides_dir)
    if not active_patches:
        if "has_manual_override" not in results_df.columns:
            out = results_df.copy()
            out["has_manual_override"] = False
            return out
        return results_df

    out = results_df.copy()
    if "has_manual_override" not in out.columns:
        out["has_manual_override"] = False

    # Alias map also remaps rider_ids cleanly if needed
    for patch in active_patches:
        sid = patch.get("session_id")
        rid = patch.get("rider_id")
        updates = patch.get("set", {})
        if not sid or not rid or not isinstance(updates, dict):
            continue
        mask = (out["session_id"] == sid) & (out["rider_id"] == rid)
        if not mask.any():
            continue
        for field, value in updates.items():
            if field in ALLOWED_RESULT_PATCH_FIELDS and field in out.columns:
                out.loc[mask, field] = value
        out.loc[mask, "has_manual_override"] = True
    return out


def apply_alias_remaps(df: pd.DataFrame, overrides_dir: Path = OVERRIDES_DIR) -> pd.DataFrame:
    """Remap rider_id column using rider_aliases.json when raw names match."""
    alias_map = load_alias_map(overrides_dir)
    if not alias_map or df.empty or "rider_id" not in df.columns:
        return df
    out = df.copy()
    if "rider_name" in out.columns:
        keys = out["rider_name"].fillna("").map(normalize_alias_key)
        mapped = keys.map(alias_map)
        out["rider_id"] = mapped.where(mapped.notna(), out["rider_id"])
    return out


def build_patch_bundle(patches: list[dict[str, Any]], meta: dict[str, dict[str, Any]]) -> str:
    """Serialize Cloud-session overrides for one-click download and Git commit."""
    payload = {
        "exported_at_utc": datetime.now(UTC).isoformat(),
        "result_patches": patches,
        "event_metadata": meta,
    }
    return json.dumps(payload, indent=2, ensure_ascii=False)
