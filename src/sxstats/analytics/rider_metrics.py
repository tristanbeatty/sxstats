"""Rider telemetry, consistency, degradation slope, theoretical ideal lap, and H2H metrics."""

from __future__ import annotations

import numpy as np
import pandas as pd


def filter_clean_laps(laps_df: pd.DataFrame, clean_only: bool = True) -> pd.DataFrame:
    """Optionally exclude start laps and crash/red-flag outlier laps."""
    if laps_df.empty:
        return laps_df
    valid = laps_df[laps_df["lap_time_ms"].notna() & (laps_df["lap_time_ms"] > 0)].copy()
    if clean_only and "is_outlier" in valid.columns:
        valid = valid[~valid["is_outlier"].fillna(False)]
    return valid


def compute_lap_consistency(laps_df: pd.DataFrame, clean_only: bool = True) -> pd.DataFrame:
    """Compute pace, IQR, std dev, CV%, and linear lap degradation slope (ms/lap) per rider."""
    clean = filter_clean_laps(laps_df, clean_only=clean_only)
    if clean.empty:
        return pd.DataFrame()

    rows = []
    for (sid, rid), grp in clean.groupby(["session_id", "rider_id"]):
        vals = grp["lap_time_ms"].astype(float).to_numpy()
        laps_x = grp["lap_number"].astype(float).to_numpy()
        q25, q75 = np.percentile(vals, [25, 75])
        mean_ms = float(np.mean(vals))
        std_ms = float(np.std(vals, ddof=1)) if len(vals) >= 2 else 0.0
        slope = float(np.polyfit(laps_x, vals, 1)[0]) if len(vals) >= 3 and np.ptp(laps_x) > 0 else 0.0
        rows.append(
            {
                "session_id": sid,
                "rider_id": rid,
                "valid_laps": int(len(vals)),
                "best_lap_ms": int(round(np.min(vals))),
                "median_lap_ms": int(round(np.median(vals))),
                "mean_lap_ms": int(round(mean_ms)),
                "worst_lap_ms": int(round(np.max(vals))),
                "iqr_ms": int(round(q75 - q25)),
                "std_ms": int(round(std_ms)),
                "cv_pct": round((std_ms / mean_ms) * 100.0, 2) if mean_ms > 0 else 0.0,
                "degradation_ms_per_lap": round(slope, 1),
            }
        )
    return pd.DataFrame(rows).sort_values(["session_id", "median_lap_ms"]).reset_index(drop=True)


def compute_theoretical_ideal_laps(
    laps_df: pd.DataFrame,
    segments_df: pd.DataFrame,
    clean_only: bool = True,
) -> pd.DataFrame:
    """Compute each rider's ideal (theoretical best) lap by summing best valid segments."""
    if segments_df.empty or laps_df.empty:
        return pd.DataFrame()

    clean_laps = filter_clean_laps(laps_df, clean_only=clean_only)[["session_id", "rider_id", "lap_number", "lap_time_ms"]]
    if clean_laps.empty:
        return pd.DataFrame()

    seg_clean = segments_df.merge(
        clean_laps[["session_id", "rider_id", "lap_number"]],
        on=["session_id", "rider_id", "lap_number"],
        how="inner",
    )
    if seg_clean.empty:
        return pd.DataFrame()

    best_segs = (
        seg_clean.dropna(subset=["segment_time_ms"])
        .groupby(["session_id", "rider_id", "segment_index", "segment_label"], as_index=False)["segment_time_ms"]
        .min()
    )
    ideal = (
        best_segs.groupby(["session_id", "rider_id"], as_index=False)
        .agg(
            ideal_lap_ms=("segment_time_ms", "sum"),
            segments_covered=("segment_index", "nunique"),
        )
    )
    actual_best = (
        clean_laps.groupby(["session_id", "rider_id"], as_index=False)["lap_time_ms"]
        .min()
        .rename(columns={"lap_time_ms": "actual_best_ms"})
    )
    merged = ideal.merge(actual_best, on=["session_id", "rider_id"], how="inner")
    merged["potential_gain_ms"] = (merged["actual_best_ms"] - merged["ideal_lap_ms"]).clip(lower=0)
    return merged.sort_values(["session_id", "ideal_lap_ms"]).reset_index(drop=True)


