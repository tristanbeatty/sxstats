"""Data Studio — Inline overrides, manual imports, and read-only DuckDB SQL."""

from __future__ import annotations

import streamlit as st

from sxstats.config import DIVISIONS, SESSION_TYPES, is_cloud_environment
from sxstats.db import run_readonly_sql
from sxstats.ingestion.manual_import import (
    commit_manual_table,
    load_tabular_upload,
    normalize_uploaded_results,
    parse_uploaded_pdf,
)
from sxstats.ingestion.overrides import (
    build_patch_bundle,
    load_alias_entries,
    save_alias_entry,
    upsert_event_metadata,
    upsert_result_patch,
)
from sxstats.ui.components import (
    empty_data_notice,
    render_export_bar,
    render_hero,
    render_section_title,
)
from sxstats.ui.state import bump_cache_bust, get_effective_table

filters = st.session_state["sx_filters"]
cloud_mode = is_cloud_environment()

render_hero(
    "Data Studio",
    "Edit result overrides, map rider aliases, import official PDF or tabular files, and run DuckDB queries.",
    '<span class="sx-badge sx-badge-info">Session Patch Export</span>'
    if cloud_mode
    else '<span class="sx-badge sx-badge-official">Local Persistence</span>',
)

if cloud_mode:
    st.info(
        "Cloud read-only mode is active. Edits apply to this browser session and can be "
        "downloaded as a JSON patch file to commit to GitHub."
    )
    if st.session_state.get("sx_cloud_patches") or st.session_state.get("sx_cloud_event_meta"):
        bundle = build_patch_bundle(
            st.session_state.get("sx_cloud_patches", []),
            st.session_state.get("sx_cloud_event_meta", {}),
        )
        st.download_button(
            "Download Overrides Patch JSON",
            data=bundle.encode("utf-8"),
            file_name="sxstats_cloud_overrides_patch.json",
            mime="application/json",
        )

tab_edit, tab_meta, tab_import, tab_sql = st.tabs([
    "Result Overrides",
    "Metadata & Aliases",
    "Import File",
    "SQL Explorer",
])

