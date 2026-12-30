"""What-If — Custom Supercross scoring rules, clinching math, and simulator."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import streamlit as st

from sxstats.analytics.championship import compute_clinching_status, simulate_remaining_rounds
from sxstats.config import is_cloud_environment
from sxstats.ingestion.overrides import save_scoring_preset
from sxstats.ingestion.standings_engine import compute_standings
from sxstats.ui.components import (
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_kpi_card,
    render_section_title,
)
from sxstats.ui.state import get_effective_table, get_scoring_presets_dict

filters = st.session_state["sx_filters"]
events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
standings = get_effective_table("standings", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

render_hero(
    "What-If",
    "Test alternate points tables, drop-worst-round rules, clinching scenarios, and remaining-round projections.",
    '<span class="sx-badge sx-badge-neutral">Simulation Sandbox</span>',
)

if events.empty or standings.empty:
    empty_data_notice()
    st.stop()

col1, col2 = st.columns(2)
with col1:
    divs = sorted(standings["championship_division"].unique())
    div_idx = divs.index(filters.division) if filters.division in divs else 0
    chosen_div = st.selectbox("Division", divs, index=div_idx)
with col2:
    seasons_for_div = sorted(standings[standings["championship_division"] == chosen_div]["season"].unique(), reverse=True)
    chosen_season = st.selectbox("Season", seasons_for_div)

div_events = events[events["season"] == chosen_season]
div_sessions = sessions[(sessions["season"] == chosen_season) & (sessions["championship_division"] == chosen_div)]
div_results = results[(results["season"] == chosen_season) & (results["championship_division"] == chosen_div)]
div_stand = standings[(standings["season"] == chosen_season) & (standings["championship_division"] == chosen_div)]

tab_score, tab_clinch, tab_sim = st.tabs(["Custom Scoring", "Clinching Math", "Round Simulator"])

presets = get_scoring_presets_dict()
preset_names = list(presets.keys()) or ["AMA Supercross (2024+)"]

with tab_score:
    chosen_preset = st.selectbox("Points Preset", preset_names)
    p_cfg = presets.get(
        chosen_preset,
        {
            "points": [25, 22, 20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
            "drop_worst_rounds": 0,
            "apply_event_multiplier": True,
        },
    )
    pts_df = pd.DataFrame({
        "Position": list(range(1, len(p_cfg["points"]) + 1)),
        "Points": list(p_cfg["points"]),
    })
    c_edit, c_opts = st.columns([1.1, 1.0])
    with c_edit:
        edited_pts = st.data_editor(pts_df, num_rows="dynamic", width="stretch", hide_index=True)
    with c_opts:
        drop_worst = st.number_input("Drop worst round(s)", min_value=0, max_value=5, value=int(p_cfg.get("drop_worst_rounds", 0)))
        use_mult = st.checkbox("Apply round multipliers", value=bool(p_cfg.get("apply_event_multiplier", True)))
        if not is_cloud_environment():
            save_name = st.text_input("Save preset as", placeholder="e.g. Top-12 Bonus")
            if st.button("Save Preset") and save_name.strip():
                save_scoring_preset(
                    save_name.strip(),
                    [int(x) for x in edited_pts["Points"].fillna(0).tolist()],
                    description="Custom Supercross scoring preset",
                    drop_worst_rounds=int(drop_worst),
                    apply_event_multiplier=use_mult,
                )
                st.success(f"Saved preset '{save_name.strip()}'.")

    custom_table = [int(x) for x in edited_pts["Points"].fillna(0).tolist()]
    recalc = compute_standings(
        div_events,
        div_sessions,
        div_results,
        custom_points_table=custom_table,
        drop_worst_rounds=int(drop_worst),
        apply_event_multiplier=use_mult,
        prefer_official_points=False,
    )
    if recalc.empty:
        st.info("Could not recompute standings with the active filters.")
    else:
        latest_r = int(recalc["round_number"].max())
        snap_new = recalc[recalc["round_number"] == latest_r].sort_values("rank")
        off_r = int(div_stand["round_number"].max())
        off_snap = div_stand[div_stand["round_number"] == off_r][["rider_id", "rank", "cumulative_points"]].rename(
            columns={"rank": "official_rank", "cumulative_points": "official_pts"}
        )
        cmp_df = snap_new.merge(off_snap, on="rider_id", how="left")
        cmp_df["rank_delta"] = cmp_df["official_rank"] - cmp_df["rank"]
        render_section_title(f"Recalculated {chosen_season} {chosen_div} Standings")
        st.dataframe(
            cmp_df[["rank", "official_rank", "rank_delta", "rider_name", "oem", "cumulative_points", "official_pts", "gap_to_leader", "wins", "podiums"]],
            width="stretch",
            hide_index=True,
        )
        top8 = snap_new.head(8)["rider_id"].tolist()
        fig_wi = px.line(
            recalc[recalc["rider_id"].isin(top8)].sort_values("round_number"),
            x="round_number", y="cumulative_points", color="rider_name", markers=True,
            title=f"{chosen_preset} (Drop {drop_worst})",
            labels={"round_number": "Round", "cumulative_points": "Points", "rider_name": ""},
        )
        fig_wi.update_traces(line=dict(width=2.0), marker=dict(size=4.5))
        st.plotly_chart(fig_wi, width="stretch")
        render_export_bar(cmp_df, f"whatif_{chosen_season}_{chosen_div}", fig=fig_wi)

with tab_clinch:
    latest_rnd = int(div_stand["round_number"].max())
    snap_now = div_stand[div_stand["round_number"] == latest_rnd].sort_values("rank")
    cl_c1, cl_c2 = st.columns(2)
    with cl_c1:
        rem_rounds = st.slider("Remaining rounds", min_value=0, max_value=12, value=3)
    with cl_c2:
        max_pts = st.number_input("Points per win", min_value=10, max_value=100, value=25)
    cl_df = compute_clinching_status(snap_now, remaining_rounds=rem_rounds, max_points_per_round=int(max_pts))
    k1, k2, k3 = st.columns(3)
    with k1:
        render_kpi_card("Magic Number", str(int(cl_df["leader_magic_number"].iloc[0])), "To clinch outright")
    with k2:
        render_kpi_card("Contenders Alive", str(int((~cl_df["eliminated"]).sum())), f"Of {len(cl_df)} riders")
    with k3:
        render_kpi_card("Eliminated", str(int(cl_df["eliminated"].sum())), f"Max remaining: {rem_rounds * int(max_pts)} pts")
    st.dataframe(
        cl_df[["rank", "rider_name", "oem", "cumulative_points", "pts_behind_leader", "max_possible_points", "status_label"]],
        width="stretch",
        hide_index=True,
    )

with tab_sim:
    latest_rnd = int(div_stand["round_number"].max())
    snap_base = div_stand[div_stand["round_number"] == latest_rnd].sort_values("rank").head(10).copy()
    sim_rounds = st.slider("Rounds to project", min_value=1, max_value=5, value=3, key="sim_r")
    init_cols = {"rider_id": snap_base["rider_id"], "rider_name": snap_base["rider_name"], "current_pts": snap_base["cumulative_points"]}
    for r_i in range(1, sim_rounds + 1):
        init_cols[f"R+{r_i} Pos"] = list(range(1, len(snap_base) + 1))
    sim_input = pd.DataFrame(init_cols)
    edited_sim = st.data_editor(
        sim_input,
        disabled=["rider_id", "rider_name", "current_pts"],
        width="stretch",
        hide_index=True,
    )
    hyp_map = {
        row["rider_id"]: [int(row[f"R+{r_i} Pos"]) for r_i in range(1, sim_rounds + 1)]
        for _, row in edited_sim.iterrows()
    }
    sim_pts_table = [25, 22, 20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
    proj = simulate_remaining_rounds(snap_base, hyp_map, sim_pts_table)
    st.dataframe(
        proj[["projected_rank", "rank", "rank_change", "rider_name", "cumulative_points", "projected_added_pts", "projected_total_pts", "projected_gap"]],
        width="stretch",
        hide_index=True,
    )
