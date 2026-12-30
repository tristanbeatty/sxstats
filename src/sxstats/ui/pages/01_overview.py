"""Overview — Season snapshot, championship leaders, and latest round summary."""

from __future__ import annotations

import plotly.express as px
import streamlit as st

from sxstats.analytics.race_metrics import compute_holeshot_conversion
from sxstats.ui.components import (
    badges_for_dataset,
    empty_data_notice,
    render_hero,
    render_kpi_card,
    render_section_title,
)
from sxstats.ui.state import get_effective_table, get_repo_patch_counts
from sxstats.ui.theme import oem_color

filters = st.session_state["sx_filters"]

events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
standings = get_effective_table("standings", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
laps = get_effective_table("laps", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
segments = get_effective_table("segments", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
manifest = get_effective_table("raw_manifest", include_synthetic=True)

render_hero(
    "Overview",
    f"AMA Supercross · {', '.join(map(str, filters.seasons))} · {filters.division}",
    badges_for_dataset(events),
)

if events.empty:
    empty_data_notice()
    st.stop()

c1, c2, c3, c4, c5 = st.columns(5)
patch_n, meta_n = get_repo_patch_counts()
hs_stats = compute_holeshot_conversion(results, sessions)
with c1:
    render_kpi_card("Rounds", f"{len(events):,}", f"{len(sessions):,} sessions")
with c2:
    render_kpi_card("Lap Records", f"{len(laps):,}", f"{len(segments):,} segment splits")
with c3:
    last_sync = str(manifest["fetched_at_utc"].max())[:10] if not manifest.empty else "Never"
    render_kpi_card("Last Sync", last_sync, f"{len(manifest):,} sheets indexed")
with c4:
    render_kpi_card("Holeshot to Win", f"{hs_stats['win_rate_pct']}%", f"Podium {hs_stats['podium_rate_pct']}%")
with c5:
    render_kpi_card("Overrides", f"{patch_n + meta_n}", f"{patch_n} results · {meta_n} events")

st.markdown("---")

left, right = st.columns([1.25, 1.0])

with left:
    render_section_title(f"{filters.division} Standings Snapshot")
    div_st = standings[standings["championship_division"] == filters.division] if not standings.empty else standings
    if div_st.empty:
        st.info(f"No standings recorded for {filters.division} in the selected seasons.")
    else:
        latest_season = int(div_st["season"].max())
        s_div = div_st[div_st["season"] == latest_season]
        latest_rnd = int(s_div["round_number"].max())
        snap = s_div[s_div["round_number"] == latest_rnd].sort_values("rank").head(8)
        st.dataframe(
            snap[["rank", "rider_name", "oem", "team", "cumulative_points", "gap_to_leader", "wins", "podiums", "dnfs"]],
            width="stretch",
            hide_index=True,
        )

        top5_ids = snap.head(5)["rider_id"].tolist()
        prog = s_div[s_div["rider_id"].isin(top5_ids)].sort_values("round_number")
        fig = px.line(
            prog,
            x="round_number",
            y="cumulative_points",
            color="rider_name",
            markers=True,
            title=f"{latest_season} {filters.division} Points Trajectory",
            labels={"round_number": "Round", "cumulative_points": "Points", "rider_name": ""},
        )
        fig.update_traces(line=dict(width=2.2), marker=dict(size=5))
        st.plotly_chart(fig, width="stretch")

with right:
    render_section_title("Latest Round")
    latest_ev = events.sort_values(["season", "event_date", "round_number"]).iloc[-1]
    fmt_label = str(latest_ev["format_type"]).replace("_", " ").title()
    st.markdown(
        f'<div class="sx-meta-line"><strong>{latest_ev["event_name"]}</strong> · '
        f'{latest_ev["venue"]} ({latest_ev["city_state"]})<br>'
        f'{fmt_label} · {latest_ev["weather_summary"]}</div>',
        unsafe_allow_html=True,
    )
    ev_mains = sessions[
        (sessions["event_id"] == latest_ev["event_id"])
        & (sessions["is_points_paying"].fillna(False))
        & (sessions["championship_division"] == filters.division)
    ]
    if not ev_mains.empty:
        sid = ev_mains["session_id"].iloc[-1]
        pod = results[results["session_id"] == sid].sort_values("position").head(5)
        fig_pod = px.bar(
            pod,
            x="rider_name",
            y="points_earned",
            color="oem",
            color_discrete_map={o: oem_color(o) for o in pod["oem"].unique()},
            text="position",
            title=f"{ev_mains['session_name'].iloc[-1]} Top 5",
            labels={"rider_name": "", "points_earned": "Points", "oem": ""},
        )
        fig_pod.update_traces(texttemplate="P%{text}", textposition="outside")
        st.plotly_chart(fig_pod, width="stretch")
    else:
        st.caption(f"No {filters.division} points-paying session in {latest_ev['event_name']}.")

    render_section_title("Recent Schedule")
    cal_cols = ["season", "round_number", "event_date", "event_name", "venue", "format_type"]
    st.dataframe(
        events.sort_values(["season", "event_date"], ascending=[False, False]).head(10)[cal_cols],
        width="stretch",
        hide_index=True,
    )
