"""Data Health — Ingestion manifest, SHA-256 provenance, and QA coverage."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.ui.components import (
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_kpi_card,
    render_section_title,
)
from sxstats.ui.state import get_effective_table

manifest = get_effective_table("raw_manifest", include_synthetic=True)
events = get_effective_table("events", include_synthetic=True)
sessions = get_effective_table("sessions", include_synthetic=True)
results = get_effective_table("results", include_synthetic=True)
laps = get_effective_table("laps", include_synthetic=True)
segments = get_effective_table("segments", include_synthetic=True)

render_hero(
    "Data Health",
    "Source URLs, SHA-256 hashes, Official vs. Provisional status, QA anomalies, and season coverage.",
    '<span class="sx-badge sx-badge-official">Pipeline Monitor</span>',
)

if manifest.empty and events.empty:
    empty_data_notice()
    st.stop()

ok_n = int((manifest["qa_status"] == "ok").sum()) if not manifest.empty else 0
warn_n = int((manifest["qa_status"].isin(["warning", "partial"])).sum()) if not manifest.empty else 0
err_n = int((manifest["qa_status"].isin(["error", "fetch_failed", "parse_failed"])).sum()) if not manifest.empty else 0
official_n = int(manifest["is_official"].fillna(False).sum()) if not manifest.empty else 0

c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card("Manifest Sheets", str(len(manifest)), f"{official_n} official")
with c2:
    render_kpi_card("QA Passing", str(ok_n), "No anomalies")
with c3:
    render_kpi_card("Warnings", str(warn_n), "Partial or flagged")
with c4:
    render_kpi_card("Errors", str(err_n), "Retried on next sync")

render_section_title("Season Coverage")
if not events.empty:
    cov = events.groupby(["season"], as_index=False).agg(rounds=("event_id", "nunique"))
    if not sessions.empty:
        cov = cov.merge(sessions.groupby(["season"], as_index=False).agg(sessions=("session_id", "nunique")), on="season", how="left")
    if not results.empty:
        cov = cov.merge(results.groupby(["season"], as_index=False).agg(results_rows=("rider_id", "count")), on="season", how="left")
    if not laps.empty:
        cov = cov.merge(laps.groupby(["season"], as_index=False).agg(lap_rows=("lap_number", "count")), on="season", how="left")
    if not segments.empty:
        cov = cov.merge(segments.groupby(["season"], as_index=False).agg(segment_rows=("segment_index", "count")), on="season", how="left")
    cov = cov.fillna(0)
    st.dataframe(cov, width="stretch", hide_index=True)

    fig_cov = px.bar(
        cov, x="season", y="rounds",
        title="Supercross Rounds Loaded per Season",
        labels={"season": "Season", "rounds": "Rounds"},
    )
    fig_cov.update_traces(marker_color="#409CFF")
    fig_cov.update_xaxes(dtick=1)
    st.plotly_chart(fig_cov, width="stretch")

render_section_title("Ingestion Manifest")
if not manifest.empty:
    opts = sorted(manifest["qa_status"].dropna().unique())
    status_filter = st.multiselect("QA Status", options=opts, default=opts)
    mf = manifest[manifest["qa_status"].isin(status_filter)].sort_values("fetched_at_utc", ascending=False)
    st.dataframe(
        mf[["fetched_at_utc", "season", "event_id", "sheet_type", "is_official", "qa_status", "record_count", "parser_version", "qa_notes", "source_url", "content_sha256"]],
        width="stretch",
        hide_index=True,
    )
    render_export_bar(mf, "sx_raw_manifest")
