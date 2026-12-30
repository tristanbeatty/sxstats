import { useMemo } from "react";

import type {
  Division,
  EventRow,
  EventTelemetryBundle,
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
  telemetry,
  cleanLapsOnly,
  onSelectRider,
}: {
  event: EventRow;
  division: Division;
  sessions: SessionRow[];
  results: ResultRow[];
  telemetry: EventTelemetryBundle | null;
  cleanLapsOnly: boolean;
  onSelectRider: (riderId: string) => void;
}) {
  const { session: mainSession, isFallbackDivision } = useMemo(
    () => findPointsPayingSession(event.event_id, division, sessions),
    [event.event_id, division, sessions],
  );

  const top10 = useMemo(() => {
    if (!mainSession) return [];
    return results
      .filter((r) => r.session_id === mainSession.session_id)
      .sort((a, b) => a.position - b.position)
      .slice(0, 10);
  }, [mainSession, results]);

  const officialHs = useMemo(
    () =>
      top10.find(
        (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
      ) ?? null,
    [top10],
  );

  // Triple Crown moto breakdown when event is a Triple Crown
  const tripleCrownMotos = useMemo(() => {
    if (event.format_type !== "triple_crown" || !mainSession) return [];
    const targetClass = mainSession.race_class;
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
  }, [event.format_type, event.event_id, mainSession, sessions, results]);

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

    const allSessionResults = results.filter((r) => r.session_id === mainSession.session_id);
    const nameMap = new Map(allSessionResults.map((r) => [r.rider_id, r.rider_name]));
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
  }, [mainSession, telemetry, event.event_id, cleanLapsOnly, results]);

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
                    <div key={r.rider_id} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="tabular-nums font-semibold" style={{ color: "var(--sx-ink-3)" }}>
                          {r.position}
                        </span>
                        <span
                          className="truncate font-medium"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {shortLastName(r.rider_name)}
                        </span>
                      </span>
                      <span
                        className="h-2.5 w-[2px] shrink-0 rounded-full"
                        style={{ background: oemColorVar(r.oem) }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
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
