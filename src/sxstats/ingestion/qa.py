"""Automated data quality checks and outlier tagging for parsed timing data."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from sxstats.config import DEFAULT_OUTLIER_FACTOR, SEGMENT_SUM_TOLERANCE_MS


@dataclass
class QAReport:
    """Structured QA summary attached to raw_manifest and shown in Data Health."""

    status: str = "ok"  # ok | warning | error
    issues: list[str] = field(default_factory=list)
    metrics: dict[str, int | float] = field(default_factory=dict)

    def add_warning(self, message: str) -> None:
        self.issues.append(f"WARN: {message}")
        if self.status == "ok":
            self.status = "warning"

    def add_error(self, message: str) -> None:
        self.issues.append(f"ERROR: {message}")
        self.status = "error"

    def summary(self) -> str:
        return "; ".join(self.issues) if self.issues else "All QA checks passed"


def tag_lap_flags(laps_df: pd.DataFrame, outlier_factor: float = DEFAULT_OUTLIER_FACTOR) -> pd.DataFrame:
    """Tag start laps, configurable crash/red-flag outliers, and session lap ranks."""
    if laps_df.empty:
        return laps_df
    out = laps_df.copy()
    out["is_start_lap"] = out["lap_number"].fillna(0).astype(int) == 1

    # Compute per-(session, rider) median across non-start valid laps
    valid_racing = out[(~out["is_start_lap"]) & out["lap_time_ms"].notna() & (out["lap_time_ms"] > 0)]
    medians = valid_racing.groupby(["session_id", "rider_id"])["lap_time_ms"].median()
    med_series = out.set_index(["session_id", "rider_id"]).index.map(medians)
    med_vals = pd.Series(med_series, index=out.index, dtype="float64")

    # Mark lap outliers (slow crash/red-flag/pit laps or impossibly fast < 0.55x median glitches)
    lap_ms = pd.to_numeric(out["lap_time_ms"], errors="coerce")
    is_slow = lap_ms > (med_vals * outlier_factor)
    is_glitch = lap_ms < (med_vals * 0.55)
    out["is_outlier"] = (out["is_start_lap"]) | is_slow.fillna(False) | is_glitch.fillna(False)

    # Rank laps within each session (fastest = 1)
    out["lap_rank_in_session"] = (
        out.groupby("session_id")["lap_time_ms"]
        .rank(method="min", ascending=True)
        .astype("Int32")
    )
    return out


def validate_session_data(
    results_df: pd.DataFrame | None = None,
    laps_df: pd.DataFrame | None = None,
    segments_df: pd.DataFrame | None = None,
    lap_chart_df: pd.DataFrame | None = None,
    tolerance_ms: int = SEGMENT_SUM_TOLERANCE_MS,
) -> QAReport:
    """Run integrity checks across results, laps, segments, and lap chart."""
    report = QAReport()

    if results_df is not None and not results_df.empty:
        # 1. Duplicate finishing positions inside the same session
        fin_rows = results_df[results_df["position"].notna() & (results_df["position"] > 0)]
        dup_pos = fin_rows.duplicated(subset=["session_id", "position"]).sum()
        if dup_pos:
            report.add_error(f"{int(dup_pos)} duplicate finishing position(s)")
        # 2. Duplicate rider rows inside the same session
        dup_riders = results_df.duplicated(subset=["session_id", "rider_id"]).sum()
        if dup_riders:
            report.add_error(f"{int(dup_riders)} duplicate rider row(s) in results")
        report.metrics["results_rows"] = int(len(results_df))

    if laps_df is not None and not laps_df.empty:
        bad_laps = int((pd.to_numeric(laps_df["lap_time_ms"], errors="coerce") <= 0).sum())
        if bad_laps:
            report.add_warning(f"{bad_laps} non-positive lap time(s)")
        report.metrics["lap_rows"] = int(len(laps_df))

    # 3. Cross-check sum(segment_time_ms) ≈ lap_time_ms
    if (
        laps_df is not None
        and not laps_df.empty
        and segments_df is not None
        and not segments_df.empty
    ):
        seg_sums = (
            segments_df.dropna(subset=["segment_time_ms"])
            .groupby(["session_id", "rider_id", "lap_number"], as_index=False)["segment_time_ms"]
            .sum()
            .rename(columns={"segment_time_ms": "seg_sum_ms"})
        )
        merged = laps_df[["session_id", "rider_id", "lap_number", "lap_time_ms"]].merge(
            seg_sums, on=["session_id", "rider_id", "lap_number"], how="inner"
        )
        merged = merged.dropna(subset=["lap_time_ms", "seg_sum_ms"])
        if not merged.empty:
            diffs = np.abs(merged["lap_time_ms"] - merged["seg_sum_ms"])
            mismatches = int((diffs > tolerance_ms).sum())
            report.metrics["segment_checked"] = int(len(merged))
            report.metrics["segment_mismatches"] = mismatches
            if mismatches:
                report.add_warning(
                    f"{mismatches}/{len(merged)} lap(s) differ from segment sum by >{tolerance_ms}ms"
                )

    # 4. Cross-check laps_completed vs max lap row
    if (
        results_df is not None
        and not results_df.empty
        and laps_df is not None
        and not laps_df.empty
    ):
        max_laps = (
            laps_df.groupby(["session_id", "rider_id"], as_index=False)["lap_number"]
            .max()
            .rename(columns={"lap_number": "max_lap_row"})
        )
        comp = results_df[["session_id", "rider_id", "laps_completed"]].merge(
            max_laps, on=["session_id", "rider_id"], how="inner"
        )
        lap_mismatches = int((comp["laps_completed"] != comp["max_lap_row"]).sum())
        if lap_mismatches:
            report.add_warning(f"{lap_mismatches} rider(s) have laps_completed != max lap row")

    # 5. Lap chart duplicate positions per lap
    if lap_chart_df is not None and not lap_chart_df.empty:
        dup_lc = int(lap_chart_df.duplicated(subset=["session_id", "lap_number", "position"]).sum())
        if dup_lc:
            report.add_warning(f"{dup_lc} duplicate position(s) in lap chart")
        report.metrics["lap_chart_rows"] = int(len(lap_chart_df))

    return report
