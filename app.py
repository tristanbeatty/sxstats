"""sxstats — AMA Supercross telemetry and analytics application."""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

SRC_DIR = Path(__file__).resolve().parent / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from sxstats.config import ensure_data_dirs  # noqa: E402
from sxstats.db import available_seasons  # noqa: E402
from sxstats.ingestion.sample_seed import generate_seed_dataset  # noqa: E402
from sxstats.ui.state import render_sidebar_filters  # noqa: E402
from sxstats.ui.theme import apply_theme  # noqa: E402

st.set_page_config(
    page_title="sxstats — AMA Supercross Telemetry",
    page_icon=":material/timer:",
    layout="wide",
    initial_sidebar_state="expanded",
)

ensure_data_dirs()
apply_theme()

if not available_seasons():
    with st.spinner("Preparing Supercross seed dataset (2023–2026)..."):
        generate_seed_dataset(seasons=[2023, 2024, 2025, 2026])

filters = render_sidebar_filters()
st.session_state["sx_filters"] = filters

pages = {
    "Championship": [
        st.Page("src/sxstats/ui/pages/01_overview.py", title="Overview", icon=":material/space_dashboard:", default=True),
        st.Page("src/sxstats/ui/pages/02_standings.py", title="Standings", icon=":material/leaderboard:"),
        st.Page("src/sxstats/ui/pages/03_race_center.py", title="Race Center", icon=":material/flag:"),
    ],
    "Telemetry": [
        st.Page("src/sxstats/ui/pages/04_telemetry_laps.py", title="Lap Telemetry", icon=":material/timer:"),
        st.Page("src/sxstats/ui/pages/05_lap_chart.py", title="Lap Chart", icon=":material/show_chart:"),
    ],
    "Analysis": [
        st.Page("src/sxstats/ui/pages/06_rider_lab.py", title="Riders", icon=":material/person:"),
        st.Page("src/sxstats/ui/pages/07_teams_oems.py", title="Teams & OEMs", icon=":material/build:"),
        st.Page("src/sxstats/ui/pages/08_what_if.py", title="What-If", icon=":material/calculate:"),
    ],
    "Data": [
        st.Page("src/sxstats/ui/pages/09_data_studio.py", title="Data Studio", icon=":material/edit_note:"),
        st.Page("src/sxstats/ui/pages/10_data_health.py", title="Data Health", icon=":material/verified_user:"),
    ],
}

nav = st.navigation(pages)
nav.run()
