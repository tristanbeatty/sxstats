"""Championship & multi-race scoring engine for SX, Triple Crown, MX, and SMX."""

from __future__ import annotations

import pandas as pd

from sxstats.config import default_points_table


def points_for_position(
    position: int | None,
    points_table: list[int],
    multiplier: float = 1.0,
    status: str = "FIN",
) -> int:
    """Look up points awarded for a finishing position using an arbitrary points scale."""
    if position is None or position <= 0:
        return 0
    if str(status).upper() in {"DQ", "DSQ", "DNS"}:
        return 0
    idx = int(position) - 1
    if idx < 0 or idx >= len(points_table):
        return 0
    return int(round(points_table[idx] * float(multiplier)))


def score_olympic_combined(
    race_results: pd.DataFrame,
    tie_breaker_session_type: str,
    max_penalty_pos: int = 23,
) -> pd.DataFrame:
    """Combine Triple Crown (3 races) or MX/SMX (2 motos) via Olympic low-score sum.

    Ties break in favor of the better finish in `tie_breaker_session_type`
    (Race 3 for Triple Crown, Moto 2 for Pro Motocross / SMX Playoffs).
    """
    if race_results.empty:
        return pd.DataFrame()

    df = race_results.copy()
    df["olympic_score"] = df["position"].fillna(max_penalty_pos).astype(int)
    agg = df.groupby(["event_id", "rider_id"], as_index=False).agg(
        rider_name=("rider_name", "first"),
        bike_number=("bike_number", "first"),
        oem=("oem", "first"),
        team=("team", "first"),
        championship_division=("championship_division", "first"),
        olympic_sum=("olympic_score", "sum"),
        races_started=("session_type", "nunique"),
    )

    tb = (
        df[df["session_type"] == tie_breaker_session_type][["event_id", "rider_id", "position"]]
        .rename(columns={"position": "tie_break_pos"})
        .drop_duplicates(["event_id", "rider_id"])
    )
    merged = agg.merge(tb, on=["event_id", "rider_id"], how="left")
    merged["tie_break_pos"] = merged["tie_break_pos"].fillna(max_penalty_pos).astype(int)
    merged = merged.sort_values(
        ["event_id", "olympic_sum", "tie_break_pos", "rider_id"],
        ascending=[True, True, True, True],
    )
    merged["overall_position"] = merged.groupby("event_id").cumcount() + 1
    return merged.reset_index(drop=True)


