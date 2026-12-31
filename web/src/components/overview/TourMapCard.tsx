import { memo, useMemo } from "react";
import { geoAlbersUsa, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import usAtlas from "us-atlas/states-albers-10m.json";
import { ArrowUpRight } from "lucide-react";

import { resolveStadium, type StadiumInfo } from "../../data/stadiums";
import type { Division, EventRow, ResultRow, SessionRow } from "../../data/types";
import {
  findPointsPayingSession,
  formatDateEditorial,
  formatFormatTag,
  oemColorVar,
  shortLastName,
} from "./overviewUtils";

// Tight contiguous-48 viewport inside us-atlas's 975x610 Albers USA space
const MAP_VIEWBOX = "38 14 912 560";
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const preProjectedPath = geoPath();

const statePaths: { id: string; d: string }[] = (() => {
  const topo = usAtlas as unknown as Topology<{ states: GeometryCollection }>;
  const fc = feature(topo, topo.objects.states);
  // Omit non-contiguous territories/Alaska/Hawaii for tighter Supercross tour framing
  const EXCLUDE_FIPS = new Set(["02", "15", "60", "66", "69", "72", "78"]);
  return fc.features
    .filter((f) => !EXCLUDE_FIPS.has(String(f.id ?? "").padStart(2, "0")))
    .map((f, idx) => ({
      id: String(f.id ?? idx),
      d: preProjectedPath(f) ?? "",
    }))
    .filter((p) => p.d.length > 0);
})();

interface ProjectedStop {
  stadium: StadiumInfo;
  x: number;
  y: number;
  events: EventRow[];
}

export const TourMapCard = memo(function TourMapCard({
  season,
  division,
  events,
  sessions,
  results,
  selectedEventId,
  hoveredEventId,
  onHoverEvent,
  onSelectEvent,
  onInspectRound,
}: {
  season: number;
  division: Division;
  events: EventRow[];
  sessions: SessionRow[];
  results: ResultRow[];
  selectedEventId: string | null;
  hoveredEventId: string | null;
  onHoverEvent: (eventId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
  onInspectRound: (eventId: string) => void;
}) {
  const sorted = useMemo(
    () => [...events].sort((a, b) => a.round_number - b.round_number),
    [events],
  );

  // Project every round and group repeat venues (e.g., Anaheim 1 + Anaheim 2 at Angel Stadium)
  const { stops, routePath, winnerByEvent, unmapped } = useMemo(() => {
    const grouped = new Map<string, ProjectedStop>();
    const routePts: [number, number][] = [];
    const winners = new Map<string, ResultRow>();
    const missing: string[] = [];

    for (const ev of sorted) {
      const st = resolveStadium(ev.city_state || ev.venue || ev.event_name);
      if (!st) {
        missing.push(ev.city_state || ev.event_name);
        continue;
      }
      const proj = projection([st.lon, st.lat]);
      if (!proj) {
        missing.push(ev.city_state || ev.event_name);
        continue;
      }
      routePts.push([proj[0], proj[1]]);
      const existing = grouped.get(st.key);
      if (existing) {
        existing.events.push(ev);
      } else {
        grouped.set(st.key, {
          stadium: st,
          x: proj[0],
          y: proj[1],
          events: [ev],
        });
      }

      const { session } = findPointsPayingSession(ev.event_id, division, sessions);
      if (session) {
        const win = results.find(
          (r) => r.session_id === session.session_id && r.position === 1,
        );
        if (win) winners.set(ev.event_id, win);
      }
    }

    // Smooth curved route path connecting R1 -> R17 sequentially
    let d = "";
    for (let i = 0; i < routePts.length; i++) {
      const [x, y] = routePts[i];
      if (i === 0) {
        d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      } else {
        const [px, py] = routePts[i - 1];
        const mx = (px + x) / 2;
        const my = (py + y) / 2 - Math.min(26, Math.hypot(x - px, y - py) * 0.08);
        d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    }

    return {
      stops: Array.from(grouped.values()),
      routePath: d,
      winnerByEvent: winners,
      unmapped: missing,
    };
  }, [sorted, division, sessions, results]);

  const activeEventId = hoveredEventId ?? selectedEventId;
  const activeEvent = sorted.find((e) => e.event_id === activeEventId) ?? sorted[sorted.length - 1] ?? null;
  const activeStadium = activeEvent
    ? resolveStadium(activeEvent.city_state || activeEvent.venue || activeEvent.event_name)
    : null;
  const activeWinner = activeEvent ? winnerByEvent.get(activeEvent.event_id) : undefined;
  const matchingCount = activeEvent && activeStadium
    ? stops.find((s) => s.stadium.key === activeStadium.key)?.events.length ?? 1
    : 1;

  return (
    <div className="sx-card select-none p-4 sm:p-5" onMouseLeave={() => onHoverEvent(null)}>
      <svg
        viewBox={MAP_VIEWBOX}
        className="h-[340px] w-full overflow-visible sm:h-[380px] lg:h-[420px]"
        role="img"
        aria-label={`${season} AMA Supercross ${sorted.length}-round US tour map`}
      >
        {/* Contiguous US state geometry (pre-projected Albers USA) */}
        <g>
          {statePaths.map((s) => (
            <path
              key={s.id}
              d={s.d}
              style={{
                fill: "var(--sx-map-land)",
                stroke: "var(--sx-map-land-stroke)",
              }}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Sequential tour route polyline (R1 -> R17) */}
        {routePath ? (
          <path
            d={routePath}
            fill="none"
            style={{ stroke: "var(--sx-map-route)" }}
            strokeWidth="1.6"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
        ) : null}

        {/* Interactive stadium pins */}
        {stops.map((stop) => {
          const isSelected = stop.events.some((e) => e.event_id === selectedEventId);
          const isHovered = stop.events.some((e) => e.event_id === hoveredEventId);
          const primaryEvent =
            stop.events.find((e) => e.event_id === activeEventId) ?? stop.events[0];
          const isRepeat = stop.events.length > 1;
          const winner = winnerByEvent.get(primaryEvent.event_id);
          const label = isRepeat
            ? stop.events.map((e) => `R${e.round_number}`).join("·")
            : `R${primaryEvent.round_number}`;
          const radius = isSelected || isHovered ? 17 : isRepeat ? 14.5 : 12.5;

          return (
            <g
              key={stop.stadium.key}
              transform={`translate(${stop.x}, ${stop.y})`}
              className="cursor-pointer"
              onMouseEnter={() => onHoverEvent(primaryEvent.event_id)}
              onClick={() => onSelectEvent(primaryEvent.event_id)}
              role="button"
              tabIndex={0}
              aria-label={`${stop.stadium.cityLabel} (${label})`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectEvent(primaryEvent.event_id);
                }
              }}
            >
              {/* Soft selection halo */}
              {(isSelected || isHovered) && (
                <circle
                  r={radius + 6.5}
                  style={{
                    fill: "none",
                    stroke: isSelected ? "var(--sx-map-route-active)" : "var(--sx-map-pin-ring)",
                  }}
                  strokeWidth="1.6"
                  opacity={isSelected ? 0.52 : 0.7}
                />
              )}

              {/* Split ring badge for repeat venues (e.g., Anaheim 1 + 2) */}
              {isRepeat && !isSelected && !isHovered && (
                <circle
                  r={radius + 3}
                  style={{
                    fill: "none",
                    stroke: "var(--sx-map-pin-ring)",
                  }}
                  strokeWidth="1"
                  strokeDasharray="3 2.5"
                />
              )}

              {/* Pin circle */}
              <circle
                r={radius}
                style={{
                  fill: isSelected ? "var(--sx-pill-active-bg)" : "var(--sx-map-pin-bg)",
                  stroke:
                    isSelected
                      ? "var(--sx-pill-active-bg)"
                      : winner
                        ? oemColorVar(winner.oem)
                        : "var(--sx-map-pin-ring)",
                }}
                strokeWidth={isSelected ? "1.5" : "2"}
              />

              {/* Compact round number label inside enlarged, legible pin */}
              <text
                y="4.2"
                textAnchor="middle"
                fontSize={isSelected || isHovered ? "12.5" : isRepeat ? "10" : "11.5"}
                fontWeight="700"
                className="tabular-nums"
                style={{
                  fill: isSelected ? "var(--sx-pill-active-ink)" : "var(--sx-map-pin-ink)",
                }}
              >
                {isRepeat ? `${stop.events.length}x` : primaryEvent.round_number}
              </text>
              {/* Crisp floating city code tag on active/hovered pin (sized for ~0.65x SVG scale) */}
              {isSelected || isHovered ? (
                <g transform={`translate(0, ${-radius - 18})`}>
                  <rect
                    x="-32"
                    y="-15"
                    width="64"
                    height="24"
                    rx="12"
                    style={{
                      fill: "var(--sx-tooltip-bg)",
                    }}
                  />
                  <text
                    y="1.5"
                    textAnchor="middle"
                    fontSize="13.5"
                    fontWeight="700"
                    letterSpacing="0.06em"
                    style={{
                      fill: "var(--sx-tooltip-ink)",
                      fontFamily: "var(--sx-font)",
                    }}
                  >
                    {stop.stadium.shortCode}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* Bottom compact tour preview bar (adapts cleanly to Light & Dark modes) */}
      {activeEvent ? (
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5"
          style={{
            background: "var(--sx-well)",
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="tabular-nums flex h-8 shrink-0 items-center justify-center rounded-[10px] px-2.5 text-[11.5px] font-bold"
              style={{
                background: "var(--sx-pill-active-bg)",
                color: "var(--sx-pill-active-ink)",
              }}
            >
              R{String(activeEvent.round_number).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="truncate text-[13px] font-semibold"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {activeStadium?.stadium ?? activeEvent.city_state}
                </span>
                <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                  {activeStadium ? `${activeStadium.cityLabel}, ${activeStadium.state}` : activeEvent.event_name}
                  {matchingCount > 1 ? ` · ${matchingCount} stops` : ""}
                </span>
              </div>
              <div
                className="tabular-nums flex flex-wrap items-center gap-x-2 text-[11px]"
                style={{ color: "var(--sx-ink-3)" }}
              >
                <span>{formatDateEditorial(activeEvent.event_date)}</span>
                <span>·</span>
                <span>{formatFormatTag(activeEvent.format_type)}</span>
                {activeStadium ? (
                  <>
                    <span>·</span>
                    <span>{activeStadium.roofHint}</span>
                  </>
                ) : null}
                {activeWinner ? (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-semibold" style={{ color: "var(--sx-ink-2)" }}>
                      <span
                        className="h-2 w-[2px] rounded-full"
                        style={{ background: oemColorVar(activeWinner.oem) }}
                      />
                      {shortLastName(activeWinner.rider_name)}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onInspectRound(activeEvent.event_id)}
            className="sx-btn-ghost inline-flex shrink-0 cursor-pointer items-center gap-1 px-3 py-1.5 text-[11.5px] font-semibold"
            style={{ color: "var(--sx-ink-2)" }}
          >
            <span>Inspect</span>
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      ) : null}

      {unmapped.length > 0 ? (
        <div className="mt-1 px-1 text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
          Unmapped venues: {unmapped.join(", ")}
        </div>
      ) : null}
    </div>
  );
});
