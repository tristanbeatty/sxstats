import { describe, expect, it } from "vitest";

import {
  applyAliasRemapsToResults,
  applyResultPatches,
} from "../src/data/overrides";
import type { ResultRow, StandingsRow } from "../src/data/types";
import { computeClinching, pointsForPosition } from "../src/domain/scoring";
import {
  computeConsistency,
  computeIdealLaps,
  computeLapFlow,
  tagOutlierLaps,
} from "../src/domain/telemetry";
import { formatGapMs, formatMs, toCsv } from "../src/domain/timing";

describe("timing helpers", () => {
  it("formats milliseconds cleanly", () => {
    expect(formatMs(77_257)).toBe("1:17.257");
    expect(formatMs(412, false)).toBe("0.412");
    expect(formatMs(null)).toBe("—");
    expect(formatGapMs(1330)).toBe("+1.330");
    expect(formatGapMs(0)).toBe("—");
  });

  it("escapes CSV quotes and commas", () => {
    const csv = toCsv([{ a: "Tomac, Eli", b: 'Red "Bull"' }]);
    expect(csv).toBe('a,b\n"Tomac, Eli","Red ""Bull"""');
  });
});

describe("overrides parity", () => {
  const base: ResultRow = {
    session_id: "2026-SX-R08-450-main_event",
    event_id: "2026-SX-R08",
    season: 2026,
    series: "SX",
    championship_division: "450SX",
    rider_id: "e-tomac",
    rider_name: "E. Tomac",
    position: 1,
    bike_number: "3",
    oem: "KTM",
    team: "Red Bull KTM Factory Racing",
    status: "FIN",
    laps_completed: 17,
    total_time_ms: 1_316_314,
    gap_leader_ms: 0,
    interval_ms: 0,
    best_lap_ms: 77_257,
    best_lap_num: 6,
    avg_lap_ms: 79_244,
    points_earned: 25,
    holeshot: false,
    holeshot_source: "unknown",
    penalty_note: "",
    has_manual_override: false,
    is_synthetic: false,
  };

  it("remaps aliases and applies keyed patches non-destructively", () => {
    const remapped = applyAliasRemapsToResults([base], [
      { raw_name: "E. Tomac", rider_id: "eli-tomac", note: "", updated_at_utc: "" },
    ]);
    expect(remapped[0].rider_id).toBe("eli-tomac");

    const patched = applyResultPatches(remapped, [
      {
        session_id: "2026-SX-R08-450-main_event",
        rider_id: "eli-tomac",
        set: { holeshot: true, holeshot_source: "manual", penalty_note: "Confirmed" },
        reason: "Review",
        updated_at_utc: "",
      },
    ]);
    expect(patched[0].holeshot).toBe(true);
    expect(patched[0].has_manual_override).toBe(true);
    expect(remapped[0].holeshot).toBe(false);
  });
});

describe("scoring and telemetry math", () => {
  it("computes points and clinching math matching Python engine", () => {
    expect(pointsForPosition(1, [25, 22, 20], 1, "FIN")).toBe(25);
    expect(pointsForPosition(1, [25, 22, 20], 1, "DQ")).toBe(0);
    expect(pointsForPosition(1, [25, 22, 20], 2, "FIN")).toBe(50);

    const snap: StandingsRow[] = [
      {
        event_id: "E", season: 2026, series: "SX", round_number: 15, championship_division: "450SX",
        rider_id: "a", rider_name: "A", oem: "KTM", team: "RB", round_points: 25,
        cumulative_points: 300, rank: 1, gap_to_leader: 0, wins: 5, podiums: 10, top5s: 12, top10s: 14, dnfs: 0, is_synthetic: false,
      },
      {
        event_id: "E", season: 2026, series: "SX", round_number: 15, championship_division: "450SX",
        rider_id: "b", rider_name: "B", oem: "Honda", team: "HRC", round_points: 22,
        cumulative_points: 240, rank: 2, gap_to_leader: -60, wins: 3, podiums: 8, top5s: 11, top10s: 13, dnfs: 1, is_synthetic: false,
      },
    ];
    const clinch = computeClinching(snap, 2, 25);
    expect(clinch.rows[0].title_clinched).toBe(true);
    expect(clinch.rows[1].eliminated).toBe(true);
  });

  it("tags outliers and computes consistency, ideal laps, and lap flow", () => {
    const rawLaps = tagOutlierLaps(
      [
        ["r1", 1, 48_000, 1, 0, null, 4],
        ["r1", 2, 78_000, 0, 0, null, 3],
        ["r1", 3, 78_200, 0, 0, null, 2],
        ["r1", 4, 78_400, 0, 0, null, 1],
        ["r1", 5, 118_000, 0, 0, null, 1],
      ],
      1.35,
    );
    expect(rawLaps[0][4]).toBe(1);
    expect(rawLaps[4][4]).toBe(1);

    const cons = computeConsistency(rawLaps, true);
    expect(cons[0].valid_laps).toBe(3);
    expect(cons[0].degradation_ms_per_lap).toBe(200);

    const ideal = computeIdealLaps(
      rawLaps,
      [
        ["r1", 2, 1, 38_000, 1],
        ["r1", 2, 2, 40_000, 2],
        ["r1", 3, 1, 39_200, 2],
        ["r1", 3, 2, 39_000, 1],
      ],
      true,
    );
    expect(ideal[0].ideal_lap_ms).toBe(77_000);
    expect(ideal[0].potential_gain_ms).toBe(1_000);

    const flow = computeLapFlow([
      ["r1", 1, 4, 0],
      ["r1", 2, 2, 2],
      ["r1", 3, 1, 1],
    ]);
    expect(flow[0].laps_led).toBe(1);
    expect(flow[0].net_gain).toBe(3);
    expect(flow[0].passes_made).toBe(3);
  });
});
