import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";

import { canonicalCityKey } from "../../data/stadiums";
import type { EventRow, EventTelemetryBundle, ResultRow, SessionRow } from "../../data/types";
import { formatMs } from "../../domain/timing";
import { OemBadge } from "../identity/OemBadge";
import { RiderAvatar } from "../identity/RiderAvatar";
import { formatSegShort, oemColorVar } from "../overview/overviewUtils";
import { DaytonaTrackSvg, getDaytonaZoneName } from "./DaytonaTrackSvg";
import { GenericSectorTrackSvg } from "./GenericSectorTrackSvg";
import { buildSectorBreakdowns } from "./sectorUtils";

export function TrackSectorExplorer({
  event,
  session,
  results,
  telemetry,
  cleanLapsOnly,
  onInspectRider,
  onJumpToReplay,
}: {
  event: EventRow | null;
  session: SessionRow | null;
  results: ResultRow[];
  telemetry: EventTelemetryBundle | null;
  cleanLapsOnly: boolean;
  onInspectRider: (riderId: string) => void;
  onJumpToReplay: () => void;
}) {
  const [activeSector, setActiveSector] = useState(1);
  const [hoveredSector, setHoveredSector] = useState<number | null>(null);

  const sessTel = session && telemetry && telemetry.event_id === event?.event_id
    ? telemetry.sessions[session.session_id]
    : undefined;

  const segLabels = useMemo(() => sessTel?.seg_labels ?? [], [sessTel]);
  const hasSectors = Boolean(sessTel && segLabels.length > 0 && sessTel.segments.length > 0);

  const breakdowns = useMemo(
    () =>
      hasSectors && sessTel
        ? buildSectorBreakdowns(segLabels, sessTel.segments, sessTel.laps, results, cleanLapsOnly)
        : [],
    [hasSectors, sessTel, segLabels, results, cleanLapsOnly],
  );

  // Honest fallback when session has no LiveTime sector splits (2023-2024, Triple Crown motos, etc.)
  if (!hasSectors || !breakdowns.length) {
    const topPace = [...results]
      .filter((r) => r.best_lap_ms !== null && r.best_lap_ms > 0)
      .sort((a, b) => (a.best_lap_ms ?? 0) - (b.best_lap_ms ?? 0))
      .slice(0, 6);
    const fastestMs = topPace[0]?.best_lap_ms ?? 0;

    return (
      <div className="sx-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="sx-kicker">Sector Timing Unavailable</div>
            <h3
              className="font-display mt-1.5 text-[22px] font-semibold tracking-[-0.02em]"
              style={{ color: "var(--sx-ink)" }}
            >
              Laps-Only Session
            </h3>
            <p className="mt-1.5 max-w-xl text-[13px]" style={{ color: "var(--sx-ink-2)" }}>
              LiveTime sector loops are published for standard 2025+ Main Events (excluding Triple Crown motos, heats/LCQs, 2025 Tampa 450, and 2026 SLC 250). Full lap times and running order remain available below and in Race Replay.
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToReplay}
            className="sx-btn-primary inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
          >
            <span>Open Race Replay</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {topPace.length > 0 ? (
          <div className="mt-6">
            <div className="sx-kicker mb-3">Best-Lap Pace Leaders (Fallback)</div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {topPace.map((r, i) => {
                const deltaMs = fastestMs > 0 && r.best_lap_ms ? r.best_lap_ms - fastestMs : 0;
                return (
                  <button
                    key={r.rider_id}
                    type="button"
                    onClick={() => onInspectRider(r.rider_id)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-[16px] px-3.5 py-3 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
                    style={{ background: "var(--sx-well)" }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="tabular-nums w-4 text-[11.5px] font-semibold"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        {i + 1}
                      </span>
                      <RiderAvatar
                        riderId={r.rider_id}
                        riderName={r.rider_name}
                        number={r.bike_number || r.position}
                        oem={r.oem}
                        division={session?.championship_division}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                          {r.rider_name}
                        </div>
                        <div className="text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                          P{r.position} finish · {r.oem}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono-tab text-[12px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                        {formatMs(r.best_lap_ms)}
                      </div>
                      <div className="font-mono-tab text-[10px]" style={{ color: "var(--sx-ink-3)" }}>
                        {deltaMs === 0 ? "FASTEST" : `+${(deltaMs / 1000).toFixed(3)}s`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const clampedActive = Math.min(Math.max(1, activeSector), breakdowns.length);
  const shownIdx = hoveredSector ?? clampedActive;
  const activeData = breakdowns[shownIdx - 1] ?? breakdowns[0];
  const isDaytona =
    canonicalCityKey(event?.city_state || event?.venue || event?.event_name) === "daytona" &&
    (segLabels.length === 7 || segLabels.length === 8);
  const venueName = event?.city_state || event?.event_name.replace(/^\d{4}\s+/, "") || "Track";
  const zoneSubtitle = isDaytona
    ? getDaytonaZoneName(segLabels.length, activeData.segmentIndex)
    : `${venueName} · Loop ${activeData.segmentIndex} of ${segLabels.length}`;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.18fr_0.92fr]">
      {/* Interactive Track SVG Card */}
      <section className="sx-card p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="sx-kicker">
              {isDaytona
                ? `Daytona Stylized Layout · ${segLabels.length} Sectors (Not GPS)`
                : `${venueName} · ${segLabels.length} Timing Loops (Linear Timeline)`}
            </div>
            <h3
              className="font-display mt-1 text-[20px] font-semibold tracking-[-0.02em]"
              style={{ color: "var(--sx-ink)" }}
            >
              {isDaytona ? "Click or Hover Any Sector" : "Interactive Sector Timeline"}
            </h3>
          </div>
          <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
            {cleanLapsOnly ? "Clean laps avg" : "All laps avg"}
          </span>
        </div>

        {isDaytona ? (
          <>
            <DaytonaTrackSvg
              segCount={segLabels.length === 7 ? 7 : 8}
              activeSector={clampedActive}
              hoveredSector={hoveredSector}
              onHoverSector={setHoveredSector}
              onSelectSector={setActiveSector}
            />
            {/* Quick accessible sector pills for Daytona SVG */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {breakdowns.map((b) => {
                const isSel = b.segmentIndex === clampedActive;
                const isLit = b.segmentIndex === shownIdx;
                return (
                  <button
                    key={b.label}
                    type="button"
                    onMouseEnter={() => setHoveredSector(b.segmentIndex)}
                    onMouseLeave={() => setHoveredSector(null)}
                    onClick={() => setActiveSector(b.segmentIndex)}
                    aria-pressed={isSel}
                    className="font-mono-tab cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors"
                    style={{
                      background: isSel
                        ? "var(--sx-pill-active-bg)"
                        : isLit
                          ? "var(--sx-surface-hover)"
                          : "var(--sx-well)",
                      color: isSel ? "var(--sx-pill-active-ink)" : "var(--sx-ink)",
                    }}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <GenericSectorTrackSvg
            breakdowns={breakdowns}
            venueName={venueName}
            activeSector={clampedActive}
            hoveredSector={hoveredSector}
            onHoverSector={setHoveredSector}
            onSelectSector={setActiveSector}
          />
        )}
      </section>

      {/* Breakdown Inspector Panel */}
      <section className="sx-card space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="sx-kicker">Sector Breakdown</div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <h3
                className="font-display text-[32px] font-bold leading-none tracking-[-0.015em]"
                style={{ color: "var(--sx-ink)" }}
              >
                {activeData.label}
              </h3>
              <span className="text-[13px] font-medium" style={{ color: "var(--sx-ink-2)" }}>
                {zoneSubtitle}
              </span>
            </div>
          </div>
          <span
            className="font-mono-tab shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
            style={{ background: "var(--sx-well)", color: "var(--sx-ink-3)" }}
          >
            Spread {formatSegShort(activeData.spreadMs)}
          </span>
        </div>

        {/* Single Fastest Split Callout */}
        {activeData.fastestSingle ? (
          <button
            type="button"
            onClick={() => onInspectRider(activeData.fastestSingle!.riderId)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[18px] p-4 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
            style={{ background: "var(--sx-well)" }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <RiderAvatar
                riderId={activeData.fastestSingle.riderId}
                riderName={activeData.fastestSingle.riderName}
                number={activeData.fastestSingle.bikeNumber}
                oem={activeData.fastestSingle.oem}
                division={session?.championship_division}
                size="sm"
              />
              <div className="min-w-0">
                <div className="sx-kicker">Fastest Single Split</div>
                <div className="truncate text-[14px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                  {activeData.fastestSingle.riderName}
                </div>
                <div className="tabular-nums text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  {activeData.fastestSingle.oem} · Lap {activeData.fastestSingle.lapNumber}
                </div>
              </div>
            </div>
            <div
              className="font-mono-tab shrink-0 text-[22px] font-bold tracking-[-0.02em]"
              style={{ color: "var(--sx-ink)" }}
            >
              {formatSegShort(activeData.fastestSingle.ms)}
            </div>
          </button>
        ) : null}

        {/* Top Average Splits */}
        <div>
          <div className="mb-2.5 flex items-baseline justify-between">
            <span className="sx-kicker">Fastest Averages</span>
            <span className="text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              Click rider to inspect
            </span>
          </div>
          <div className="space-y-1.5">
            {activeData.topRiders.map((r, idx) => (
              <button
                key={r.riderId}
                type="button"
                onClick={() => onInspectRider(r.riderId)}
                className="block w-full cursor-pointer rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--sx-surface-wash)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="tabular-nums w-4 text-center text-[11.5px] font-semibold"
                      style={{ color: idx === 0 ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                    >
                      {idx + 1}
                    </span>
                    <RiderAvatar
                      riderId={r.riderId}
                      riderName={r.riderName}
                      number={r.bikeNumber}
                      oem={r.oem}
                      division={session?.championship_division}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                        {r.riderName}
                      </div>
                      <div className="tabular-nums text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                        {r.oem} · {r.samples} laps · Best {formatSegShort(r.bestMs)}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono-tab text-[13px] font-semibold" style={{ color: "var(--sx-ink)" }}>
                      {formatSegShort(r.avgMs)}
                    </div>
                    <div className="font-mono-tab text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
                      {idx === 0 ? "LEAD" : `+${(r.deltaMs / 1000).toFixed(3)}s`}
                    </div>
                  </div>
                </div>
                <div
                  className="mt-2 h-[3px] w-full overflow-hidden rounded-full"
                  style={{ background: "var(--sx-divider-soft)" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round(r.ratio * 100)}%`,
                      background: idx === 0 ? "var(--sx-ink)" : oemColorVar(r.oem),
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* OEM Sector Pace Chips */}
        {activeData.oemRanking.length > 0 ? (
          <div>
            <div className="sx-kicker mb-2">OEM Pace in {activeData.label}</div>
            <div className="flex flex-wrap gap-2">
              {activeData.oemRanking.map((o, i) => (
                <div
                  key={o.oem}
                  className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px]"
                  style={{ background: "var(--sx-well)" }}
                >
                  <OemBadge oem={o.oem} />
                  <span
                    className="font-mono-tab font-semibold"
                    style={{ color: i === 0 ? "var(--sx-ink)" : "var(--sx-ink-2)" }}
                  >
                    {i === 0 ? "LEAD" : `+${(o.deltaMs / 1000).toFixed(2)}s`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
