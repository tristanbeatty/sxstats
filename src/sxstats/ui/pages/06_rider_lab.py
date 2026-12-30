"""Riders — Career profiles (2023+) and head-to-head Supercross matchups."""

from __future__ import annotations

import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from sxstats.analytics.rider_metrics import compute_head_to_head, compute_rider_career_summary
from sxstats.ingestion.normalizer import format_ms
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_kpi_card,
)
from sxstats.ui.state import get_effective_table

filters = st.session_state["sx_filters"]
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
segments = get_effective_table("segments", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

render_hero(
    "Riders",
    "Head-to-head matchups, segment comparisons, finish distributions, and career Supercross totals.",
    badges_for_dataset(results),
)

if results.empty or sessions.empty:
    empty_data_notice()
    st.stop()

career = compute_rider_career_summary(results, sessions)
if career.empty:
    empty_data_notice("No points-paying rider results match current filters.")
    st.stop()

tab_h2h, tab_profile, tab_board = st.tabs(["Head-to-Head", "Rider Profile", "Leaderboard"])

rider_name_to_id = dict(zip(career["rider_name"], career["rider_id"], strict=True))
all_names = career["rider_name"].tolist()

with tab_h2h:
    c_a, c_b = st.columns(2)
    with c_a:
        name_a = st.selectbox("Rider A", all_names, index=0)
    with c_b:
        name_b = st.selectbox("Rider B", all_names, index=min(1, len(all_names) - 1))

    rid_a, rid_b = rider_name_to_id[name_a], rider_name_to_id[name_b]
    h2h = compute_head_to_head(results, sessions, rid_a, rid_b, points_paying_only=True)
    if h2h["shared_races"] == 0:
        st.info(f"{name_a} and {name_b} share no Main Events in the selected seasons.")
    else:
        k1, k2, k3, k4 = st.columns(4)
        with k1:
            render_kpi_card("Shared Mains", str(h2h["shared_races"]), f"Ties: {h2h['ties']}")
        with k2:
            render_kpi_card(f"{name_a} Ahead", str(h2h["a_wins"]), f"Avg finish P{h2h['avg_finish_a']}")
        with k3:
            render_kpi_card(f"{name_b} Ahead", str(h2h["b_wins"]), f"Avg finish P{h2h['avg_finish_b']}")
        with k4:
            edge = name_a if h2h["a_wins"] >= h2h["b_wins"] else name_b
            render_kpi_card("Matchup Edge", edge, f"{max(h2h['a_wins'], h2h['b_wins'])}–{min(h2h['a_wins'], h2h['b_wins'])}")

        h_df = h2h["df"].copy()
        fig_h = go.Figure()
        fig_h.add_trace(go.Scatter(x=h_df["event_id"], y=h_df["position_a"], mode="lines+markers", name=name_a, line=dict(width=2.1, color="#409CFF")))
        fig_h.add_trace(go.Scatter(x=h_df["event_id"], y=h_df["position_b"], mode="lines+markers", name=name_b, line=dict(width=2.1, color="#FF9F0A")))
        fig_h.update_yaxes(autorange="reversed", title="Finish Position")
        fig_h.update_layout(title=f"{name_a} vs. {name_b}")
        st.plotly_chart(fig_h, width="stretch")

        if not segments.empty:
            seg_ab = segments[segments["rider_id"].isin([rid_a, rid_b]) & segments["session_id"].isin(set(h_df["session_id"]))]
            if not seg_ab.empty:
                seg_ab = seg_ab.copy()
                seg_ab["rider_name"] = seg_ab["rider_id"].map({rid_a: name_a, rid_b: name_b})
                seg_cmp = seg_ab.groupby(["segment_label", "rider_name"], as_index=False)["segment_time_ms"].mean()
                seg_cmp["avg_sec"] = (seg_cmp["segment_time_ms"] / 1000.0).round(3)
                fig_seg = px.bar(
                    seg_cmp,
                    x="segment_label",
                    y="avg_sec",
                    color="rider_name",
                    barmode="group",
                    title="Average Segment Time (Shared Mains, s)",
                    labels={"segment_label": "", "avg_sec": "Seconds", "rider_name": ""},
                )
                st.plotly_chart(fig_seg, width="stretch")

        st.dataframe(
            h_df.assign(
                best_a=h_df["best_lap_ms_a"].map(format_ms),
                best_b=h_df["best_lap_ms_b"].map(format_ms),
            )[["season", "event_id", "position_a", "position_b", "best_a", "best_b", "points_earned_a", "points_earned_b"]],
            width="stretch",
            hide_index=True,
        )

with tab_profile:
    chosen = st.selectbox("Select Rider", all_names, key="profile_pick")
    rid = rider_name_to_id[chosen]
    row = career[career["rider_id"] == rid].iloc[0]
    p1, p2, p3, p4, p5 = st.columns(5)
    with p1:
        render_kpi_card("Starts", str(int(row["starts"])), str(row["oem"]))
    with p2:
        render_kpi_card("Wins", str(int(row["wins"])), f"{row['win_rate_pct']}%")
    with p3:
        render_kpi_card("Podiums", str(int(row["podiums"])), f"{row['podium_rate_pct']}%")
    with p4:
        render_kpi_card("Avg Finish", f"P{row['avg_finish']}", f"DNFs: {int(row['dnfs'])}")
    with p5:
        render_kpi_card("Holeshots", str(int(row["holeshots"])), f"{int(row['total_points'])} pts")

    pay_ids = set(sessions[sessions["is_points_paying"].fillna(False)]["session_id"])
    r_hist = results[(results["rider_id"] == rid) & (results["session_id"].isin(pay_ids))].sort_values(["season", "event_id"])
    fig_hist = px.histogram(
        r_hist,
        x="position",
        nbins=22,
        title=f"{chosen} Finish Distribution",
        labels={"position": "Finish Position", "count": "Starts"},
    )
    fig_hist.update_traces(marker_color="#409CFF")
    st.plotly_chart(fig_hist, width="stretch")
    st.dataframe(
        r_hist[["season", "event_id", "oem", "team", "position", "status", "points_earned", "holeshot", "penalty_note"]],
        width="stretch",
        hide_index=True,
    )

with tab_board:
    st.dataframe(
        career[["rider_name", "oem", "team", "starts", "wins", "podiums", "top5s", "top10s", "holeshots", "dnfs", "avg_finish", "win_rate_pct", "podium_rate_pct", "total_points"]],
        width="stretch",
        hide_index=True,
    )
    render_export_bar(career, "sx_rider_career_summary")
