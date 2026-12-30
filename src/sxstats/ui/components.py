"""Reusable minimal Apple-style UI widgets: headers, metric cells, pills, exports."""

from __future__ import annotations

import io

import pandas as pd
import plotly.graph_objects as go
import streamlit as st


def render_hero(title: str, subtitle: str, badges_html: str = "") -> None:
    """Render a quiet, structured page header (no gradient, no accent stripe)."""
    pills = f'<div class="sx-pill-row">{badges_html}</div>' if badges_html else ""
    st.markdown(
        f"""
        <div class="sx-header">
          <div class="sx-header-top">
            <div>
              <h1 class="sx-title">{title}</h1>
              <p class="sx-subtitle">{subtitle}</p>
            </div>
            {pills}
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )


def render_section_title(text: str) -> None:
    """Render a restrained section heading matching Apple Headline/Title 3 scale."""
    st.markdown(f'<div class="sx-section-title">{text}</div>', unsafe_allow_html=True)


def render_kpi_card(label: str, value: str, sub: str = "") -> None:
    """Render a single compact grouped metric cell with tabular numerals."""
    sub_html = f'<div class="sx-kpi-sub">{sub}</div>' if sub else ""
    st.markdown(
        f"""
        <div class="sx-kpi">
          <div class="sx-kpi-label">{label}</div>
          <div class="sx-kpi-val">{value}</div>
          {sub_html}
        </div>
        """,
        unsafe_allow_html=True,
    )


def badges_for_dataset(df: pd.DataFrame) -> str:
    """Build subtle text-labeled status pills for dataset provenance."""
    if df.empty:
        return '<span class="sx-badge sx-badge-warn">No Data</span>'
    pills = []
    if "is_synthetic" in df.columns and df["is_synthetic"].fillna(False).any():
        if df["is_synthetic"].fillna(False).all():
            pills.append('<span class="sx-badge sx-badge-synth">Seed Dataset</span>')
        else:
            pills.append('<span class="sx-badge sx-badge-synth">Seed + Live</span>')
    else:
        pills.append('<span class="sx-badge sx-badge-official">Official Data</span>')
    if "has_manual_override" in df.columns and df["has_manual_override"].fillna(False).any():
        pills.append('<span class="sx-badge sx-badge-info">Overrides Applied</span>')
    return "".join(pills)


def render_export_bar(df: pd.DataFrame, filename_stem: str, fig: go.Figure | None = None) -> None:
    """Action-oriented export bar using plain clear labels (no emojis)."""
    if df.empty and fig is None:
        return
    cols = st.columns(4)
    if not df.empty:
        with cols[0]:
            st.download_button(
                "Export CSV",
                data=df.to_csv(index=False).encode("utf-8"),
                file_name=f"{filename_stem}.csv",
                mime="text/csv",
                width="stretch",
            )
        with cols[1]:
            st.download_button(
                "Export JSON",
                data=df.to_json(orient="records", indent=2).encode("utf-8"),
                file_name=f"{filename_stem}.json",
                mime="application/json",
                width="stretch",
            )
        with cols[2]:
            buf = io.BytesIO()
            df.to_parquet(buf, index=False, compression="snappy")
            st.download_button(
                "Export Parquet",
                data=buf.getvalue(),
                file_name=f"{filename_stem}.parquet",
                mime="application/octet-stream",
                width="stretch",
            )
    if fig is not None:
        with cols[3]:
            html_bytes = fig.to_html(include_plotlyjs="cdn", full_html=True).encode("utf-8")
            st.download_button(
                "Export Chart HTML",
                data=html_bytes,
                file_name=f"{filename_stem}.html",
                mime="text/html",
                width="stretch",
            )


def empty_data_notice(message: str = "No records match the active filters.") -> None:
    """Display a calm, actionable empty-state notice."""
    st.info(
        f"{message} Adjust Season or Division in the sidebar, or run "
        "`python scripts/run_ingest.py --mode seed` to rebuild local data."
    )
