import { describe, expect, it } from "vitest";

import {
  buildHistogram,
  buildResultsDataset,
  evaluateFormula,
  type SandboxRow,
} from "../src/domain/sandbox";
import type { EventRow, QualToMainRow, ResultRow, SessionRow } from "../src/data/types";

const sampleRows: SandboxRow[] = [
  { row_id: "a", rider_id: "r1", rider_name: "Ken Roczen", oem: "Suzuki", team: "PMG", division: "450SX", points_earned: 25, starts: 1, lap_sec: 50.0 },
  { row_id: "b", rider_id: "r2", rider_name: "Hunter Lawrence", oem: "Honda", team: "HRC", division: "450SX", points_earned: 22, starts: 2, lap_sec: 51.0 },
  { row_id: "c", rider_id: "r3", rider_name: "Zero Starts", oem: "KTM", team: "Red Bull", division: "450SX", points_earned: 10, starts: 0, lap_sec: 55.0 },
  { row_id: "d", rider_id: "r4", rider_name: "Missing Lap", oem: "Yamaha", team: "Star", division: "450SX", points_earned: 18, starts: 1, lap_sec: null },
];

describe("sandbox evaluateFormula", () => {
  it("computes binary subtraction, addition, and safe division", () => {
    const sub = evaluateFormula(sampleRows, {
      op: "sub",
      fieldA: "points_earned",
      fieldB: "starts",
      label: "Pts - Starts",
      lowerIsBetter: false,
    });
    expect(sub.validationError).toBeNull();
    expect(sub.rows[0].derived_value).toBe(24);
    expect(sub.rows[1].derived_value).toBe(20);

    const add = evaluateFormula(sampleRows, {
      op: "add",
      fieldA: "points_earned",
      fieldB: "starts",
      label: "Pts + Starts",
      lowerIsBetter: false,
    });
    expect(add.rows[0].derived_value).toBe(26);

    const div = evaluateFormula(sampleRows, {
      op: "div",
      fieldA: "points_earned",
      fieldB: "starts",
      label: "Pts / Start",
      lowerIsBetter: false,
    });
    expect(div.rows[0].derived_value).toBe(25);
    expect(div.rows[1].derived_value).toBe(11);
    expect(div.rows[2].derived_value).toBeNull();
    expect(div.skippedDivZero).toBe(1);
  });

  it("computes % of leader for both higher-is-better and lower-is-better metrics", () => {
    const high = evaluateFormula(sampleRows, {
      op: "pct_leader",
      fieldA: "points_earned",
      fieldB: "",
      label: "% of Leader Pts",
      lowerIsBetter: false,
    });
    expect(high.rows[0].derived_value).toBe(100);
    expect(high.rows[1].derived_value).toBe(88);

    const low = evaluateFormula(sampleRows, {
      op: "pct_leader",
      fieldA: "lap_sec",
      fieldB: "",
      label: "Pace %",
      lowerIsBetter: true,
    });
    expect(low.rows[0].derived_value).toBe(100);
    expect(low.rows[1].derived_value).toBeCloseTo((50 / 51) * 100, 2);
    expect(low.rows[3].derived_value).toBeNull();
    expect(low.skippedMissing).toBe(1);
  });

  it("validates missing operands instead of evaluating dynamically", () => {
    const res = evaluateFormula(sampleRows, {
      op: "div",
      fieldA: "points_earned",
      fieldB: "",
      label: "",
      lowerIsBetter: false,
    });
    expect(res.validationError).toContain("Operand B");
  });
});

describe("sandbox histogram and dataset builder", () => {
  it("builds bounded histogram bins covering all finite values", () => {
    const bins = buildHistogram([50.0, 50.2, 50.4, 51.0, 51.5, 52.0], 4);
    expect(bins).toHaveLength(4);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(6);
  });

  it("aggregates rider results joined with qualifying deltas", () => {
    const events: EventRow[] = [
      {
        event_id: "2026-SX-R01",
        season: 2026,
        series: "SX",
        round_number: 1,
        event_name: "2026 Anaheim 1",
        event_date: "2026-01-10",
        venue: "Angel Stadium",
        city_state: "Anaheim",
        format_type: "standard_sx",
        points_multiplier: 1,
        roof_type: "Open",
        dirt_notes: "",
        weather_summary: "",
        is_synthetic: false,
      },
    ];
    const sessions: SessionRow[] = [
      {
        session_id: "S1",
        event_id: "2026-SX-R01",
        season: 2026,
        series: "SX",
        race_class: "450",
        championship_division: "450SX",
        session_type: "main_event",
        session_name: "450SX Main",
        session_order: 1,
        scheduled_laps: 20,
        clock_format: "20m+1",
        num_segments: 0,
        segment_labels: "",
        is_points_paying: true,
        is_official: true,
        is_synthetic: false,
      },
    ];
    const results: ResultRow[] = [
      {
        session_id: "S1",
        event_id: "2026-SX-R01",
        season: 2026,
        series: "SX",
        championship_division: "450SX",
        rider_id: "r1",
        rider_name: "Ken Roczen",
        position: 2,
        bike_number: "94",
        oem: "Suzuki",
        team: "PMG",
        status: "FIN",
        laps_completed: 20,
        total_time_ms: 1200000,
        gap_leader_ms: 2500,
        interval_ms: 2500,
        best_lap_ms: 51200,
        best_lap_num: 4,
        avg_lap_ms: 52500,
        points_earned: 22,
        holeshot: true,
        holeshot_source: "official",
        penalty_note: "",
        has_manual_override: false,
        is_synthetic: false,
      },
    ];
    const qualRows: QualToMainRow[] = [
      {
        event_id: "2026-SX-R01",
        championship_division: "450SX",
        rider_id: "r1",
        oem: "Suzuki",
        team: "PMG",
        main_pos: 2,
        main_best_ms: 51200,
        status: "FIN",
        rider_name: "Ken Roczen",
        qual_pos: 5,
        qual_best_ms: 51000,
        pos_delta: 3,
        pace_delta_ms: 200,
      },
    ];

    const out = buildResultsDataset({
      results,
      sessions,
      qualRows,
      events,
      division: "450SX",
      eventId: "ALL",
      aggregateByRider: true,
    });
    expect(out).toHaveLength(1);
    expect(out[0].avg_qual_pos).toBe(5);
    expect(out[0].avg_pos_delta).toBe(3);
    expect(out[0].holeshots).toBe(1);
    expect(out[0].best_lap_sec).toBe(51.2);
  });
});
