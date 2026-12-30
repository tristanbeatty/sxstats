"""Race-flow analytics: laps led, overtakes/passes, start-vs-finish, track breakdown."""

from __future__ import annotations

import pandas as pd


def compute_lap_flow_metrics(lap_chart_df: pd.DataFrame) -> pd.DataFrame:
    """Summarize laps led, lap-1 position, finish position, net gain, and passes made."""
    if lap_chart_df.empty:
        return pd.DataFrame()

    rows = []
    for (sid, rid), grp in lap_chart_df.sort_values("lap_number").groupby(["session_id", "rider_id"]):
        pos_series = grp["position"].astype(int)
        delta_series = grp["pos_change_from_prev"].fillna(0).astype(int)
        lap1_pos = int(pos_series.iloc[0])
        end_pos = int(pos_series.iloc[-1])
        rows.append(
            {
                "session_id": sid,
                "rider_id": rid,
                "lap_1_pos": lap1_pos,
                "final_chart_pos": end_pos,
                "net_positions_gained": lap1_pos - end_pos,
                "laps_led": int((pos_series == 1).sum()),
                "laps_in_top3": int((pos_series <= 3).sum()),
                "positions_gained_total": int(delta_series[delta_series > 0].sum()),
                "positions_lost_total": int(abs(delta_series[delta_series < 0].sum())),
                "peak_pos": int(pos_series.min()),
                "lowest_pos": int(pos_series.max()),
            }
        )
    return pd.DataFrame(rows).sort_values(["session_id", "final_chart_pos"]).reset_index(drop=True)


def compute_field_breakdown(laps_df: pd.DataFrame, clean_only: bool = True) -> pd.DataFrame:
    """Track deterioration curve: field median & p25/p75 lap times by lap number."""
    if laps_df.empty:
        return pd.DataFrame()
    df = laps_df[laps_df["lap_time_ms"].notna() & (laps_df["lap_time_ms"] > 0)].copy()
    if clean_only and "is_outlier" in df.columns:
        df = df[~df["is_outlier"].fillna(False)]
    if df.empty:
        return pd.DataFrame()
    agg = df.groupby("lap_number", as_index=False)["lap_time_ms"].agg(
        median_ms="median",
        mean_ms="mean",
        fastest_ms="min",
        p25_ms=lambda s: float(s.quantile(0.25)),
        p75_ms=lambda s: float(s.quantile(0.75)),
        riders="count",
    )
    return agg.sort_values("lap_number").reset_index(drop=True)


def compute_holeshot_conversion(results_df: pd.DataFrame, sessions_df: pd.DataFrame) -> dict[str, object]:
    """Compute win, podium, and top-5 rates when a rider records a holeshot."""
    if results_df.empty or sessions_df.empty:
        return {"holeshot_races": 0, "win_rate_pct": 0.0, "podium_rate_pct": 0.0, "top5_rate_pct": 0.0}
    pay_ids = set(sessions_df[sessions_df["is_points_paying"].fillna(False)]["session_id"])
    hs = results_df[results_df["session_id"].isin(pay_ids) & results_df["holeshot"].fillna(False)]
    if hs.empty:
        return {"holeshot_races": 0, "win_rate_pct": 0.0, "podium_rate_pct": 0.0, "top5_rate_pct": 0.0}
    n = len(hs)
    return {
        "holeshot_races": int(n),
        "wins": int((hs["position"] == 1).sum()),
        "podiums": int(hs["position"].isin([1, 2, 3]).sum()),
        "top5s": int(hs["position"].between(1, 5).sum()),
        "win_rate_pct": round((hs["position"] == 1).mean() * 100.0, 1),
        "podium_rate_pct": round(hs["position"].isin([1, 2, 3]).mean() * 100.0, 1),
        "top5_rate_pct": round(hs["position"].between(1, 5).mean() * 100.0, 1),
    }


def compute_start_vs_finish_matrix(lap_chart_df: pd.DataFrame) -> pd.DataFrame:
    """Return rider-session pairs of (lap_1_pos, final_chart_pos) for scatter/heatmap plots."""
    flow = compute_lap_flow_metrics(lap_chart_df)
    if flow.empty:
        return pd.DataFrame()
    return flow[["session_id", "rider_id", "lap_1_pos", "final_chart_pos", "net_positions_gained"]]
