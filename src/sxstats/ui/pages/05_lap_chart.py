"""Lap Chart — Running positions, passes made, laps led, and start-to-finish flow."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.analytics.race_metrics import compute_lap_flow_metrics, compute_start_vs_finish_matrix
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_kpi_card,
    render_section_title,
)
from sxstats.ui.state import get_effective_table

filters = st.session_state["sx_filters"]
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
lap_chart = get_effective_table("lap_chart", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

if not events.empty:
    events = events.sort_values(["season", "event_date"], ascending=[False, False])

render_hero(
    "Lap Chart",
    "Position changes lap by lap, laps led, total passes, and Lap-1 to checkered flag correlation.",
    badges_for_dataset(lap_chart),
)

if events.empty or lap_chart.empty:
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

lc = lap_chart[lap_chart["session_id"] == sid].copy()
s_res = results[results["session_id"] == sid]
if lc.empty:
    empty_data_notice("No lap chart data recorded for this session.")
    st.stop()

name_map = s_res.set_index("rider_id")["rider_name"].to_dict() if not s_res.empty else {}
lc["rider_name"] = lc["rider_id"].map(name_map).fillna(lc["rider_id"])
flow = compute_lap_flow_metrics(lc)
flow["rider_name"] = flow["rider_id"].map(name_map).fillna(flow["rider_id"])

leader_row = flow.sort_values("laps_led", ascending=False).iloc[0]
mover_row = flow.sort_values("net_positions_gained", ascending=False).iloc[0]
c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card("Most Laps Led", str(leader_row["rider_name"]), f"{int(leader_row['laps_led'])} laps")
with c2:
    render_kpi_card("Biggest Mover", str(mover_row["rider_name"]), f"+{int(mover_row['net_positions_gained'])} spots")
with c3:
    lap1_p1 = flow[flow["lap_1_pos"] == 1]
    render_kpi_card("Lap-1 Leader", str(lap1_p1["rider_name"].iloc[0]) if not lap1_p1.empty else "—", "Holeshot estimate")
with c4:
    render_kpi_card("Total Passes", f"{int(flow['positions_gained_total'].sum())}", "Across the field")

top_n = st.slider("Riders in chart", min_value=5, max_value=min(22, len(flow)), value=min(10, len(flow)))
shown_ids = flow.sort_values("final_chart_pos").head(top_n)["rider_id"].tolist()
bump_df = lc[lc["rider_id"].isin(shown_ids)].sort_values(["rider_name", "lap_number"])

fig_bump = px.line(
    bump_df,
    x="lap_number",
    y="position",
    color="rider_name",
    markers=True,
    title="Running Position by Lap (P1 at Top)",
    labels={"lap_number": "Lap", "position": "Position", "rider_name": ""},
)
fig_bump.update_traces(line=dict(width=2.0), marker=dict(size=4.5))
fig_bump.update_yaxes(autorange="reversed", dtick=1)
st.plotly_chart(fig_bump, width="stretch")

left, right = st.columns(2)
with left:
    render_section_title("Laps Led")
    led_df = flow[flow["laps_led"] > 0].sort_values("laps_led", ascending=False)
    if not led_df.empty:
        fig_led = px.bar(led_df, x="rider_name", y="laps_led", labels={"rider_name": "", "laps_led": "Laps"})
        fig_led.update_traces(marker_color="#409CFF")
        st.plotly_chart(fig_led, width="stretch")
    else:
        st.info("No laps-led records available.")

with right:
    render_section_title("Start (Lap 1) vs. Finish")
    mat = compute_start_vs_finish_matrix(lc)
    mat["rider_name"] = mat["rider_id"].map(name_map).fillna(mat["rider_id"])
    fig_svf = px.scatter(
        mat,
        x="lap_1_pos",
        y="final_chart_pos",
        color="net_positions_gained",
        hover_name="rider_name",
        color_continuous_scale="RdYlGn",
        labels={"lap_1_pos": "Lap 1 Position", "final_chart_pos": "Finish Position", "net_positions_gained": "Net Gain"},
    )
    fig_svf.add_shape(type="line", x0=1, y0=1, x1=len(flow), y1=len(flow), line=dict(color="#8E8E93", dash="dash", width=1.2))
    st.plotly_chart(fig_svf, width="stretch")

render_section_title("Race Flow Table")
st.dataframe(
    flow[["rider_name", "lap_1_pos", "final_chart_pos", "net_positions_gained", "laps_led", "laps_in_top3", "positions_gained_total", "positions_lost_total", "peak_pos", "lowest_pos"]],
    width="stretch",
    hide_index=True,
)
render_export_bar(flow, f"lap_flow_{sid}", fig=fig_bump)
