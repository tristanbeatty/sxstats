"""Standings — Cumulative Supercross championship points and gap progression."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_section_title,
)
from sxstats.ui.state import get_effective_table

filters = st.session_state["sx_filters"]
standings = get_effective_table("standings", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

render_hero(
    "Standings",
    f"Cumulative championship points, deficit to the red plate, and round-by-round scoring for {filters.division}.",
    badges_for_dataset(standings),
)

if standings.empty:
    empty_data_notice()
    st.stop()

col_a, col_b, col_c = st.columns([1.2, 1.0, 1.0])
with col_a:
    avail_divs = sorted(standings["championship_division"].unique())
    default_idx = avail_divs.index(filters.division) if filters.division in avail_divs else 0
    chosen_div = st.selectbox("Division", avail_divs, index=default_idx)
with col_b:
    avail_seasons = sorted(standings[standings["championship_division"] == chosen_div]["season"].unique(), reverse=True)
    chosen_season = st.selectbox("Season", avail_seasons)
with col_c:
    top_n = st.slider("Riders in charts", min_value=3, max_value=15, value=8)

sub = standings[
    (standings["championship_division"] == chosen_div)
    & (standings["season"] == chosen_season)
].copy()
if sub.empty:
    empty_data_notice("No standings found for that division and season.")
    st.stop()

max_rnd = int(sub["round_number"].max())
rnd_pick = (
    st.slider("Standings through round", min_value=1, max_value=max_rnd, value=max_rnd)
    if max_rnd > 1
    else max_rnd
)
snap = sub[sub["round_number"] == rnd_pick].sort_values("rank")

if not events.empty:
    sub = sub.merge(events[["event_id", "event_name"]].drop_duplicates(), on="event_id", how="left")

top_riders = snap.head(top_n)["rider_id"].tolist()
rider_filter = st.multiselect(
    "Visible riders",
    options=snap["rider_name"].tolist(),
    default=snap.head(top_n)["rider_name"].tolist(),
)
chart_df = sub[(sub["round_number"] <= rnd_pick) & (sub["rider_name"].isin(rider_filter))].sort_values("round_number")

render_section_title(f"{chosen_season} {chosen_div} · After Round {rnd_pick}")
disp_cols = [
    "rank", "rider_name", "oem", "team", "round_points",
    "cumulative_points", "gap_to_leader", "wins", "podiums", "top5s", "top10s", "dnfs",
]
st.dataframe(snap[disp_cols], width="stretch", hide_index=True)

tab1, tab2, tab3 = st.tabs(["Points Progression", "Gap to Leader", "Scoring Matrix"])
with tab1:
    fig_pts = px.line(
        chart_df,
        x="round_number",
        y="cumulative_points",
        color="rider_name",
        markers=True,
        hover_data=["round_points", "rank", "gap_to_leader"],
        title=f"{chosen_season} {chosen_div} Cumulative Points",
        labels={"round_number": "Round", "cumulative_points": "Points", "rider_name": ""},
    )
    fig_pts.update_traces(line=dict(width=2.1), marker=dict(size=5))
    st.plotly_chart(fig_pts, width="stretch")
    render_export_bar(snap[disp_cols], f"standings_{chosen_season}_{chosen_div}_r{rnd_pick}", fig=fig_pts)

with tab2:
    fig_gap = px.area(
        chart_df,
        x="round_number",
        y="gap_to_leader",
        color="rider_name",
        line_group="rider_name",
        title=f"{chosen_season} {chosen_div} Points Deficit (0 = Leader)",
        labels={"round_number": "Round", "gap_to_leader": "Points Behind", "rider_name": ""},
    )
    fig_gap.update_traces(opacity=0.22)
    st.plotly_chart(fig_gap, width="stretch")

with tab3:
    pivot_df = sub[sub["rider_id"].isin(top_riders)].pivot_table(
        index="rider_name",
        columns="round_number",
        values="round_points",
        aggfunc="sum",
        fill_value=0,
    )
    pivot_df.columns = [f"R{int(c)}" for c in pivot_df.columns]
    pivot_df["Total"] = pivot_df.sum(axis=1)
    pivot_df = pivot_df.sort_values("Total", ascending=False)
    st.dataframe(pivot_df, width="stretch")