def compute_standings(
    events_df: pd.DataFrame,
    sessions_df: pd.DataFrame,
    results_df: pd.DataFrame,
    custom_points_table: list[int] | None = None,
    drop_worst_rounds: int = 0,
    apply_event_multiplier: bool = True,
    prefer_official_points: bool = True,
) -> pd.DataFrame:
    """Compute per-round cumulative standings across every championship division.

    Uses official `points_earned` from results when `prefer_official_points=True` and
    no custom scoring table is supplied; otherwise recomputes from the given table.
    """
    if events_df.empty or sessions_df.empty or results_df.empty:
        return pd.DataFrame()

    # Keep only points-paying sessions
    pts_sessions = sessions_df[sessions_df["is_points_paying"].fillna(False)].copy()
    if pts_sessions.empty:
        return pd.DataFrame()

    ev_cols = ["event_id", "round_number", "event_date", "points_multiplier", "format_type", "is_synthetic"]
    ev_cols = [c for c in ev_cols if c in events_df.columns]
    merged = results_df.merge(
        pts_sessions[["session_id", "session_type", "is_points_paying"]],
        on="session_id",
        how="inner",
    ).merge(events_df[ev_cols], on="event_id", how="left", suffixes=("", "_ev"))

    if "is_synthetic_ev" in merged.columns:
        merged["is_synthetic"] = merged["is_synthetic"].fillna(merged["is_synthetic_ev"])
        merged = merged.drop(columns=["is_synthetic_ev"])

    merged["points_multiplier"] = merged["points_multiplier"].fillna(1.0).astype(float)

    # Compute points per row
    if custom_points_table is not None:
        mult = merged["points_multiplier"] if apply_event_multiplier else 1.0
        merged["calc_points"] = [
            points_for_position(
                pos,
                custom_points_table,
                multiplier=mult if isinstance(mult, float) else mult.iloc[i],
                status=st,
            )
            for i, (pos, st) in enumerate(zip(merged["position"], merged["status"], strict=True))
        ]
    else:
        computed = []
        for pos, series, season, mult, official_pts, st in zip(
            merged["position"],
            merged["series"],
            merged["season"],
            merged["points_multiplier"],
            merged["points_earned"],
            merged["status"],
            strict=True,
        ):
            if prefer_official_points and pd.notna(official_pts):
                computed.append(int(official_pts))
            else:
                table = default_points_table(str(series), int(season))
                eff_mult = mult if apply_event_multiplier else 1.0
                computed.append(points_for_position(pos, table, eff_mult, st))
        merged["calc_points"] = computed

    # Aggregate to rider x event x division (handles 2-moto MX/SMX sums naturally)
    merged["is_win"] = (merged["position"] == 1) & (merged["session_type"].isin(["main_event", "tc_overall", "mx_overall", "smx_overall"]))
    merged["is_podium"] = (merged["position"].isin([1, 2, 3])) & (merged["session_type"].isin(["main_event", "tc_overall", "mx_overall", "smx_overall"]))
    merged["is_top5"] = (merged["position"].between(1, 5)) & (merged["session_type"].isin(["main_event", "tc_overall", "mx_overall", "smx_overall"]))
    merged["is_top10"] = (merged["position"].between(1, 10)) & (merged["session_type"].isin(["main_event", "tc_overall", "mx_overall", "smx_overall"]))
    merged["is_dnf"] = merged["status"].isin(["DNF", "DQ"])

    round_agg = merged.groupby(
        ["season", "series", "championship_division", "event_id", "round_number", "rider_id"],
        as_index=False,
    ).agg(
        rider_name=("rider_name", "first"),
        oem=("oem", "first"),
        team=("team", "first"),
        round_points=("calc_points", "sum"),
        wins=("is_win", "sum"),
        podiums=("is_podium", "sum"),
        top5s=("is_top5", "sum"),
        top10s=("is_top10", "sum"),
        dnfs=("is_dnf", "sum"),
        is_synthetic=("is_synthetic", "max"),
    )

    # Order chronologically within each championship division & build cumulative snapshots
    out_frames: list[pd.DataFrame] = []
    for (season, series, div), grp in round_agg.groupby(
        ["season", "series", "championship_division"], sort=True
    ):
        rounds = sorted(grp["round_number"].unique())
        riders = grp[["rider_id", "rider_name", "oem", "team"]].drop_duplicates("rider_id")
        ev_map = grp[["round_number", "event_id"]].drop_duplicates("round_number").set_index("round_number")["event_id"].to_dict()
        synth_flag = bool(grp["is_synthetic"].any())

        # Maintain running history per rider to support drop_worst_rounds accurately
        pts_history: dict[str, list[int]] = {r: [] for r in riders["rider_id"]}
        stat_totals: dict[str, dict[str, int]] = {
            r: {"wins": 0, "podiums": 0, "top5s": 0, "top10s": 0, "dnfs": 0}
            for r in riders["rider_id"]
        }
        # Keep latest known OEM/team per rider
        rider_meta = riders.set_index("rider_id").to_dict("index")

        for rnd in rounds:
            rnd_rows = grp[grp["round_number"] == rnd].set_index("rider_id")
            snap_rows = []
            for rid in rider_meta:
                if rid in rnd_rows.index:
                    row = rnd_rows.loc[rid]
                    rpts = int(row["round_points"])
                    rider_meta[rid]["rider_name"] = row["rider_name"]
                    rider_meta[rid]["oem"] = row["oem"]
                    rider_meta[rid]["team"] = row["team"]
                    for k in ("wins", "podiums", "top5s", "top10s", "dnfs"):
                        stat_totals[rid][k] += int(row[k])
                else:
                    rpts = 0
                pts_history[rid].append(rpts)

                hist = pts_history[rid]
                if drop_worst_rounds > 0 and len(hist) > drop_worst_rounds:
                    cum_pts = sum(sorted(hist)[drop_worst_rounds:])
                else:
                    cum_pts = sum(hist)

                snap_rows.append(
                    {
                        "event_id": ev_map[rnd],
                        "season": int(season),
                        "series": str(series),
                        "round_number": int(rnd),
                        "championship_division": str(div),
                        "rider_id": rid,
                        "rider_name": rider_meta[rid]["rider_name"],
                        "oem": rider_meta[rid]["oem"],
                        "team": rider_meta[rid]["team"],
                        "round_points": rpts,
                        "cumulative_points": int(cum_pts),
                        "wins": stat_totals[rid]["wins"],
                        "podiums": stat_totals[rid]["podiums"],
                        "top5s": stat_totals[rid]["top5s"],
                        "top10s": stat_totals[rid]["top10s"],
                        "dnfs": stat_totals[rid]["dnfs"],
                        "is_synthetic": synth_flag,
                    }
                )
            snap_df = pd.DataFrame(snap_rows).sort_values(
                ["cumulative_points", "wins", "podiums", "rider_name"],
                ascending=[False, False, False, True],
            )
            snap_df["rank"] = range(1, len(snap_df) + 1)
            leader_pts = int(snap_df["cumulative_points"].max()) if not snap_df.empty else 0
            snap_df["gap_to_leader"] = snap_df["cumulative_points"] - leader_pts
            out_frames.append(snap_df)

    if not out_frames:
        return pd.DataFrame()
    return pd.concat(out_frames, ignore_index=True)
