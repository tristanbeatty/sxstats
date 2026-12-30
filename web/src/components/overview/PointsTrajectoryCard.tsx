import { memo, useCallback, useId, useMemo } from "react";

import type { Division, StandingsRow } from "../../data/types";
import {
  buildMonotoneSplinePath,
  oemColorVar,
  shortLastName,
  type TrajectoryPoint,
} from "./overviewUtils";

const VB_W = 680;
const VB_H = 224;
const PAD_L = 16;
const PAD_R = 16;
const PAD_T = 22;
const PAD_B = 28;

export const PointsTrajectoryCard = memo(function PointsTrajectoryCard({
  season,
  division,
  leader,
  runnerUp,
  points,
  selectedEventId,
  hoveredEventId,
  hoveredRider,
  riderSeriesMap,
  onHoverEvent,
  onSelectEvent,
}: {
  season: number;
  division: Division;
  leader: StandingsRow | undefined;
  runnerUp: StandingsRow | undefined;
  points: TrajectoryPoint[];
  selectedEventId: string | null;
  hoveredEventId: string | null;
  hoveredRider: StandingsRow | null;
  riderSeriesMap: Map<string, (number | null)[]>;
  onHoverEvent: (eventId: string | null) => void;
  onSelectEvent: (eventId: string) => void;
}) {
  const gradId = useId().replace(/:/g, "");

  const isOverlayRider =
    Boolean(hoveredRider) &&
    hoveredRider?.rider_id !== leader?.rider_id &&
    hoveredRider?.rider_id !== runnerUp?.rider_id;
  const isLeaderHovered = Boolean(hoveredRider) && hoveredRider?.rider_id === leader?.rider_id;
  const isRunnerUpHovered = Boolean(hoveredRider) && hoveredRider?.rider_id === runnerUp?.rider_id;

  // Base geometry + P1/P2 splines computed ONLY when points change (never on hover!)
  const baseChart = useMemo(() => {
    if (!points.length) return null;
    const allVals: number[] = [];
    for (const p of points) {
      if (p.p1Points !== null) allVals.push(p.p1Points);
      if (p.p2Points !== null) allVals.push(p.p2Points);
    }
    const maxY = Math.max(25, ...allVals) * 1.06;
    const plotW = VB_W - PAD_L - PAD_R;
    const plotH = VB_H - PAD_T - PAD_B;
    const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;

    const toX = (i: number) => PAD_L + i * stepX;
    const toY = (val: number) => PAD_T + plotH - (val / maxY) * plotH;

    const p1Coords: { x: number; y: number }[] = [];
    const p2Coords: { x: number; y: number }[] = [];
    points.forEach((p, i) => {
      if (p.p1Points !== null) p1Coords.push({ x: toX(i), y: toY(p.p1Points) });
      if (p.p2Points !== null) p2Coords.push({ x: toX(i), y: toY(p.p2Points) });
    });

    const p1Path = buildMonotoneSplinePath(p1Coords);
    const p2Path = buildMonotoneSplinePath(p2Coords);
    const baseLineY = PAD_T + plotH;
    const p1Area =
      p1Coords.length >= 2
        ? `${p1Path} L ${p1Coords[p1Coords.length - 1].x.toFixed(2)} ${baseLineY.toFixed(2)} L ${p1Coords[0].x.toFixed(2)} ${baseLineY.toFixed(2)} Z`
        : "";

    return { plotW, baseLineY, stepX, toX, toY, p1Path, p2Path, p1Area };
  }, [points]);

  // Precompute all overlay spline paths once per season/division so hovering any rider is O(1)
  const overlayPaths = useMemo(() => {
    const out = new Map<string, string>();
    if (!baseChart) return out;
    for (const [rid, series] of riderSeriesMap.entries()) {
      const coords: { x: number; y: number }[] = [];
      series.forEach((v, i) => {
        if (v !== null && v !== undefined) {
          coords.push({ x: baseChart.toX(i), y: baseChart.toY(v) });
        }
      });
      out.set(rid, buildMonotoneSplinePath(coords));
    }
    return out;
  }, [baseChart, riderSeriesMap]);

  const idxFromClientX = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (!points.length || rect.width <= 0) return -1;
      const svgX = ((clientX - rect.left) / rect.width) * VB_W;
      const plotW = VB_W - PAD_L - PAD_R;
      const ratio = Math.max(0, Math.min(1, (svgX - PAD_L) / plotW));
      return Math.round(ratio * (points.length - 1));
    },
    [points.length],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const idx = idxFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
      const evId = points[idx]?.eventId;
      if (evId && evId !== hoveredEventId) {
        onHoverEvent(evId);
      }
    },
    [idxFromClientX, points, hoveredEventId, onHoverEvent],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const idx = idxFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
      const evId = points[idx]?.eventId;
      if (evId) onSelectEvent(evId);
    },
    [idxFromClientX, points, onSelectEvent],
  );

  if (!leader || !baseChart) return null;

  const selectedIdx = points.findIndex((p) => p.eventId === selectedEventId);
  const hoveredIdx = hoveredEventId ? points.findIndex((p) => p.eventId === hoveredEventId) : -1;
  const activeIdx = hoveredIdx >= 0 ? hoveredIdx : null;
  const displayIdx = activeIdx ?? (selectedIdx >= 0 ? selectedIdx : points.length - 1);
  const activePt = points[displayIdx];
  const overlaySeries = isOverlayRider && hoveredRider ? riderSeriesMap.get(hoveredRider.rider_id) : undefined;
  const overlayPath = isOverlayRider && hoveredRider ? overlayPaths.get(hoveredRider.rider_id) ?? "" : "";
  const activeOverlayPts = overlaySeries?.[displayIdx] ?? null;
  const gapPts = runnerUp ? leader.cumulative_points - runnerUp.cumulative_points : 0;

  const tooltipXPercent = activeIdx !== null ? (baseChart.toX(activeIdx) / VB_W) * 100 : 50;
  const clampedLeft = Math.max(20, Math.min(80, tooltipXPercent));
  const labelStride = points.length > 12 ? 3 : points.length > 8 ? 2 : 1;

  return (
    <section aria-label="Championship points trajectory" className="relative px-1 pb-1 pt-2">
      {/* Editorial metric header */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className="sx-hero-num"
              style={{ color: "var(--sx-ink)" }}
            >
              {leader.cumulative_points}
            </span>
            <span
              className="text-[12px] font-semibold uppercase tracking-[0.08em]"
              style={{ color: "var(--sx-ink-3)" }}
            >
              PTS
            </span>
            {runnerUp ? (
              <span
                className="tabular-nums inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
                style={{
                  background: "var(--sx-pill-active-bg)",
                  color: "var(--sx-pill-active-ink)",
                }}
              >
                +{gapPts} vs {shortLastName(runnerUp.rider_name)}
              </span>
            ) : null}
          </div>
        </div>

        {/* Inline comparison key */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-1 text-[12px]">
          <div
            className="flex items-center gap-2 transition-opacity duration-75"
            style={{ opacity: isOverlayRider || isRunnerUpHovered ? 0.45 : 1 }}
          >
            <span
              className="h-3.5 w-[2.5px] rounded-full"
              style={{ background: oemColorVar(leader.oem) }}
            />
            <span className="font-semibold" style={{ color: "var(--sx-ink)" }}>
              {leader.rider_name}
            </span>
            <span className="tabular-nums text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {leader.cumulative_points}
            </span>
          </div>
          {runnerUp ? (
            <div
              className="flex items-center gap-2 transition-opacity duration-75"
              style={{ opacity: isOverlayRider || isLeaderHovered ? 0.45 : 1 }}
            >
              <span
                className="h-[2px] w-4 rounded-full"
                style={{ borderTop: "2px dashed var(--sx-chart-p2)" }}
              />
              <span className="font-medium" style={{ color: "var(--sx-ink-2)" }}>
                {runnerUp.rider_name}
              </span>
              <span className="tabular-nums text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                {runnerUp.cumulative_points}
              </span>
            </div>
          ) : null}
          {isOverlayRider && hoveredRider ? (
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-[2.5px] rounded-full"
                style={{ background: oemColorVar(hoveredRider.oem) }}
              />
              <span className="font-semibold" style={{ color: "var(--sx-ink)" }}>
                {hoveredRider.rider_name}
              </span>
              <span className="tabular-nums text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                {hoveredRider.cumulative_points}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Continuous pointer-tracked SVG spline (zero discrete rect gaps, instant snap tooltip) */}
      <div
        className="relative cursor-pointer select-none"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => onHoverEvent(null)}
        onClick={handleClick}
      >
        {activeIdx !== null && activePt ? (
          <div
            className="pointer-events-none absolute top-0 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11.5px]"
            style={{
              left: `${clampedLeft}%`,
              background: "var(--sx-tooltip-bg)",
              color: "var(--sx-tooltip-ink)",
              boxShadow: "var(--sx-shadow-float)",
            }}
          >
            <span className="tabular-nums font-semibold">
              R{activePt.roundNumber} {activePt.cityShort}
            </span>
            <span className="mx-2 opacity-40">·</span>
            <span className="tabular-nums">
              {shortLastName(leader.rider_name)} {activePt.p1Points ?? "—"}
            </span>
            {runnerUp ? (
              <>
                <span className="mx-1.5 opacity-40">/</span>
                <span className="tabular-nums opacity-80">
                  {shortLastName(runnerUp.rider_name)} {activePt.p2Points ?? "—"}
                </span>
              </>
            ) : null}
            {isOverlayRider && hoveredRider ? (
              <>
                <span className="mx-1.5 opacity-40">·</span>
                <span className="tabular-nums font-semibold">
                  {shortLastName(hoveredRider.rider_name)} {activeOverlayPts ?? "—"}
                </span>
              </>
            ) : null}
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="h-[210px] w-full overflow-visible sm:h-[228px]"
          role="img"
          aria-label={`${season} ${division} points curve comparing ${leader.rider_name} and ${runnerUp?.rider_name ?? "the field"}`}
        >
          <defs>
            <linearGradient id={`sx-area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--sx-chart-leader-fill-top)" }} />
              <stop offset="100%" style={{ stopColor: "var(--sx-chart-leader-fill-bottom)" }} />
            </linearGradient>
          </defs>

          {baseChart.p1Area ? (
            <path
              d={baseChart.p1Area}
              fill={`url(#sx-area-${gradId})`}
              style={{ opacity: isOverlayRider || isRunnerUpHovered ? 0.35 : 1 }}
            />
          ) : null}

          {baseChart.p2Path ? (
            <path
              d={baseChart.p2Path}
              fill="none"
              style={{
                stroke: isRunnerUpHovered && runnerUp ? oemColorVar(runnerUp.oem) : "var(--sx-chart-p2)",
                opacity: isOverlayRider || isLeaderHovered ? 0.32 : 1,
              }}
              strokeWidth={isRunnerUpHovered ? "2.4" : "1.75"}
              strokeDasharray={isRunnerUpHovered ? undefined : "4.5 4.5"}
              strokeLinecap="round"
            />
          ) : null}

          {baseChart.p1Path ? (
            <path
              d={baseChart.p1Path}
              fill="none"
              style={{
                stroke: isLeaderHovered ? oemColorVar(leader.oem) : "var(--sx-chart-leader)",
                opacity: isOverlayRider || isRunnerUpHovered ? 0.36 : 1,
              }}
              strokeWidth={isLeaderHovered ? "2.8" : "2.4"}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {isOverlayRider && hoveredRider && overlayPath ? (
            <path
              d={overlayPath}
              fill="none"
              style={{ stroke: oemColorVar(hoveredRider.oem) }}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {activePt ? (
            <g>
              <line
                x1={baseChart.toX(displayIdx)}
                x2={baseChart.toX(displayIdx)}
                y1={PAD_T + 8}
                y2={baseChart.baseLineY}
                style={{ stroke: "var(--sx-chart-guide)" }}
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              {activePt.p2Points !== null ? (
                <circle
                  cx={baseChart.toX(displayIdx)}
                  cy={baseChart.toY(activePt.p2Points)}
                  r={isRunnerUpHovered ? "5" : "4"}
                  style={{
                    fill: "var(--sx-canvas)",
                    stroke: isRunnerUpHovered && runnerUp ? oemColorVar(runnerUp.oem) : "var(--sx-chart-p2)",
                    opacity: isOverlayRider ? 0.4 : 1,
                  }}
                  strokeWidth="2"
                />
              ) : null}
              {activePt.p1Points !== null ? (
                <circle
                  cx={baseChart.toX(displayIdx)}
                  cy={baseChart.toY(activePt.p1Points)}
                  r="5"
                  style={{
                    fill: isLeaderHovered ? oemColorVar(leader.oem) : "var(--sx-chart-leader)",
                    stroke: "var(--sx-canvas)",
                    opacity: isOverlayRider ? 0.4 : 1,
                  }}
                  strokeWidth="2.2"
                />
              ) : null}
              {isOverlayRider && hoveredRider && activeOverlayPts !== null ? (
                <circle
                  cx={baseChart.toX(displayIdx)}
                  cy={baseChart.toY(activeOverlayPts)}
                  r="5"
                  style={{
                    fill: oemColorVar(hoveredRider.oem),
                    stroke: "var(--sx-canvas)",
                  }}
                  strokeWidth="2.2"
                />
              ) : null}
            </g>
          ) : null}

          {points.map((pt, i) => {
            const showLabel =
              i === 0 || i === points.length - 1 || i % labelStride === 0 || i === displayIdx;
            if (!showLabel) return null;
            const isHighlighted = i === displayIdx;
            return (
              <text
                key={pt.roundNumber}
                x={baseChart.toX(i)}
                y={VB_H - 6}
                textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                fontSize="10"
                fontWeight={isHighlighted ? "700" : "500"}
                className="tabular-nums"
                style={{
                  fill: isHighlighted ? "var(--sx-ink)" : "var(--sx-chart-axis)",
                }}
              >
                R{pt.roundNumber}
              </text>
            );
          })}
        </svg>
      </div>
    </section>
  );
});
