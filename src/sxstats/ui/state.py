"""Cached data loaders, Supercross sidebar filter state, and Cloud patch staging."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd
import streamlit as st

from sxstats.config import (
    DEFAULT_OUTLIER_FACTOR,
    DIVISIONS,
    is_cloud_environment,
)
from sxstats.db import available_seasons, read_parquet_table
from sxstats.ingestion.overrides import (
    apply_result_patches,
    load_event_metadata,
    load_result_patches,
    load_scoring_presets,
)


@dataclass(frozen=True)
class GlobalFilters:
    """Shared sidebar filter state scoped to AMA Supercross."""

    seasons: list[int]
    division: str
    clean_laps_only: bool
    outlier_factor: float
    include_synthetic: bool
    show_lap1_holeshot_proxy: bool


@st.cache_data(ttl=120, show_spinner=False)
def load_table_cached(
    table_name: str,
    seasons_tuple: tuple[int, ...] | None = None,
    cache_bust: int = 0,
) -> pd.DataFrame:
    """Read a Parquet table with manual overrides applied and memory-safe caching."""
    _ = cache_bust
    seasons = list(seasons_tuple) if seasons_tuple else None
    df = read_parquet_table(table_name, seasons=seasons, apply_overrides=True)
    if not df.empty and "series" in df.columns:
        df = df[df["series"] == "SX"]
    return df


def get_cache_bust() -> int:
    return int(st.session_state.get("sx_cache_bust", 0))


def bump_cache_bust() -> None:
    st.session_state["sx_cache_bust"] = get_cache_bust() + 1
    st.cache_data.clear()


def init_session_state() -> None:
    """Initialize staging buffers for Cloud-mode edits and cache invalidation."""
    st.session_state.setdefault("sx_cache_bust", 0)
    st.session_state.setdefault("sx_cloud_patches", [])
    st.session_state.setdefault("sx_cloud_event_meta", {})


def get_effective_table(
    table_name: str,
    seasons: list[int] | None = None,
    include_synthetic: bool = True,
) -> pd.DataFrame:
    """Load table with repo overrides plus any in-session Cloud-mode staged edits."""
    seasons_tuple = tuple(sorted(seasons)) if seasons else None
    df = load_table_cached(table_name, seasons_tuple=seasons_tuple, cache_bust=get_cache_bust())
    if df.empty:
        return df

    if not include_synthetic and "is_synthetic" in df.columns:
        df = df[~df["is_synthetic"].fillna(False)]

    if is_cloud_environment() or st.session_state.get("sx_cloud_patches"):
        staged_patches = st.session_state.get("sx_cloud_patches", [])
        if table_name == "results" and staged_patches:
            df = apply_result_patches(df, patches=staged_patches)
        staged_meta = st.session_state.get("sx_cloud_event_meta", {})
        if table_name == "events" and staged_meta:
            out = df.copy()
            for eid, fields in staged_meta.items():
                mask = out["event_id"] == eid
                if mask.any():
                    for k, v in fields.items():
                        if k in out.columns:
                            out.loc[mask, k] = v
            df = out
    return df


def render_sidebar_filters() -> GlobalFilters:
    """Render minimal Apple-style sidebar controls for AMA Supercross."""
    init_session_state()

    mode_label = "Cloud · Read-Only" if is_cloud_environment() else "Local · Read/Write"
    mode_class = "sx-badge-info" if is_cloud_environment() else "sx-badge-official"

    st.sidebar.markdown(
        f"""
        <div class="sx-brand">
          <div class="sx-brand-name">sxstats</div>
          <div class="sx-brand-sub">AMA Supercross Telemetry</div>
          <div style="margin-top:0.5rem;">
            <span class="sx-badge {mode_class}">{mode_label}</span>
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    seasons_avail = available_seasons()
    if not seasons_avail:
        seasons_avail = [2026]
    default_seasons = [max(seasons_avail)]
    selected_seasons = st.sidebar.multiselect(
        "Season",
        options=seasons_avail,
        default=default_seasons,
    )
    if not selected_seasons:
        selected_seasons = default_seasons

    division = st.sidebar.selectbox(
        "Division",
        options=DIVISIONS,
        index=0,
    )

    with st.sidebar.expander("Telemetry Options", expanded=False):
        clean_laps_only = st.checkbox(
            "Clean green-flag laps",
            value=True,
            help="Excludes Lap 1 standing start and crash or red-flag outlier laps.",
        )
        outlier_factor = st.slider(
            "Outlier threshold (× median)",
            min_value=1.15,
            max_value=2.00,
            value=float(DEFAULT_OUTLIER_FACTOR),
            step=0.05,
        )
        include_synthetic = st.checkbox(
            "Show seed dataset",
            value=True,
            help="Turn off after backfilling live AMA PDFs to show official timing data only.",
        )
        show_lap1_proxy = st.checkbox(
            "Show Lap-1 holeshot estimate",
            value=True,
            help="Labels the Lap-1 leader as estimated when an official holeshot flag is absent.",
        )

    return GlobalFilters(
        seasons=sorted(selected_seasons),
        division=division,
        clean_laps_only=clean_laps_only,
        outlier_factor=outlier_factor,
        include_synthetic=include_synthetic,
        show_lap1_holeshot_proxy=show_lap1_proxy,
    )


def get_scoring_presets_dict() -> dict[str, dict]:
    return load_scoring_presets()


def get_repo_patch_counts() -> tuple[int, int]:
    return len(load_result_patches()), len(load_event_metadata())
