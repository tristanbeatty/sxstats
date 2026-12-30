"""OEM (manufacturer) and team championship, reliability, and segment dominance metrics."""

from __future__ import annotations

import pandas as pd


def compute_oem_summary(results_df: pd.DataFrame, sessions_df: pd.DataFrame) -> pd.DataFrame:
    """Aggregate manufacturer wins, podiums, points, avg finish, holeshots, and DNF rate."""
    if results_df.empty or sessions_df.empty:
        return pd.DataFrame()
    pay_ids = set(sessions_df[sessions_df["is_points_paying"].fillna(False)]["session_id"])
    df = results_df[results_df["session_id"].isin(pay_ids)].copy()
    if df.empty:
        return pd.DataFrame()

    df["is_win"] = df["position"] == 1
    df["is_podium"] = df["position"].isin([1, 2, 3])
    df["is_top5"] = df["position"].between(1, 5)
    df["is_dnf"] = df["status"].isin(["DNF", "DQ"])
    df["is_holeshot"] = df["holeshot"].fillna(False)

    oem_df = df.groupby("oem", as_index=False).agg(
        entries=("rider_id", "count"),
        unique_riders=("rider_id", "nunique"),
        wins=("is_win", "sum"),
        podiums=("is_podium", "sum"),
        top5s=("is_top5", "sum"),
        holeshots=("is_holeshot", "sum"),
        dnfs=("is_dnf", "sum"),
        total_points=("points_earned", "sum"),
        avg_finish=("position", "mean"),
    )
    oem_df["avg_finish"] = oem_df["avg_finish"].round(2)
    oem_df["dnf_rate_pct"] = ((oem_df["dnfs"] / oem_df["entries"]) * 100.0).round(1)
    oem_df["podium_share_pct"] = (
        (oem_df["podiums"] / max(1, int(oem_df["podiums"].sum()))) * 100.0
    ).round(1)
    return oem_df.sort_values(["total_points", "wins"], ascending=[False, False]).reset_index(drop=True)


def compute_team_summary(results_df: pd.DataFrame, sessions_df: pd.DataFrame) -> pd.DataFrame:
    """Aggregate team-level points, wins, podiums, avg finish, and reliability."""
    if results_df.empty or sessions_df.empty:
        return pd.DataFrame()
    pay_ids = set(sessions_df[sessions_df["is_points_paying"].fillna(False)]["session_id"])
    df = results_df[results_df["session_id"].isin(pay_ids)].copy()
    if df.empty:
        return pd.DataFrame()
    df["team"] = df["team"].fillna("Privateer / Unlisted").replace("", "Privateer / Unlisted")
    df["is_win"] = df["position"] == 1
    df["is_podium"] = df["position"].isin([1, 2, 3])
    df["is_dnf"] = df["status"].isin(["DNF", "DQ"])

    team_df = df.groupby(["team", "oem"], as_index=False).agg(
        entries=("rider_id", "count"),
        riders=("rider_id", "nunique"),
        wins=("is_win", "sum"),
        podiums=("is_podium", "sum"),
        dnfs=("is_dnf", "sum"),
        total_points=("points_earned", "sum"),
        avg_finish=("position", "mean"),
    )
    team_df["avg_finish"] = team_df["avg_finish"].round(2)
    team_df["dnf_rate_pct"] = ((team_df["dnfs"] / team_df["entries"]) * 100.0).round(1)
    return team_df.sort_values(["total_points", "wins"], ascending=[False, False]).reset_index(drop=True)


def compute_oem_segment_dominance(
    segments_df: pd.DataFrame,
    results_df: pd.DataFrame,
    laps_df: pd.DataFrame,
    clean_only: bool = True,
) -> pd.DataFrame:
    """Compute average segment time and gap-to-fastest OEM per track segment."""
    if segments_df.empty or results_df.empty:
        return pd.DataFrame()
    seg = segments_df.copy()
    if clean_only and not laps_df.empty and "is_outlier" in laps_df.columns:
        valid_keys = laps_df[~laps_df["is_outlier"].fillna(False)][["session_id", "rider_id", "lap_number"]]
        seg = seg.merge(valid_keys, on=["session_id", "rider_id", "lap_number"], how="inner")

    merged = seg.merge(
        results_df[["session_id", "rider_id", "oem"]].drop_duplicates(),
        on=["session_id", "rider_id"],
        how="inner",
    )
    if merged.empty:
        return pd.DataFrame()
    agg = merged.groupby(["segment_index", "segment_label", "oem"], as_index=False).agg(
        avg_seg_ms=("segment_time_ms", "mean"),
        best_seg_ms=("segment_time_ms", "min"),
        samples=("segment_time_ms", "count"),
    )
    fastest = agg.groupby("segment_index")["avg_seg_ms"].transform("min")
    agg["gap_to_fastest_ms"] = (agg["avg_seg_ms"] - fastest).round(1)
    agg["avg_seg_ms"] = agg["avg_seg_ms"].round(1)
    return agg.sort_values(["segment_index", "avg_seg_ms"]).reset_index(drop=True)
