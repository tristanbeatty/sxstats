"""Championship clinching/elimination math and hypothetical What-If simulator."""

from __future__ import annotations

import pandas as pd

from sxstats.ingestion.standings_engine import points_for_position


def compute_clinching_status(
    standings_snapshot: pd.DataFrame,
    remaining_rounds: int,
    max_points_per_round: int = 25,
    remaining_multipliers: list[float] | None = None,
) -> pd.DataFrame:
    """Compute max possible points, clinching magic number, and mathematical elimination."""
    if standings_snapshot.empty:
        return pd.DataFrame()

    if remaining_multipliers:
        max_remaining = int(round(sum(max_points_per_round * m for m in remaining_multipliers)))
    else:
        max_remaining = int(remaining_rounds) * int(max_points_per_round)

    df = standings_snapshot.sort_values("rank").copy()
    leader_pts = int(df["cumulative_points"].max())
    second_pts = int(df["cumulative_points"].iloc[1]) if len(df) >= 2 else 0

    df["max_possible_points"] = df["cumulative_points"] + max_remaining
    df["pts_behind_leader"] = leader_pts - df["cumulative_points"]
    df["eliminated"] = df["max_possible_points"] < leader_pts
    # Magic number for leader to clinch outright (no tie)
    magic_num = max(0, (second_pts + max_remaining + 1) - leader_pts) if remaining_rounds > 0 else 0
    df["leader_magic_number"] = magic_num
    df["title_clinched"] = (df["rank"] == 1) & (
        (leader_pts > second_pts + max_remaining) if len(df) >= 2 else True
    )
    df["status_label"] = df.apply(
        lambda r: (
            "CLINCHED"
            if r["title_clinched"]
            else ("ELIMINATED" if r["eliminated"] else ("LEADER" if r["rank"] == 1 else "ALIVE"))
        ),
        axis=1,
    )
    return df.reset_index(drop=True)


def simulate_remaining_rounds(
    standings_snapshot: pd.DataFrame,
    hypothetical_finishes: dict[str, list[int]],
    points_table: list[int],
    multipliers: list[float] | None = None,
) -> pd.DataFrame:
    """Project final standings by adding hypothetical finishes for future rounds."""
    if standings_snapshot.empty:
        return pd.DataFrame()

    df = standings_snapshot.copy()
    added_pts = []
    for _, row in df.iterrows():
        rid = row["rider_id"]
        finishes = hypothetical_finishes.get(rid, [])
        total_add = 0
        for idx, pos in enumerate(finishes):
            mult = multipliers[idx] if (multipliers and idx < len(multipliers)) else 1.0
            total_add += points_for_position(pos, points_table, multiplier=mult, status="FIN")
        added_pts.append(total_add)

    df["projected_added_pts"] = added_pts
    df["projected_total_pts"] = df["cumulative_points"] + df["projected_added_pts"]
    df = df.sort_values(
        ["projected_total_pts", "wins", "podiums", "rider_name"],
        ascending=[False, False, False, True],
    ).reset_index(drop=True)
    df["projected_rank"] = range(1, len(df) + 1)
    df["rank_change"] = df["rank"] - df["projected_rank"]
    leader_proj = int(df["projected_total_pts"].max())
    df["projected_gap"] = df["projected_total_pts"] - leader_proj
    return df
