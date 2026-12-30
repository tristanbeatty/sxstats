import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";

import type { EventTelemetryBundle, ResultRow, SessionRow } from "../../data/types";
import { buildReplayTimeline } from "../../domain/replay";
import { formatGapMs, formatMs } from "../../domain/timing";
import { RiderAvatar } from "../identity/RiderAvatar";
import { oemColorVar } from "../overview/overviewUtils";

const SPEEDS = [0.5, 1, 2, 4] as const;
const ROW_SPRING = { type: "spring" as const, stiffness: 330, damping: 32, mass: 0.72 };
const SPEED_SPRING = { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.7 };

export function RaceReplayView({
  session,
  results,
  telemetry,
  eventId,
  onInspectRider,
}: {
  session: SessionRow | null;
  results: ResultRow[];
  telemetry: EventTelemetryBundle | null;
  eventId: string;
  onInspectRider: (riderId: string) => void;
}) {
  const sessTel = session && telemetry?.event_id === eventId
    ? telemetry.sessions[session.session_id]
    : undefined;

  const timeline = useMemo(
    () =>
      sessTel
        ? buildReplayTimeline(sessTel.laps, sessTel.lap_chart, results)
        : null,
    [sessTel, results],
  );

  const [lapIdx, setLapIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  // Reset to L1 whenever session changes
  useEffect(() => {
    setLapIdx(0);
    setPlaying(false);
  }, [session?.session_id]);

  // Playback timer
  useEffect(() => {
    if (!playing || !timeline || timeline.frames.length === 0) return;
    const msPerLap = Math.round(1600 / speed);
    const id = window.setInterval(() => {
      setLapIdx((cur) => {
        if (cur >= timeline.frames.length - 1) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, msPerLap);
    return () => window.clearInterval(id);
  }, [playing, speed, timeline]);

  // Keyboard shortcuts (Space = Play/Pause, Arrows = Prev/Next lap)
  useEffect(() => {
    if (!timeline || timeline.frames.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea" || tag === "button") return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => {
          if (!p && lapIdx >= timeline.frames.length - 1) {
            setLapIdx(0);
          }
          return !p;
        });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPlaying(false);
        setLapIdx((c) => Math.min(timeline.frames.length - 1, c + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPlaying(false);
        setLapIdx((c) => Math.max(0, c - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [timeline, lapIdx]);

  if (!timeline || !timeline.frames.length) {
    return (
      <div className="sx-card px-6 py-12 text-center">
        <div className="font-display text-[18px] font-semibold" style={{ color: "var(--sx-ink)" }}>
          No lap replay data for this session
        </div>
        <p className="mx-auto mt-1.5 max-w-md text-[13px]" style={{ color: "var(--sx-ink-2)" }}>
          Choose a Main Event, Triple Crown moto, Heat, or LCQ with recorded lap timing.
        </p>
      </div>
    );
  }

  const safeIdx = Math.min(lapIdx, timeline.frames.length - 1);
  const frame = timeline.frames[safeIdx];
  const atEnd = safeIdx >= timeline.frames.length - 1;

  return (
    <div className="space-y-5">
      {/* Broadcast Control Bar */}
      <section className="sx-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Transport controls + live lap/clock */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (atEnd && !playing) setLapIdx(0);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? "Pause replay" : "Play replay"}
              className="sx-btn-primary inline-flex h-10 w-10 cursor-pointer items-center justify-center"
            >
              {playing ? (
                <Pause className="h-4 w-4" strokeWidth={2.2} />
              ) : (
                <Play className="ml-0.5 h-4 w-4" strokeWidth={2.2} />
              )}
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setLapIdx((c) => Math.max(0, c - 1));
                }}
                disabled={safeIdx === 0}
                aria-label="Previous lap"
                className="sx-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setLapIdx((c) => Math.min(timeline.frames.length - 1, c + 1));
                }}
                disabled={atEnd}
                aria-label="Next lap"
                className="sx-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setLapIdx(0);
                }}
                aria-label="Restart replay"
                className="sx-btn-ghost flex h-8 w-8 cursor-pointer items-center justify-center"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="ml-1 flex items-baseline gap-3">
              <div>
                <div className="sx-kicker">Lap</div>
                <div
                  className="font-display tabular-nums text-[28px] font-bold leading-none tracking-[-0.01em]"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {String(frame.lapNumber).padStart(2, "0")}
                  <span className="text-[18px] font-medium" style={{ color: "var(--sx-ink-3)" }}>
                    {" / "}{String(timeline.totalLaps).padStart(2, "0")}
                  </span>
                </div>
              </div>
              <div>
                <div className="sx-kicker">Elapsed</div>
                <div
                  className="font-mono-tab text-[17px] font-semibold leading-none"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {formatMs(frame.leaderElapsedMs)}
                </div>
              </div>
            </div>
          </div>

          {/* Speed capsule */}
          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] sm:inline" style={{ color: "var(--sx-ink-3)" }}>
              Space · Arrows
            </span>
            <div
              role="group"
              aria-label="Replay speed"
              className="inline-flex items-center rounded-full p-1"
              style={{ background: "var(--sx-well)" }}
            >
              {SPEEDS.map((sp) => {
                const active = sp === speed;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    aria-pressed={active}
                    className="font-mono-tab relative cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                    }}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sx-replay-speed-pill"
                        transition={SPEED_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full"
                        style={{ background: "var(--sx-pill-active-bg)" }}
                      />
                    ) : null}
                    <span className="relative z-10">{sp}×</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Minimal Lap Scrubber with Lead-Change Tick Marks */}
        <div className="mt-5">
          <div className="relative">
            <input
              type="range"
              aria-label="Lap scrubber"
              min={0}
              max={timeline.frames.length - 1}
              value={safeIdx}
              onChange={(e) => {
                setPlaying(false);
                setLapIdx(Number(e.target.value));
              }}
              className="sx-slider relative z-10"
            />
            {/* Lead-change marker ticks directly under the track */}
            <div className="pointer-events-none relative mt-2 h-3">
              {timeline.frames.map((f, i) => {
                const pct =
                  timeline.frames.length > 1
                    ? (i / (timeline.frames.length - 1)) * 100
                    : 0;
                const isLead = f.isLeadChange;
                if (!isLead && i !== 0 && i !== timeline.frames.length - 1) return null;
                return (
                  <span
                    key={f.lapNumber}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                  >
                    {isLead ? (
                      <span
                        className="h-2 w-[2.5px] rounded-full"
                        style={{ background: "var(--sx-amber)" }}
                        title={`Lead change on Lap ${f.lapNumber}`}
                      />
                    ) : (
                      <span
                        className="font-mono-tab text-[9.5px] font-medium"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        L{f.lapNumber}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
          {timeline.leadChangeLaps.length > 0 ? (
            <div className="mt-1 flex items-center justify-end gap-2 text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-[2.5px] rounded-full" style={{ background: "var(--sx-amber)" }} />
                Lead change ({timeline.leadChangeLaps.map((l) => `L${l}`).join(", ")})
              </span>
            </div>
          ) : null}
        </div>

        {/* Compact Race Story Ticker */}
        <div className="mt-3 min-h-[28px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={frame.lapNumber}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="flex flex-wrap items-center gap-2"
            >
              {frame.stories.length > 0 ? (
                frame.stories.map((st, idx) => (
                  <button
                    key={`${st.kind}-${st.riderId}-${idx}`}
                    type="button"
                    onClick={() => onInspectRider(st.riderId)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1 text-[11.5px] transition-opacity hover:opacity-85"
                    style={{
                      background:
                        st.kind === "lead_change"
                          ? "var(--sx-amber-bg)"
                          : st.kind === "fastest_lap"
                            ? "var(--sx-accent-bg)"
                            : "var(--sx-well)",
                      color:
                        st.kind === "lead_change"
                          ? "var(--sx-amber)"
                          : st.kind === "fastest_lap"
                            ? "var(--sx-accent)"
                            : "var(--sx-ink)",
                    }}
                  >
                    <span className="font-mono-tab text-[10px] font-bold uppercase tracking-[0.06em]">
                      {st.label}
                    </span>
                    <span className="font-medium">{st.detail}</span>
                  </button>
                ))
              ) : (
                <span className="text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                  Lap {frame.lapNumber} running order · {frame.rows[0]?.riderName ?? "—"} leads
                </span>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* Animated Timing Tower */}
      <section className="sx-card overflow-hidden">
        <div
          className="grid grid-cols-[34px_34px_minmax(0,1fr)_82px_74px] items-center gap-2 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] sm:grid-cols-[40px_42px_minmax(0,1fr)_88px_82px_88px]"
          style={{
            background: "var(--sx-well)",
            color: "var(--sx-ink-3)",
            borderBottom: "1px solid var(--sx-divider-soft)",
          }}
        >
          <span>Pos</span>
          <span className="text-center">Δ</span>
          <span>Rider</span>
          <span className="text-right">Gap</span>
          <span className="hidden text-right sm:block">Int</span>
          <span className="text-right">Last Lap</span>
        </div>

        <div className="divide-y" style={{ borderColor: "var(--sx-divider-soft)" }}>
          {frame.rows.map((r) => (
            <motion.button
              key={r.riderId}
              layout="position"
              transition={ROW_SPRING}
              type="button"
              onClick={() => onInspectRider(r.riderId)}
              className="grid w-full cursor-pointer grid-cols-[34px_34px_minmax(0,1fr)_82px_74px] items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[var(--sx-surface-wash)] sm:grid-cols-[40px_42px_minmax(0,1fr)_88px_82px_88px]"
              style={{ borderColor: "var(--sx-divider-soft)" }}
            >
              {/* Live position */}
              <span
                className="font-display tabular-nums text-[20px] font-bold leading-none"
                style={{ color: r.position === 1 ? "var(--sx-ink)" : "var(--sx-ink-2)" }}
              >
                {String(r.position).padStart(2, "0")}
              </span>

              {/* Position change */}
              <span
                className="font-mono-tab text-center text-[11px] font-semibold"
                style={{
                  color:
                    r.posChange > 0
                      ? "var(--sx-green)"
                      : r.posChange < 0
                        ? "var(--sx-red)"
                        : "var(--sx-ink-3)",
                }}
              >
                {r.posChange > 0 ? `+${r.posChange}` : r.posChange < 0 ? String(r.posChange) : "—"}
              </span>

              {/* Rider identity */}
              <div className="flex min-w-0 items-center gap-2.5">
                <RiderAvatar
                  riderId={r.riderId}
                  riderName={r.riderName}
                  number={r.bikeNumber}
                  oem={r.oem}
                  division={session?.championship_division}
                  size="xs"
                />
                <span
                  aria-hidden="true"
                  className="hidden h-5 w-[2.5px] shrink-0 rounded-full sm:block"
                  style={{ background: oemColorVar(r.oem) }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="truncate text-[13.5px] font-semibold"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {r.riderName}
                    </span>
                    {r.isHoleshot ? (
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
                    {r.isFastestLapOfRace ? (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-[0.06em]"
                        style={{
                          background: "var(--sx-accent-bg)",
                          color: "var(--sx-accent)",
                        }}
                      >
                        FL
                      </span>
                    ) : null}
                  </div>
                  <div className="hidden truncate text-[10.5px] sm:block" style={{ color: "var(--sx-ink-3)" }}>
                    {r.oem}{r.team ? ` · ${r.team}` : ""}
                  </div>
                </div>
              </div>

              {/* Gap to leader */}
              <span
                className="font-mono-tab text-right text-[12px] font-semibold"
                style={{ color: r.position === 1 ? "var(--sx-ink)" : "var(--sx-ink-2)" }}
              >
                {r.position === 1 ? "LEADER" : formatGapMs(r.gapToLeaderMs)}
              </span>

              {/* Interval */}
              <span
                className="font-mono-tab hidden text-right text-[11.5px] sm:block"
                style={{ color: "var(--sx-ink-3)" }}
              >
                {r.position === 1 ? "—" : formatGapMs(r.intervalMs)}
              </span>

              {/* Last lap */}
              <span
                className="font-mono-tab text-right text-[12px]"
                style={{
                  color: r.isFastestLapOfRace ? "var(--sx-accent)" : "var(--sx-ink)",
                  fontWeight: r.isFastestLapOfRace ? 700 : 500,
                }}
              >
                {formatMs(r.lapTimeMs)}
              </span>
            </motion.button>
          ))}
        </div>

        {/* Retired / DNF strip */}
        {frame.retiredRiders.length > 0 ? (
          <div
            className="flex flex-wrap items-center gap-2 px-4 py-3 text-[11px]"
            style={{
              background: "var(--sx-well)",
              borderTop: "1px solid var(--sx-divider-soft)",
              color: "var(--sx-ink-3)",
            }}
          >
            <span className="sx-kicker mr-1">Out</span>
            {frame.retiredRiders.map((rr) => (
              <button
                key={rr.riderId}
                type="button"
                onClick={() => onInspectRider(rr.riderId)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-opacity hover:opacity-80"
                style={{ background: "var(--sx-surface)", color: "var(--sx-ink-2)" }}
              >
                <span className="font-mono-tab font-semibold">#{rr.bikeNumber}</span>
                <span>{rr.riderName.split(" ").pop()}</span>
                <span className="opacity-65">L{rr.lastLap}</span>
              </button>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
