"""Teams & OEMs — Manufacturer battles, reliability, Q-to-Main delta, and segment pace."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.analytics.constructor_metrics import (
    compute_oem_segment_dominance,
    compute_oem_summary,
    compute_team_summary,
)
from sxstats.analytics.rider_metrics import compute_qualifying_to_main_delta
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
)
from sxstats.ui.state import get_effective_table
from sxstats.ui.theme import oem_color

filters = st.session_state["sx_filters"]
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
laps = get_effective_table("laps", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
segments = get_effective_table("segments", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

render_hero(
    "Teams & OEMs",
    "Manufacturer points, podium share, DNF rates, qualifying-to-main gains, and segment dominance.",
    badges_for_dataset(results),
)

if results.empty or sessions.empty:
    empty_data_notice()
    st.stop()

oem_df = compute_oem_summary(results, sessions)
team_df = compute_team_summary(results, sessions)

tab_oem, tab_team, tab_q2m, tab_seg = st.tabs(["OEM Battles", "Teams", "Qualifying to Main", "Segment Pace"])

with tab_oem:
    cmap = {o: oem_color(o) for o in oem_df["oem"].unique()}
    c1, c2 = st.columns(2)
    with c1:
        fig_pts = px.bar(
            oem_df, x="oem", y="total_points", color="oem", color_discrete_map=cmap,
            title="Total Rider Points by OEM", labels={"oem": "", "total_points": "Points"},
        )
        fig_pts.update_layout(showlegend=False)
        st.plotly_chart(fig_pts, width="stretch")
    with c2:
        fig_pod = px.pie(
            oem_df[oem_df["podiums"] > 0], values="podiums", names="oem", color="oem",
            color_discrete_map=cmap, hole=0.52, title="Podium Share by OEM",
        )
        st.plotly_chart(fig_pod, width="stretch")
    st.dataframe(oem_df, width="stretch", hide_index=True)
    render_export_bar(oem_df, "sx_oem_summary", fig=fig_pts)

with tab_team:
    cmap_t = {o: oem_color(o) for o in team_df["oem"].unique()}
    fig_t = px.bar(
        team_df.head(15).sort_values("total_points"),
        x="total_points", y="team", color="oem", orientation="h", color_discrete_map=cmap_t,
        title="Top 15 Teams by Points", labels={"total_points": "Points", "team": "", "oem": ""},
    )
    st.plotly_chart(fig_t, width="stretch")
    st.dataframe(team_df, width="stretch", hide_index=True)

with tab_q2m:
    q2m = compute_qualifying_to_main_delta(sessions, results)
    if q2m.empty:
        st.info("Qualifying and Main pairings are unavailable in the active filters.")
    else:
        q_agg = q2m.groupby(["oem"], as_index=False).agg(
            avg_qual_pos=("qual_pos", "mean"),
            avg_main_pos=("main_pos", "mean"),
            avg_pos_delta=("pos_delta", "mean"),
            samples=("rider_id", "count"),
        ).round(2)
        cmap_q = {o: oem_color(o) for o in q_agg["oem"].unique()}
        fig_q = px.bar(
            q_agg.sort_values("avg_pos_delta", ascending=False),
            x="oem", y="avg_pos_delta", color="oem", color_discrete_map=cmap_q,
            title="Average Positions Gained (Qualifying to Main)",
            labels={"oem": "", "avg_pos_delta": "Positions (+ gained)"},
        )
        fig_q.update_layout(showlegend=False)
        st.plotly_chart(fig_q, width="stretch")
        st.dataframe(q_agg, width="stretch", hide_index=True)

with tab_seg:
    if segments.empty:
        st.info("No segment data available for active filters.")
    else:
        ev_ids_set = set(events["event_id"])
        seg_sub = segments[segments["event_id"].isin(ev_ids_set)]
        laps_sub = laps[laps["event_id"].isin(ev_ids_set)] if not laps.empty else laps
        seg_dom = compute_oem_segment_dominance(seg_sub, results, laps_sub, clean_only=filters.clean_laps_only)
        if seg_dom.empty:
            st.info("No matched segment records.")
        else:
            cmap_s = {o: oem_color(o) for o in seg_dom["oem"].unique()}
            fig_s = px.bar(
                seg_dom, x="segment_label", y="gap_to_fastest_ms", color="oem",
                barmode="group", color_discrete_map=cmap_s,
                title="Gap to Fastest OEM by Segment (ms)",
                labels={"segment_label": "", "gap_to_fastest_ms": "Gap (ms)", "oem": ""},
            )
            st.plotly_chart(fig_s, width="stretch")
            st.dataframe(seg_dom, width="stretch", hide_index=True)
