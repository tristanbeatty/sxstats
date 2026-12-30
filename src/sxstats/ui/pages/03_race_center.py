"""Race Center — Round-by-round session classifications and gate picks."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.ingestion.normalizer import format_ms
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_kpi_card,
)
from sxstats.ui.state import get_effective_table
from sxstats.ui.theme import oem_color

filters = st.session_state["sx_filters"]
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
lineups = get_effective_table("starting_lineups", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

if not events.empty:
    events = events.sort_values(["season", "event_date"], ascending=[False, False])

render_hero(
    "Race Center",
    "Qualifying, heats, LCQs, Triple Crown races, Main Events, and starting gate picks.",
    badges_for_dataset(events),
)

if events.empty:
    empty_data_notice()
    st.stop()

ev_labels = {f"{r['event_name']}  ·  R{int(r['round_number']):02d}": r["event_id"] for _, r in events.iterrows()}
event_id = ev_labels[st.selectbox("Event", list(ev_labels.keys()))]
ev_row = events[events["event_id"] == event_id].iloc[0]

c1, c2, c3, c4 = st.columns(4)
with c1:
    render_kpi_card("Venue", str(ev_row["venue"]), str(ev_row["city_state"]))
with c2:
    render_kpi_card("Format", str(ev_row["format_type"]).replace("_", " ").title(), f"Roof: {ev_row['roof_type']}")
with c3:
    render_kpi_card("Date", str(ev_row["event_date"]), f"Round {int(ev_row['round_number'])}")
with c4:
    render_kpi_card("Conditions", str(ev_row["weather_summary"]), str(ev_row["dirt_notes"]))

ev_sessions = sessions[sessions["event_id"] == event_id].sort_values("session_order") if not sessions.empty else sessions
if ev_sessions.empty:
    empty_data_notice("No sessions recorded for this event.")
    st.stop()

sess_labels = {f"{r['session_name']}  ({r['championship_division']})": r["session_id"] for _, r in ev_sessions.iterrows()}
session_id = sess_labels[st.selectbox("Session", list(sess_labels.keys()))]
s_row = ev_sessions[ev_sessions["session_id"] == session_id].iloc[0]

status_pill = (
    '<span class="sx-badge sx-badge-official">Official</span>'
    if bool(s_row["is_official"])
    else '<span class="sx-badge sx-badge-synth">Provisional</span>'
)
pts_pill = '<span class="sx-badge sx-badge-info">Points Paying</span>' if bool(s_row["is_points_paying"]) else ""
st.markdown(
    f'<div class="sx-pill-row" style="margin:0.35rem 0 0.85rem 0;">{status_pill}{pts_pill}'
    f'<span class="sx-badge sx-badge-neutral sx-mono">{s_row["clock_format"]} · {s_row["scheduled_laps"]} laps · {s_row["num_segments"]} segments</span></div>',
    unsafe_allow_html=True,
)

res = results[results["session_id"] == session_id].sort_values("position").copy()
if res.empty:
    empty_data_notice("No results rows found for this session.")
    st.stop()

res["Total Time"] = res["total_time_ms"].map(format_ms)
res["Gap"] = res["gap_leader_ms"].map(lambda x: "—" if x in (None, 0) else f"+{format_ms(x, include_minutes=False)}")
res["Interval"] = res["interval_ms"].map(lambda x: "—" if x in (None, 0) else f"+{format_ms(x, include_minutes=False)}")
res["Best Lap"] = res["best_lap_ms"].map(format_ms)
res["Avg Lap"] = res["avg_lap_ms"].map(format_ms)
if not filters.show_lap1_holeshot_proxy:
    res["Holeshot"] = res.apply(
        lambda r: "HS" if (r["holeshot"] and r["holeshot_source"] in {"official", "manual"}) else "",
        axis=1,
    )
else:
    res["Holeshot"] = res.apply(
        lambda r: ("HS" if r["holeshot_source"] in {"official", "manual"} else "HS (est.)") if r["holeshot"] else "",
        axis=1,
    )

tab_res, tab_gate, tab_pace = st.tabs(["Classification", "Gate Picks", "Best Lap Comparison"])

with tab_res:
    disp = [
        "position", "bike_number", "rider_name", "oem", "team", "status",
        "laps_completed", "Total Time", "Gap", "Interval", "Best Lap", "best_lap_num",
        "Avg Lap", "points_earned", "Holeshot", "penalty_note",
    ]
    st.dataframe(res[disp], width="stretch", hide_index=True)
    render_export_bar(res, f"results_{session_id}")

with tab_gate:
    lu = lineups[lineups["session_id"] == session_id].sort_values("gate_pick") if not lineups.empty else lineups
    if lu.empty:
        st.info("No starting lineup recorded for this session.")
    else:
        merged_lu = lu.merge(
            res[["rider_id", "rider_name", "position"]].rename(columns={"position": "finish_pos"}),
            on="rider_id",
            how="left",
        )
        merged_lu["gain_vs_qual"] = merged_lu["qualifying_position"] - merged_lu["finish_pos"]
        st.dataframe(
            merged_lu[["gate_pick", "qualifying_position", "bike_number", "rider_name", "oem", "team", "finish_pos", "gain_vs_qual"]],
            width="stretch",
            hide_index=True,
        )

with tab_pace:
    plot_df = res[res["best_lap_ms"].notna()].copy()
    plot_df["best_lap_sec"] = plot_df["best_lap_ms"] / 1000.0
    fig = px.bar(
        plot_df.sort_values("best_lap_sec"),
        x="rider_name",
        y="best_lap_sec",
        color="oem",
        color_discrete_map={o: oem_color(o) for o in plot_df["oem"].unique()},
        title=f"{s_row['session_name']} Best Lap (s)",
        labels={"rider_name": "", "best_lap_sec": "Seconds", "oem": ""},
    )
    st.plotly_chart(fig, width="stretch")
    render_export_bar(plot_df, f"best_laps_{session_id}", fig=fig)
