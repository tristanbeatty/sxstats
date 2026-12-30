import { useMemo } from "react";

import type { Division, EventRow, ResultRow, RiderRow, SessionRow, StandingsRow } from "../../data/types";
import { formatMs } from "../../domain/timing";
import { OemBadge } from "../identity/OemBadge";
import {
  buildMonotoneSplinePath,
  cityShortLabel,
  classifyFinishTier,
  oemColorVar,
  tierColorVar,
} from "../overview/overviewUtils";

export function RiderDrawerBody({
  riderId,
  season,
  division,
  riders,
  standings,
  events,
  sessions,
  results,
  hasOfficialHoleshots,
  onSelectRound,
}: {
  riderId: string;
  season: number;
  division: Division;
  riders: RiderRow[];
  standings: StandingsRow[];
  events: EventRow[];
  sessions: SessionRow[];
  results: ResultRow[];
  hasOfficialHoleshots: boolean;
  onSelectRound: (eventId: string) => void;
}) {
  const riderMeta = useMemo(
    () => riders.find((r) => r.rider_id === riderId) ?? null,
    [riders, riderId],
  );

  const riderStandings = useMemo(() => {
    const sub = standings.filter((r) => r.rider_id === riderId && r.championship_division === division);
    if (!sub.length) {
      return standings
        .filter((r) => r.rider_id === riderId)
        .sort((a, b) => a.round_number - b.round_number);
    }
    return sub.sort((a, b) => a.round_number - b.round_number);
  }, [standings, riderId, division]);

  const latestStand = riderStandings[riderStandings.length - 1] ?? null;

  const payingSessions = useMemo(
    () => new Map(sessions.filter((s) => s.is_points_paying).map((s) => [s.session_id, s])),
    [sessions],
  );
  const eventsById = useMemo(
    () => new Map(events.map((e) => [e.event_id, e])),
    [events],
  );

  const mainResults = useMemo(
    () =>
      results
        .filter((r) => r.rider_id === riderId && payingSessions.has(r.session_id))
        .sort((a, b) => {
          const ea = eventsById.get(a.event_id)?.round_number ?? 0;
          const eb = eventsById.get(b.event_id)?.round_number ?? 0;
          return ea - eb;
        }),
    [results, riderId, payingSessions, eventsById],
  );

  const holeshots = useMemo(
    () =>
      mainResults.filter(
        (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
      ).length,
    [mainResults],
  );

  const bestLapMs = useMemo(() => {
    const vals = mainResults
      .map((r) => r.best_lap_ms)
      .filter((v): v is number => v !== null && v > 0);
    return vals.length ? Math.min(...vals) : null;
  }, [mainResults]);

  const sparkline = useMemo(() => {
    if (mainResults.length < 2) return null;
    const w = 420;
    const h = 74;
    const padX = 8;
    const padY = 10;
    const maxPos = Math.max(10, ...mainResults.map((r) => Math.min(22, r.position)));
    const coords = mainResults.map((r, idx) => ({
      x: padX + (idx / Math.max(1, mainResults.length - 1)) * (w - padX * 2),
      y: padY + ((Math.min(22, r.position) - 1) / Math.max(1, maxPos - 1)) * (h - padY * 2),
    }));
    return { w, h, coords, path: buildMonotoneSplinePath(coords) };
  }, [mainResults]);

  const avgFinish = useMemo(() => {
    const fins = mainResults.filter((r) => r.status.toUpperCase() === "FIN");
    if (!fins.length) return "—";
    return `P${(fins.reduce((a, b) => a + b.position, 0) / fins.length).toFixed(1)}`;
  }, [mainResults]);

  const oem = latestStand?.oem ?? mainResults[mainResults.length - 1]?.oem ?? riderMeta?.default_oem ?? "Other";
  const team = latestStand?.team ?? mainResults[mainResults.length - 1]?.team ?? riderMeta?.default_team ?? "";

  return (
    <div className="space-y-6">
      {/* Compact rider bio metadata row (hometown only if present; omit blank nationality) */}
      <div className="flex flex-wrap items-center gap-2 text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
        <OemBadge oem={oem} showName />
        {team ? (
          <span className="truncate" style={{ color: "var(--sx-ink-3)" }}>
            {team}
          </span>
        ) : null}
        {riderMeta?.hometown ? (
          <span className="ml-auto text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
            {riderMeta.hometown}
          </span>
        ) : null}
      </div>

      {/* Season stat grid */}
      <div className="grid grid-cols-3 gap-2.5">
        {[
          {
            label: "Rank",
            value: latestStand ? `P${latestStand.rank}` : "—",
            sub: latestStand ? (latestStand.gap_to_leader === 0 ? "Leader" : `${latestStand.gap_to_leader} pts`) : `${season}`,
          },
          {
            label: "Points",
            value: latestStand ? latestStand.cumulative_points : mainResults.reduce((s, r) => s + r.points_earned, 0),
            sub: `${mainResults.length} starts`,
          },
          {
            label: "Avg Finish",
            value: avgFinish,
            sub: bestLapMs ? `Best ${formatMs(bestLapMs)}` : "No best lap",
          },
          {
            label: "Wins",
            value: latestStand ? latestStand.wins : mainResults.filter((r) => r.position === 1).length,
            sub: `${latestStand ? latestStand.podiums : mainResults.filter((r) => r.position <= 3).length} podiums`,
          },
          {
            label: "Top 5",
            value: latestStand ? latestStand.top5s : mainResults.filter((r) => r.position <= 5).length,
            sub: `${latestStand ? latestStand.top10s : mainResults.filter((r) => r.position <= 10).length} top 10`,
          },
          {
            label: hasOfficialHoleshots ? "Holeshots" : "DNFs",
            value: hasOfficialHoleshots
              ? holeshots
              : (latestStand ? latestStand.dnfs : mainResults.filter((r) => r.status.toUpperCase() === "DNF").length),
            sub: hasOfficialHoleshots ? `${latestStand?.dnfs ?? 0} DNFs` : "Official HS n/a",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-[16px] px-3.5 py-3"
            style={{ background: "var(--sx-well)" }}
          >
            <div className="sx-kicker">{stat.label}</div>
            <div
              className="font-display tabular-nums mt-1 text-[20px] font-semibold leading-tight tracking-[-0.025em]"
              style={{ color: "var(--sx-ink)" }}
            >
              {stat.value}
            </div>
            <div className="tabular-nums mt-0.5 truncate text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {stat.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Finish trend sparkline */}
      {sparkline ? (
        <div className="rounded-[18px] p-4" style={{ background: "var(--sx-well)" }}>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="sx-kicker">Finish Trajectory (P1 at Top)</span>
            <span className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {season} Mains
            </span>
          </div>
          <svg
            viewBox={`0 0 ${sparkline.w} ${sparkline.h}`}
            className="h-[74px] w-full overflow-visible"
            role="img"
            aria-label="Finish position trend"
          >
            <path
              d={sparkline.path}
              fill="none"
              style={{ stroke: oemColorVar(oem) }}
              strokeWidth="2"
              strokeLinecap="round"
            />
            {sparkline.coords.map((pt, i) => {
              const res = mainResults[i];
              const tier = classifyFinishTier(res.position, res.status);
              return (
                <circle
                  key={`${res.event_id}-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  style={{
                    fill: tierColorVar(tier),
                    stroke: "var(--sx-well)",
                  }}
                  strokeWidth="1.5"
                >
                  <title>{`${res.event_id}: P${res.position} (${res.points_earned} pts)`}</title>
                </circle>
              );
            })}
          </svg>
        </div>
      ) : null}

      {/* Clickable round-by-round finish timeline */}
      <div>
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="sx-kicker">Season Log</span>
          <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
            Select any round to inspect
          </span>
        </div>
        {mainResults.length === 0 ? (
          <div
            className="rounded-[16px] px-4 py-6 text-center text-[12.5px]"
            style={{ background: "var(--sx-well)", color: "var(--sx-ink-3)" }}
          >
            No main event results recorded in {season}.
          </div>
        ) : (
          <div className="space-y-1">
            {mainResults.map((res) => {
              const ev = eventsById.get(res.event_id);
              const tier = classifyFinishTier(res.position, res.status);
              const officialHs =
                res.holeshot && (res.holeshot_source === "official" || res.holeshot_source === "manual");
              return (
                <button
                  key={`${res.session_id}-${res.event_id}`}
                  type="button"
                  onClick={() => onSelectRound(res.event_id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[13px] px-3 py-2.5 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: tierColorVar(tier) }}
                    />
                    <span
                      className="tabular-nums w-8 shrink-0 text-[11.5px] font-semibold"
                      style={{ color: "var(--sx-ink-3)" }}
                    >
                      R{ev ? String(ev.round_number).padStart(2, "0") : "—"}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="truncate text-[13px] font-semibold"
                          style={{ color: "var(--sx-ink)" }}
                        >
                          {ev?.city_state || ev?.event_name.replace(/^\d{4}\s+/, "") || res.event_id}
                        </span>
                        {officialHs ? (
                          <span
                            className="shrink-0 rounded-full px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-[0.06em]"
                            style={{
                              background: "var(--sx-pill-active-bg)",
                              color: "var(--sx-pill-active-ink)",
                            }}
                          >
                            HS
                          </span>
                        ) : null}
                      </div>
                      <div className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                        {ev ? cityShortLabel(ev.city_state || ev.event_name) : ""} · {res.best_lap_ms ? formatMs(res.best_lap_ms) : res.status}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div
                      className="font-display tabular-nums text-[15px] font-semibold leading-tight"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      P{res.position}
                    </div>
                    <div className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                      +{res.points_earned}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
