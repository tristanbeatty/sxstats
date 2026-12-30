"""Lap Telemetry — Lap traces, consistency, segment deltas, and theoretical ideal laps."""

from __future__ import annotations

import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from sxstats.analytics.race_metrics import compute_field_breakdown
from sxstats.analytics.rider_metrics import (
    compute_lap_consistency,
    compute_theoretical_ideal_laps,
    filter_clean_laps,
)
from sxstats.ingestion.normalizer import format_ms
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_section_title,
)
from sxstats.ui.state import get_effective_table

filters = st.session_state["sx_filters"]
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
laps = get_effective_table("laps", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
segments = get_effective_table("segments", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

if not events.empty:
    events = events.sort_values(["season", "event_date"], ascending=[False, False])

render_hero(
    "Lap Telemetry",
    "Lap-by-lap pace traces, track degradation, consistency spreads, segment deltas, and ideal laps.",
    badges_for_dataset(laps),
)

if events.empty or laps.empty:
    empty_data_notice()
    st.stop()

col1, col2 = st.columns(2)
with col1:
    ev_map = {f"{r['event_name']}  ·  R{int(r['round_number']):02d}": r["event_id"] for _, r in events.iterrows()}
    ev_id = ev_map[st.selectbox("Event", list(ev_map.keys()))]
with col2:
    ev_sess = sessions[sessions["event_id"] == ev_id].sort_values("session_order")
    if ev_sess.empty:
        empty_data_notice()
        st.stop()
    s_map = {f"{r['session_name']}  ({r['championship_division']})": r["session_id"] for _, r in ev_sess.iterrows()}
    sid = s_map[st.selectbox("Session", list(s_map.keys()))]

s_res = results[results["session_id"] == sid].sort_values("position")
s_laps = laps[laps["session_id"] == sid].copy()
s_segs = segments[segments["session_id"] == sid].copy() if not segments.empty else segments

if s_laps.empty:
    empty_data_notice("No lap timing records found for this session.")
    st.stop()

name_map = s_res.set_index("rider_id")["rider_name"].to_dict() if not s_res.empty else {}
s_laps["rider_name"] = s_laps["rider_id"].map(name_map).fillna(s_laps["rider_id"])
rider_options = s_res["rider_name"].tolist() if not s_res.empty else sorted(s_laps["rider_name"].unique())
selected_riders = st.multiselect(
    "Compare riders",
    options=rider_options,
    default=rider_options[:4],
)

tab_pace, tab_cons, tab_seg, tab_ideal = st.tabs([
    "Lap Pace",
    "Consistency & Degradation",
    "Segment Deltas",
    "Ideal Lap",
])

with tab_pace:
    clean_laps = filter_clean_laps(s_laps, clean_only=filters.clean_laps_only)
    trace = clean_laps[clean_laps["rider_name"].isin(selected_riders)].copy()
    trace["lap_sec"] = trace["lap_time_ms"] / 1000.0
    mode_txt = "Clean Green-Flag Laps" if filters.clean_laps_only else "All Raw Laps"
    fig_trace = px.line(
        trace.sort_values("lap_number"),
        x="lap_number",
        y="lap_sec",
        color="rider_name",
        markers=True,
        title=f"Lap Time Progression ({mode_txt})",
        labels={"lap_number": "Lap", "lap_sec": "Seconds", "rider_name": ""},
    )
    fig_trace.update_traces(line=dict(width=2.0), marker=dict(size=4.5))
    breakdown = compute_field_breakdown(s_laps, clean_only=filters.clean_laps_only)
    if not breakdown.empty:
        fig_trace.add_trace(
            go.Scatter(
                x=breakdown["lap_number"],
                y=breakdown["median_ms"] / 1000.0,
                name="Field Median",
                mode="lines",
                line=dict(color="#8E8E93", width=1.6, dash="dash"),
            )
        )
    st.plotly_chart(fig_trace, width="stretch")
    if not trace.empty:
        fig_box = px.violin(
            trace,
            x="rider_name",
            y="lap_sec",
            color="rider_name",
            box=True,
            points="all",
            title="Lap Distribution",
            labels={"rider_name": "", "lap_sec": "Seconds"},
        )
        fig_box.update_layout(showlegend=False)
        st.plotly_chart(fig_box, width="stretch")
    render_export_bar(trace, f"laps_{sid}", fig=fig_trace)

with tab_cons:
    cons = compute_lap_consistency(s_laps, clean_only=filters.clean_laps_only)
    if cons.empty:
        st.info("Not enough valid laps to compute consistency metrics.")
    else:
        cons["rider_name"] = cons["rider_id"].map(name_map).fillna(cons["rider_id"])
        disp = cons.copy()
        for col in ("best_lap_ms", "median_lap_ms", "mean_lap_ms", "iqr_ms", "std_ms"):
            show_mins = col not in {"iqr_ms", "std_ms"}
            disp[col.replace("_ms", "")] = disp[col].map(
                lambda x, inc=show_mins: format_ms(x, include_minutes=inc)
            )
        st.dataframe(
            disp[["rider_name", "valid_laps", "best_lap", "median_lap", "mean_lap", "iqr", "std", "cv_pct", "degradation_ms_per_lap"]],
            width="stretch",
            hide_index=True,
        )
        fig_deg = px.scatter(
            cons,
            x="iqr_ms",
            y="degradation_ms_per_lap",
            size="valid_laps",
            color="median_lap_ms",
            hover_name="rider_name",
            color_continuous_scale="Blues",
            title="Consistency (IQR ms) vs. Degradation (ms/lap)",
            labels={"iqr_ms": "IQR Consistency (ms)", "degradation_ms_per_lap": "Slope (ms/lap)", "median_lap_ms": "Median (ms)"},
        )
        st.plotly_chart(fig_deg, width="stretch")

with tab_seg:
    if s_segs.empty:
        st.info("No segment splits available for this session.")
    else:
        valid_keys = filter_clean_laps(s_laps, clean_only=filters.clean_laps_only)[["rider_id", "lap_number"]]
        sc = s_segs.merge(valid_keys, on=["rider_id", "lap_number"], how="inner")
        sc["rider_name"] = sc["rider_id"].map(name_map).fillna(sc["rider_id"])
        seg_avg = sc.groupby(["rider_name", "segment_label"], as_index=False)["segment_time_ms"].mean()
        fastest_per_seg = seg_avg.groupby("segment_label")["segment_time_ms"].transform("min")
        seg_avg["delta_sec"] = (seg_avg["segment_time_ms"] - fastest_per_seg) / 1000.0
        focus_riders = selected_riders if selected_riders else rider_options[:10]
        heat_pivot = (
            seg_avg[seg_avg["rider_name"].isin(focus_riders)]
            .pivot(index="rider_name", columns="segment_label", values="delta_sec")
            .round(3)
        )
        fig_heat = px.imshow(
            heat_pivot,
            text_auto=".3f",
            aspect="auto",
            color_continuous_scale=[[0.0, "#193A27"], [0.5, "#3A3218"], [1.0, "#4A1E1D"]],
            title="Average Segment Delta vs. Fastest Rider (s)",
            labels={"color": "Delta (s)"},
        )
        st.plotly_chart(fig_heat, width="stretch")

        render_section_title("Fastest Single Segments")
        best_seg_tbl = (
            sc.sort_values("segment_time_ms")
            .groupby("segment_label", as_index=False)
            .first()[["segment_label", "rider_name", "lap_number", "segment_time_ms"]]
        )
        best_seg_tbl["time"] = best_seg_tbl["segment_time_ms"].map(lambda x: format_ms(x, include_minutes=False))
        st.dataframe(best_seg_tbl[["segment_label", "rider_name", "lap_number", "time"]], width="stretch", hide_index=True)

with tab_ideal:
    ideal = compute_theoretical_ideal_laps(s_laps, s_segs, clean_only=filters.clean_laps_only)
    if ideal.empty:
        st.info("Segment splits are required to calculate theoretical ideal laps.")
    else:
        ideal["rider_name"] = ideal["rider_id"].map(name_map).fillna(ideal["rider_id"])
        ideal["actual_best"] = ideal["actual_best_ms"].map(format_ms)
        ideal["ideal_lap"] = ideal["ideal_lap_ms"].map(format_ms)
        ideal["time_left_on_table_s"] = (ideal["potential_gain_ms"] / 1000.0).round(3)
        st.dataframe(
            ideal[["rider_name", "actual_best", "ideal_lap", "time_left_on_table_s", "segments_covered"]].head(20),
            width="stretch",
            hide_index=True,
        )
        fig_id = px.bar(
            ideal.head(15).sort_values("potential_gain_ms", ascending=False),
            x="rider_name",
            y="time_left_on_table_s",
            title="Potential Gain: Actual Best Minus Theoretical Sectors (s)",
            labels={"rider_name": "", "time_left_on_table_s": "Seconds"},
        )
        fig_id.update_traces(marker_color="#409CFF")
        st.plotly_chart(fig_id, width="stretch")
        render_export_bar(ideal, f"ideal_laps_{sid}", fig=fig_id)