with tab_edit:
    events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
    sessions = get_effective_table("sessions", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
    results = get_effective_table("results", seasons=filters.seasons, include_synthetic=filters.include_synthetic)

    if events.empty or sessions.empty or results.empty:
        empty_data_notice()
    else:
        ec1, ec2 = st.columns(2)
        with ec1:
            ev_map = {
                f"{r['event_name']}  ·  R{int(r['round_number']):02d}": r["event_id"]
                for _, r in events.sort_values(["season", "event_date"], ascending=[False, False]).iterrows()
            }
            ev_id = ev_map[st.selectbox("Event", list(ev_map.keys()), key="ed_ev")]
        with ec2:
            ev_sess = sessions[sessions["event_id"] == ev_id].sort_values("session_order")
            s_map = {f"{r['session_name']}  ({r['championship_division']})": r["session_id"] for _, r in ev_sess.iterrows()}
            sid = s_map[st.selectbox("Session", list(s_map.keys()), key="ed_sess")]

        editable_cols = [
            "rider_id", "rider_name", "position", "bike_number", "oem", "team",
            "status", "points_earned", "holeshot", "holeshot_source", "penalty_note",
        ]
        orig = results[results["session_id"] == sid].sort_values("position")[editable_cols].reset_index(drop=True)
        reason = st.text_input("Override note", placeholder="e.g. Confirmed holeshot from broadcast")
        edited = st.data_editor(
            orig,
            disabled=["rider_id", "rider_name"],
            width="stretch",
            hide_index=True,
            key=f"editor_{sid}",
        )
        if st.button("Save Changes", type="primary"):
            changed_count = 0
            patch_cols = ["position", "bike_number", "oem", "team", "status", "points_earned", "holeshot", "holeshot_source", "penalty_note"]
            for i in range(len(orig)):
                updates = {}
                for col in patch_cols:
                    ov, nv = orig.at[i, col], edited.at[i, col]
                    if str(ov) != str(nv):
                        updates[col] = nv.item() if hasattr(nv, "item") else nv
                if updates:
                    rid = str(orig.at[i, "rider_id"])
                    if cloud_mode:
                        st.session_state["sx_cloud_patches"].append(
                            {"session_id": sid, "rider_id": rid, "set": updates, "reason": reason}
                        )
                    else:
                        upsert_result_patch(sid, rid, updates, reason=reason)
                    changed_count += 1
            if changed_count:
                bump_cache_bust()
                st.success(f"Saved {changed_count} override patch(es). Raw Parquet files remain untouched.")
                st.rerun()
            else:
                st.info("No changes detected.")

with tab_meta:
    events = get_effective_table("events", seasons=filters.seasons, include_synthetic=filters.include_synthetic)
    if not events.empty:
        render_section_title("Event Conditions")
        ev_map2 = {f"{r['event_name']}  ·  R{int(r['round_number']):02d}": r["event_id"] for _, r in events.iterrows()}
        m_ev_id = ev_map2[st.selectbox("Event", list(ev_map2.keys()), key="meta_ev")]
        m_row = events[events["event_id"] == m_ev_id].iloc[0]
        mc1, mc2 = st.columns(2)
        with mc1:
            new_roof = st.text_input("Roof Type", value=str(m_row["roof_type"]))
        with mc2:
            new_weather = st.text_input("Weather", value=str(m_row["weather_summary"]))
        new_dirt = st.text_area("Track / Dirt Notes", value=str(m_row["dirt_notes"]))
        if st.button("Save Metadata"):
            upd = {"roof_type": new_roof, "weather_summary": new_weather, "dirt_notes": new_dirt}
            if cloud_mode:
                st.session_state["sx_cloud_event_meta"][m_ev_id] = upd
            else:
                upsert_event_metadata(m_ev_id, upd)
            bump_cache_bust()
            st.success(f"Saved metadata for {m_ev_id}.")

    st.markdown("---")
    render_section_title("Rider Alias Mapping")
    ac1, ac2, ac3 = st.columns(3)
    with ac1:
        raw_alias = st.text_input("Raw name", placeholder="e.g. J. Lawrence")
    with ac2:
        canon_id = st.text_input("Canonical rider_id", placeholder="e.g. jett-lawrence")
    with ac3:
        alias_note = st.text_input("Note", placeholder="Optional")
    if st.button("Save Alias") and raw_alias.strip() and canon_id.strip():
        if cloud_mode:
            st.warning("Alias files persist in local mode only.")
        else:
            save_alias_entry(raw_alias.strip(), canon_id.strip(), note=alias_note.strip())
            bump_cache_bust()
            st.success(f"Mapped '{raw_alias}' to '{canon_id}'.")
    existing_aliases = load_alias_entries()
    if existing_aliases:
        st.dataframe(existing_aliases, width="stretch", hide_index=True)

with tab_import:
    st.caption("Upload an official AMA or LiveTime PDF, or a CSV, Excel (.xlsx), or JSON file.")
    ic1, ic2, ic3 = st.columns(3)
    with ic1:
        imp_season = st.number_input("Season", min_value=2023, max_value=2035, value=2026)
    with ic2:
        imp_round = st.number_input("Round", min_value=1, max_value=20, value=1)
    with ic3:
        imp_div = st.selectbox("Division", DIVISIONS)
    ic4, ic5 = st.columns(2)
    with ic4:
        imp_class = st.selectbox("Class", ["450", "250"])
    with ic5:
        imp_stype = st.selectbox("Session Type", SESSION_TYPES, index=SESSION_TYPES.index("main_event"))

    upload = st.file_uploader("Upload PDF, CSV, XLSX, or JSON", type=["pdf", "csv", "xlsx", "xls", "json"])
    if upload is not None:
        raw_bytes = upload.getvalue()
        try:
            if upload.name.lower().endswith(".pdf"):
                sheet_type, parsed_df = parse_uploaded_pdf(
                    raw_bytes, int(imp_season), "SX", int(imp_round), imp_class, imp_div, imp_stype
                )
                st.write(f"Detected sheet: **`{sheet_type}`** · Rows parsed: **`{len(parsed_df)}`**")
            else:
                raw_df = load_tabular_upload(upload.name, raw_bytes)
                sheet_type = "results"
                parsed_df = normalize_uploaded_results(
                    raw_df, int(imp_season), "SX", int(imp_round), imp_class, imp_div, imp_stype
                )
                st.write(f"Normalized **`{len(parsed_df)}`** rows from `{upload.name}`")
            st.dataframe(parsed_df.head(25), width="stretch", hide_index=True)

            if st.button("Import Rows", disabled=cloud_mode or parsed_df.empty):
                qa_msg = commit_manual_table(sheet_type, parsed_df, upload.name, raw_bytes)
                bump_cache_bust()
                st.success(f"Imported {len(parsed_df)} rows into `{sheet_type}`. QA: {qa_msg}")
            if cloud_mode:
                st.caption("Run locally to persist imported files into the repository.")
        except Exception as exc:
            st.error(f"Unable to import file: {exc}")

with tab_sql:
    st.caption(
        "Read-only DuckDB views: `v_events`, `v_sessions`, `v_riders`, "
        "`v_starting_lineups`, `v_results`, `v_laps`, `v_segments`, `v_lap_chart`, `v_standings`, `v_raw_manifest`."
    )
    starter_queries = {
        "Main Event win leaders": "SELECT rider_name, oem, COUNT(*) AS wins FROM v_results WHERE position = 1 AND points_earned > 0 GROUP BY 1, 2 ORDER BY wins DESC LIMIT 15",
        "Fastest clean laps": "SELECT l.season, r.rider_name, r.oem, MIN(l.lap_time_ms) AS best_ms FROM v_laps l JOIN v_results r USING (session_id, rider_id) WHERE NOT l.is_outlier GROUP BY 1, 2, 3 ORDER BY best_ms ASC LIMIT 20",
        "Holeshots by OEM": "SELECT oem, COUNT(*) AS holeshots FROM v_results WHERE holeshot = TRUE GROUP BY 1 ORDER BY holeshots DESC",
    }
    q_choice = st.selectbox("Template query", list(starter_queries.keys()))
    sql_text = st.text_area("SQL (read-only SELECT / WITH)", value=starter_queries[q_choice], height=130)
    if st.button("Run Query", type="primary"):
        try:
            q_df = run_readonly_sql(sql_text)
            st.dataframe(q_df, width="stretch", hide_index=True)
            render_export_bar(q_df, "sxstats_sql_export")
        except Exception as exc:
            st.error(f"Query error: {exc}")
