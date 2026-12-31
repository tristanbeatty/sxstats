import { useMemo } from "react";

import type {
  Division,
  EventRow,
  EventTelemetryBundle,
  LineupRow,
  ResultRow,
  SessionRow,
} from "../../data/types";
import { RiderAvatar } from "../identity/RiderAvatar";
import {
  findPointsPayingSession,
  formatDateEditorial,
  formatFormatTag,
  formatGapShort,
  formatLapShort,
  formatSegShort,
  oemColorVar,
  shortLastName,
} from "../overview/overviewUtils";

export function RoundDrawerBody({
  event,
  division,
  sessions,
  results,
  lineups,
  telemetry,
  cleanLapsOnly,
  onSelectRider,
}: {
  event: EventRow;
  division: Division;
  sessions: SessionRow[];
  results: ResultRow[];
  lineups: LineupRow[];
  telemetry: EventTelemetryBundle | null;
  cleanLapsOnly: boolean;
  onSelectRider: (riderId: string) => void;
}) {
  const { session: mainSession, isFallbackDivision } = useMemo(
    () => findPointsPayingSession(event.event_id, division, sessions),
    [event.event_id, division, sessions],
  );

  const mainResults = useMemo(() => {
    if (!mainSession) return [];
    return results
      .filter((r) => r.session_id === mainSession.session_id)
      .sort((a, b) => a.position - b.position);
  }, [mainSession, results]);

  const top10 = useMemo(() => mainResults.slice(0, 10), [mainResults]);

  const officialHs = useMemo(
    () =>
      mainResults.find(
        (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
      ) ?? null,
    [mainResults],
  );

  const targetClass = mainSession?.race_class ?? (division === "450SX" ? "450" : "250");

  // Heat 1, Heat 2 & LCQ sessions for standard SX rounds
  const qualRaceSessions = useMemo(() => {
    if (event.format_type === "triple_crown") return [];
    const wanted = new Set(["heat_1", "heat_2", "lcq"]);
    const matching = sessions
      .filter(
        (s) =>
          s.event_id === event.event_id &&
          s.race_class === targetClass &&
          wanted.has(s.session_type),
      )
      .sort((a, b) => a.session_order - b.session_order);
    return matching
      .map((s) => ({
        session: s,
        label:
          s.session_type === "heat_1"
            ? "Heat 1"
            : s.session_type === "heat_2"
              ? "Heat 2"
              : "LCQ",
        rows: results
          .filter((r) => r.session_id === s.session_id)
          .sort((a, b) => a.position - b.position)
          .slice(0, s.session_type === "lcq" ? 4 : 5),
      }))
      .filter((g) => g.rows.length > 0);
  }, [event.format_type, event.event_id, sessions, targetClass, results]);

  // Combined Qualifying summary (Top 5)
  const qualifyingTop5 = useMemo(() => {
    const qSess = sessions.find(
      (s) =>
        s.event_id === event.event_id &&
        s.race_class === targetClass &&
        s.session_type === "combined_qualifying",
    );
    if (!qSess) return [];
    return results
      .filter((r) => r.session_id === qSess.session_id)
      .sort((a, b) => a.position - b.position)
      .slice(0, 5);
  }, [event.event_id, sessions, targetClass, results]);

  // Gate Pick vs Finish joined from lineups + main results
  const gateComparison = useMemo(() => {
    if (!mainSession) return [];
    const mainByRid = new Map(mainResults.map((r) => [r.rider_id, r]));
    return lineups
      .filter((l) => l.session_id === mainSession.session_id)
      .sort((a, b) => a.gate_pick - b.gate_pick)
      .map((l) => {
        const fin = mainByRid.get(l.rider_id);
        return {
          riderId: l.rider_id,
          riderName: fin?.rider_name ?? l.rider_id.replace(/-/g, " "),
          oem: fin?.oem ?? l.oem,
          gatePick: l.gate_pick,
          qualPos: l.qualifying_position,
          finishPos: fin?.position ?? null,
          gain: fin ? l.qualifying_position - fin.position : null,
        };
      });
  }, [mainSession, mainResults, lineups]);

  // Triple Crown moto breakdown when event is a Triple Crown
  const tripleCrownMotos = useMemo(() => {
    if (event.format_type !== "triple_crown" || !mainSession) return [];
    const motos = sessions
      .filter(
        (s) =>
          s.event_id === event.event_id &&
          s.race_class === targetClass &&
          s.session_type.startsWith("tc_race_"),
      )
      .sort((a, b) => a.session_order - b.session_order);
    return motos.map((m) => ({
      session: m,
      top3: results
        .filter((r) => r.session_id === m.session_id)
        .sort((a, b) => a.position - b.position)
        .slice(0, 3),
    }));
  }, [event.format_type, event.event_id, mainSession, sessions, targetClass, results]);

  // Quick sector leaders summary when real LiveTime segments exist
  const sectorSummary = useMemo(() => {
    if (!mainSession || !telemetry || telemetry.event_id !== event.event_id) return null;
    const sessTel = telemetry.sessions[mainSession.session_id];
    if (!sessTel || !sessTel.segments.length || !sessTel.seg_labels.length) return null;

    const dirty = new Set<string>();
    if (cleanLapsOnly) {
      for (const [rid, lapNo, , isStart, isOut] of sessTel.laps) {
        if (isStart === 1 || isOut === 1) dirty.add(`${rid}::${lapNo}`);
      }
    }

    const nameMap = new Map(mainResults.map((r) => [r.rider_id, r.rider_name]));
    const sums = new Map<string, { sum: number; cnt: number }>();
    for (const [rawRid, lapNo, segIdx, segMs] of sessTel.segments) {
      if (segMs === null || segMs <= 0) continue;
      const rid = rawRid.replace(/-holeshot$/, "");
      if (cleanLapsOnly && dirty.has(`${rid}::${lapNo}`)) continue;
      const k = `${segIdx}::${rid}`;
      const cur = sums.get(k) ?? { sum: 0, cnt: 0 };
      cur.sum += segMs;
      cur.cnt += 1;
      sums.set(k, cur);
    }

    return sessTel.seg_labels.map((lbl, idx) => {
      const sIdx = idx + 1;
      let bestRider = "";
      let bestAvg = Infinity;
      for (const [k, v] of sums.entries()) {
        const [kSeg, kRid] = k.split("::");
        if (Number(kSeg) !== sIdx || v.cnt < 3) continue;
        const avg = v.sum / v.cnt;
        if (avg < bestAvg) {
          bestAvg = avg;
          bestRider = kRid;
        }
      }
      return {
        label: lbl,
        riderId: bestRider,
        riderName: nameMap.get(bestRider) ?? bestRider.replace(/-/g, " "),
        avgMs: Number.isFinite(bestAvg) ? bestAvg : null,
      };
    });
  }, [mainSession, telemetry, event.event_id, cleanLapsOnly, mainResults]);

  return (
    <div className="space-y-6">
      {/* Round metadata pills */}
      <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
        <span
          className="rounded-full px-2.5 py-1 font-semibold"
          style={{ background: "var(--sx-well)", color: "var(--sx-ink)" }}
        >
          {formatFormatTag(event.format_type)}
        </span>
        <span
          className="rounded-full px-2.5 py-1 font-medium"
          style={{ background: "var(--sx-well)", color: "var(--sx-ink-2)" }}
        >
          {formatDateEditorial(event.event_date)}
        </span>
        {isFallbackDivision && mainSession ? (
          <span
            className="rounded-full px-2.5 py-1 font-medium"
            style={{ background: "var(--sx-well)", color: "var(--sx-ink-3)" }}
          >
            Showing {mainSession.championship_division}
          </span>
        ) : null}
        {officialHs ? (
          <span
            className="rounded-full px-2.5 py-1 font-semibold"
            style={{
              background: "var(--sx-pill-active-bg)",
              color: "var(--sx-pill-active-ink)",
            }}
          >
            HS · {shortLastName(officialHs.rider_name)}
          </span>
        ) : null}
      </div>

      {/* Top-10 Classification */}
      <div>
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="sx-kicker">
            Top 10 · {mainSession?.championship_division ?? division}
          </span>
          <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
            Click a rider to inspect
          </span>
        </div>
        <div className="space-y-0.5">
          {top10.map((r) => (
            <button
              key={r.rider_id}
              type="button"
              onClick={() => onSelectRider(r.rider_id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[13px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="tabular-nums w-5 shrink-0 text-center text-[12px] font-semibold"
                  style={{ color: r.position <= 3 ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                >
                  {r.position}
                </span>
                <RiderAvatar
                  riderId={r.rider_id}
                  riderName={r.rider_name}
                  number={r.bike_number || r.position}
                  oem={r.oem}
                  division={mainSession?.championship_division ?? division}
                  size="xs"
                />
                <div className="min-w-0">
                  <div
                    className="truncate text-[13px] font-semibold"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {r.rider_name}
                  </div>
                  <div className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                    {r.oem} · Best {formatLapShort(r.best_lap_ms)}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div
                  className="font-mono-tab text-[12px] font-semibold"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {formatGapShort(r.gap_leader_ms, r.position)}
                </div>
                <div className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                  +{r.points_earned} pts
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Triple Crown Moto Breakdown */}
      {tripleCrownMotos.length > 0 ? (
        <div className="space-y-2.5">
          <span className="sx-kicker block">Triple Crown Moto Breakdown</span>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {tripleCrownMotos.map(({ session, top3 }, idx) => (
              <div
                key={session.session_id}
                className="rounded-[16px] p-3"
                style={{ background: "var(--sx-well)" }}
              >
                <div className="sx-kicker mb-2">Moto {idx + 1}</div>
                <div className="space-y-1.5">
                  {top3.map((r) => (
                    <button
                      key={r.rider_id}
                      type="button"
                      onClick={() => onSelectRider(r.rider_id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[11.5px] hover:underline"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="tabular-nums font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                          {r.position}
                        </span>
                        <span className="truncate font-medium" style={{ color: "var(--sx-ink)" }}>
                          {shortLastName(r.rider_name)}
                        </span>
                      </span>
                      <span
                        className="h-2.5 w-[2px] shrink-0 rounded-full"
                        style={{ background: oemColorVar(r.oem) }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Heat 1 / Heat 2 & LCQ Results */}
      {qualRaceSessions.length > 0 ? (
        <div className="space-y-2.5">
          <span className="sx-kicker block">Heat Races &amp; LCQ</span>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {qualRaceSessions.map((group) => (
              <div
                key={group.session.session_id}
                className="rounded-[16px] p-3"
                style={{ background: "var(--sx-well)" }}
              >
                <div className="mb-2 flex items-baseline justify-between gap-1">
                  <span className="sx-kicker">{group.label}</span>
                  <span className="text-[9.5px]" style={{ color: "var(--sx-ink-3)" }}>
                    Top {group.rows.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {group.rows.map((r) => (
                    <button
                      key={r.rider_id}
                      type="button"
                      onClick={() => onSelectRider(r.rider_id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[11.5px] hover:underline"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono-tab w-3 text-[10.5px] font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                          {r.position}
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-[2px] shrink-0 rounded-full"
                          style={{ background: oemColorVar(r.oem) }}
                        />
                        <span className="truncate font-medium" style={{ color: "var(--sx-ink)" }}>
                          {shortLastName(r.rider_name)}
                        </span>
                      </span>
                      <span className="font-mono-tab shrink-0 text-[10px]" style={{ color: "var(--sx-ink-3)" }}>
                        {formatGapShort(r.gap_leader_ms, r.position)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Combined Qualifying Summary */}
      {qualifyingTop5.length > 0 ? (
        <div className="rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
          <div className="mb-2.5 flex items-baseline justify-between">
            <span className="sx-kicker">Qualifying Summary · Top 5</span>
            <span className="text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              Combined best lap
            </span>
          </div>
          <div className="space-y-1.5">
            {qualifyingTop5.map((r) => (
              <button
                key={r.rider_id}
                type="button"
                onClick={() => onSelectRider(r.rider_id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] px-1.5 py-1 text-left text-[12px] transition-colors hover:bg-[var(--sx-surface-wash)]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-mono-tab w-4 font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                    {r.position}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-[2px] shrink-0 rounded-full"
                    style={{ background: oemColorVar(r.oem) }}
                  />
                  <span className="truncate font-semibold" style={{ color: "var(--sx-ink)" }}>
                    {r.rider_name}
                  </span>
                </span>
                <span className="font-mono-tab shrink-0 text-[11.5px]" style={{ color: "var(--sx-ink-2)" }}>
                  {formatLapShort(r.best_lap_ms)}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Gate Pick vs Finish */}
      {gateComparison.length > 0 ? (
        <div className="rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
          <div className="mb-2.5 flex items-baseline justify-between">
            <span className="sx-kicker">Gate Pick vs. Finish</span>
            <span className="text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {gateComparison.length} starters
            </span>
          </div>
          <div className="max-h-[220px] overflow-y-auto pr-1">
            <table className="w-full text-left text-[11.5px]">
              <thead
                className="sticky top-0 text-[9.5px] font-semibold uppercase tracking-[0.07em]"
                style={{
                  background: "var(--sx-well)",
                  color: "var(--sx-ink-3)",
                }}
              >
                <tr>
                  <th className="py-1.5 pr-2">Gate</th>
                  <th className="py-1.5 pr-2">Rider</th>
                  <th className="py-1.5 pr-2 text-right">Qual</th>
                  <th className="py-1.5 pr-2 text-right">Fin</th>
                  <th className="py-1.5 text-right">Gain</th>
                </tr>
              </thead>
              <tbody>
                {gateComparison.map((row) => (
                  <tr
                    key={row.riderId}
                    style={{ borderTop: "1px solid var(--sx-divider-soft)" }}
                  >
                    <td className="font-mono-tab py-1.5 pr-2 font-semibold" style={{ color: "var(--sx-ink-2)" }}>
                      {row.gatePick}
                    </td>
                    <td className="py-1.5 pr-2">
                      <button
                        type="button"
                        onClick={() => onSelectRider(row.riderId)}
                        className="inline-flex cursor-pointer items-center gap-1.5 font-semibold hover:underline"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-[2px] shrink-0 rounded-full"
                          style={{ background: oemColorVar(row.oem) }}
                        />
                        <span className="max-w-[140px] truncate">{row.riderName}</span>
                      </button>
                    </td>
                    <td className="font-mono-tab py-1.5 pr-2 text-right" style={{ color: "var(--sx-ink-3)" }}>
                      Q{row.qualPos}
                    </td>
                    <td className="font-mono-tab py-1.5 pr-2 text-right font-semibold" style={{ color: "var(--sx-ink)" }}>
                      {row.finishPos !== null ? `P${row.finishPos}` : "—"}
                    </td>
                    <td
                      className="font-mono-tab py-1.5 text-right font-semibold"
                      style={{
                        color:
                          row.gain === null
                            ? "var(--sx-ink-3)"
                            : row.gain > 0
                              ? "var(--sx-green)"
                              : row.gain < 0
                                ? "var(--sx-red)"
                                : "var(--sx-ink-3)",
                      }}
                    >
                      {row.gain === null ? "—" : row.gain > 0 ? `+${row.gain}` : String(row.gain)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Sector Summary */}
      <div className="rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="sx-kicker">
            {sectorSummary ? `LiveTime Sector Leaders (${sectorSummary.length} Loops)` : "Sector Timing"}
          </span>
          {sectorSummary ? (
            <span className="text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {cleanLapsOnly ? "Clean avg" : "All laps"}
            </span>
          ) : null}
        </div>
        {sectorSummary ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {sectorSummary.map((s) => (
              <div key={s.label} className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="font-mono-tab font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                  {s.label}
                </span>
                <span className="truncate font-medium" style={{ color: "var(--sx-ink)" }}>
                  {s.riderName ? shortLastName(s.riderName) : "—"}
                </span>
                <span className="font-mono-tab shrink-0 text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  {formatSegShort(s.avgMs)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
            Results and lap times only for this session. LiveTime sector loops publish on standard 2025+ main events.
          </p>
        )}
      </div>
    </div>
  );
}
