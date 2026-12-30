import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReplayTimeline } from "../src/domain/replay";
import type { EventTelemetryBundle, ResultRow } from "../src/data/types";

function makeResult(overrides: Partial<ResultRow>): ResultRow {
  return {
    session_id: "S1",
    event_id: "E1",
    season: 2026,
    series: "SX",
    championship_division: "450SX",
    rider_id: "r1",
    rider_name: "Rider One",
    position: 1,
    bike_number: "1",
    oem: "KTM",
    team: "Factory",
    status: "FIN",
    laps_completed: 3,
    total_time_ms: null,
    gap_leader_ms: null,
    interval_ms: null,
    best_lap_ms: null,
    best_lap_num: null,
    avg_lap_ms: null,
    points_earned: 25,
    holeshot: false,
    holeshot_source: "unknown",
    penalty_note: "",
    has_manual_override: false,
    is_synthetic: false,
    ...overrides,
  };
}

describe("buildReplayTimeline", () => {
  it("detects lead changes, gaps, intervals, fastest lap, and DNF retirements", () => {
    const timeline = buildReplayTimeline(
      [
        ["alpha", 1, 30000, 1, 0, 1, 1],
        ["alpha", 2, 52000, 0, 0, 2, 2],
        ["alpha", 3, 50500, 0, 0, 1, 2],
        ["beta", 1, 30500, 1, 0, 2, 2],
        ["beta", 2, 50000, 0, 0, 1, 1],
        ["beta", 3, 51000, 0, 0, 2, 1],
        ["gamma", 1, 32000, 1, 0, 3, 3],
      ],
      [
        ["alpha", 1, 1, 0],
        ["beta", 1, 2, 0],
        ["gamma", 1, 3, 0],
        ["beta", 2, 1, 1],
        ["alpha", 2, 2, -1],
        ["beta", 3, 1, 0],
        ["alpha", 3, 2, 0],
      ],
      [
        makeResult({ rider_id: "beta", rider_name: "Beta Rider", position: 1, holeshot: false }),
        makeResult({ rider_id: "alpha", rider_name: "Alpha Rider", position: 2, holeshot: true, holeshot_source: "official" }),
        makeResult({ rider_id: "gamma", rider_name: "Gamma Rider", position: 3, status: "DNF", laps_completed: 1 }),
      ],
    );

    expect(timeline.totalLaps).toBe(3);
    expect(timeline.leadChangeLaps).toEqual([2]);
    expect(timeline.fastestLapOverall?.riderId).toBe("beta");
    expect(timeline.fastestLapOverall?.lapTimeMs).toBe(50000);

    // L1: Alpha has official holeshot & leads
    expect(timeline.frames[0].rows[0].riderId).toBe("alpha");
    expect(timeline.frames[0].stories.some((s) => s.kind === "holeshot")).toBe(true);

    // L2: Beta takes P1 via fastest lap; Gamma retired after L1
    const f2 = timeline.frames[1];
    expect(f2.isLeadChange).toBe(true);
    expect(f2.rows[0].riderId).toBe("beta");
    expect(f2.rows[0].gapToLeaderMs).toBe(0);
    expect(f2.rows[1].riderId).toBe("alpha");
    expect(f2.rows[1].elapsedMs).toBe(82000);
    expect(f2.rows[1].gapToLeaderMs).toBe(1500);
    expect(f2.rows[1].intervalMs).toBe(1500);
    expect(f2.retiredRiders.map((r) => r.riderId)).toEqual(["gamma"]);
  });

  it("matches official total_time_ms within 2ms on real 2026 Daytona 450 Main data", () => {
    const telPath = path.resolve(__dirname, "../public/data/v1/telemetry/2026-SX-R08.json");
    const resPath = path.resolve(__dirname, "../public/data/v1/results/2026.json");
    if (!fs.existsSync(telPath) || !fs.existsSync(resPath)) return;

    const tel = JSON.parse(fs.readFileSync(telPath, "utf8")) as EventTelemetryBundle;
    const rawRes = JSON.parse(fs.readFileSync(resPath, "utf8")) as {
      results: { cols: string[]; rows: (string | number | boolean | null)[][] };
    };
    const cols = rawRes.results.cols;
    const sid = "2026-SX-R08-450-main_event";
    const sessionResults: ResultRow[] = rawRes.results.rows
      .filter((r) => r[cols.indexOf("session_id")] === sid)
      .map((r) => {
        const obj: Record<string, unknown> = {};
        cols.forEach((c, i) => {
          obj[c] = r[i];
        });
        return obj as unknown as ResultRow;
      })
      .sort((a, b) => a.position - b.position);

    const sTel = tel.sessions[sid];
    const timeline = buildReplayTimeline(sTel.laps, sTel.lap_chart, sessionResults);
    const finalFrame = timeline.frames[timeline.frames.length - 1];

    expect(timeline.totalLaps).toBe(17);
    for (const official of sessionResults.slice(0, 5)) {
      const replayRow = finalFrame.rows.find((x) => x.riderId === official.rider_id);
      expect(replayRow).toBeDefined();
      expect(Math.abs((replayRow?.elapsedMs ?? 0) - (official.total_time_ms ?? 0))).toBeLessThanOrEqual(2);
    }
  });
});