def compute_qualifying_to_main_delta(
    sessions_df: pd.DataFrame,
    results_df: pd.DataFrame,
) -> pd.DataFrame:
    """Compare each rider's combined qualifying position against Main Event finish."""
    if sessions_df.empty or results_df.empty:
        return pd.DataFrame()
    qual_ids = set(sessions_df[sessions_df["session_type"] == "combined_qualifying"]["session_id"])
    main_ids = set(sessions_df[sessions_df["session_type"].isin(["main_event", "tc_overall", "mx_overall", "smx_overall"])]["session_id"])
    q = results_df[results_df["session_id"].isin(qual_ids)][["event_id", "championship_division", "rider_id", "rider_name", "position", "best_lap_ms"]].rename(
        columns={"position": "qual_pos", "best_lap_ms": "qual_best_ms"}
    )
    m = results_df[results_df["session_id"].isin(main_ids)][["event_id", "championship_division", "rider_id", "oem", "team", "position", "best_lap_ms", "status"]].rename(
        columns={"position": "main_pos", "best_lap_ms": "main_best_ms"}
    )
    if q.empty or m.empty:
        return pd.DataFrame()
    merged = m.merge(q, on=["event_id", "championship_division", "rider_id"], how="inner")
    merged["pos_delta"] = merged["qual_pos"] - merged["main_pos"]  # positive = gained positions
    merged["pace_delta_ms"] = merged["main_best_ms"] - merged["qual_best_ms"]
    return merged.reset_index(drop=True)


def compute_head_to_head(
    results_df: pd.DataFrame,
    sessions_df: pd.DataFrame,
    rider_a: str,
    rider_b: str,
    points_paying_only: bool = True,
) -> dict[str, object]:
    """Compare two riders across all shared sessions."""
    df = results_df.copy()
    if points_paying_only and not sessions_df.empty:
        pay_ids = set(sessions_df[sessions_df["is_points_paying"].fillna(False)]["session_id"])
        df = df[df["session_id"].isin(pay_ids)]

    ra = df[df["rider_id"] == rider_a][["session_id", "event_id", "season", "series", "position", "best_lap_ms", "points_earned", "status"]]
    rb = df[df["rider_id"] == rider_b][["session_id", "event_id", "season", "series", "position", "best_lap_ms", "points_earned", "status"]]
    shared = ra.merge(rb, on=["session_id", "event_id", "season", "series"], suffixes=("_a", "_b"))
    if shared.empty:
        return {"shared_races": 0, "a_wins": 0, "b_wins": 0, "ties": 0, "df": pd.DataFrame()}

    a_wins = int((shared["position_a"] < shared["position_b"]).sum())
    b_wins = int((shared["position_b"] < shared["position_a"]).sum())
    ties = int((shared["position_a"] == shared["position_b"]).sum())
    shared["best_lap_diff_ms"] = shared["best_lap_ms_a"] - shared["best_lap_ms_b"]
    return {
        "shared_races": int(len(shared)),
        "a_wins": a_wins,
        "b_wins": b_wins,
        "ties": ties,
        "avg_finish_a": round(float(shared["position_a"].mean()), 2),
        "avg_finish_b": round(float(shared["position_b"].mean()), 2),
        "df": shared.sort_values(["season", "event_id"]),
    }


def compute_rider_career_summary(
    results_df: pd.DataFrame,
    sessions_df: pd.DataFrame,
) -> pd.DataFrame:
    """Summarize each rider's starts, wins, podiums, avg finish, holeshots, and DNFs."""
    if results_df.empty or sessions_df.empty:
        return pd.DataFrame()
    pay_ids = set(sessions_df[sessions_df["is_points_paying"].fillna(False)]["session_id"])
    df = results_df[results_df["session_id"].isin(pay_ids)].copy()
    if df.empty:
        return pd.DataFrame()
    df["is_win"] = df["position"] == 1
    df["is_podium"] = df["position"].isin([1, 2, 3])
    df["is_top5"] = df["position"].between(1, 5)
    df["is_top10"] = df["position"].between(1, 10)
    df["is_dnf"] = df["status"].isin(["DNF", "DQ"])
    df["is_holeshot"] = df["holeshot"].fillna(False)

    summary = df.groupby("rider_id", as_index=False).agg(
        rider_name=("rider_name", "first"),
        oem=("oem", "last"),
        team=("team", "last"),
        starts=("session_id", "nunique"),
        wins=("is_win", "sum"),
        podiums=("is_podium", "sum"),
        top5s=("is_top5", "sum"),
        top10s=("is_top10", "sum"),
        dnfs=("is_dnf", "sum"),
        holeshots=("is_holeshot", "sum"),
        avg_finish=("position", "mean"),
        total_points=("points_earned", "sum"),
    )
    summary["avg_finish"] = summary["avg_finish"].round(2)
    summary["win_rate_pct"] = ((summary["wins"] / summary["starts"]) * 100.0).round(1)
    summary["podium_rate_pct"] = ((summary["podiums"] / summary["starts"]) * 100.0).round(1)
    summary["dnf_rate_pct"] = ((summary["dnfs"] / summary["starts"]) * 100.0).round(1)
    return summary.sort_values(["wins", "podiums", "total_points"], ascending=[False, False, False]).reset_index(drop=True)
