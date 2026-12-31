import { memo, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";

import {
  PRESEASON_ROSTER_2027,
  formatMoveBadge,
  type PreSeasonDivision,
  type PreSeasonRider,
} from "../../data/preseason2027";
import type { Division } from "../../data/types";
import { Pill } from "../Primitives";
import { OemBadge } from "../identity/OemBadge";
import { RiderAvatar } from "../identity/RiderAvatar";
import { oemColorVar } from "../overview/overviewUtils";

type DivFilter = "ALL" | PreSeasonDivision;

const DIV_PILLS: { id: DivFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "450SX", label: "450SX" },
  { id: "250SX-East", label: "250E" },
  { id: "250SX-West", label: "250W" },
  { id: "250SX-TBD", label: "250 TBD" },
];

export const PreSeasonRosterCard = memo(function PreSeasonRosterCard({
  initialDivision,
  compact = false,
  roster = PRESEASON_ROSTER_2027,
  title = "2027 Pre-Season Roster",
}: {
  initialDivision?: Division | "ALL";
  compact?: boolean;
  roster?: PreSeasonRider[];
  title?: string;
}) {
  const [divFilter, setDivFilter] = useState<DivFilter>(initialDivision ?? "ALL");
  const [oemFilter, setOemFilter] = useState<string>("ALL");
  const [teamFilter, setTeamFilter] = useState<string>("ALL");
  const [movesOnly, setMovesOnly] = useState(false);
  const [query, setQuery] = useState("");

  const oems = useMemo(
    () => ["ALL", ...Array.from(new Set(roster.map((r) => r.oem))).sort()],
    [roster],
  );
  const teams = useMemo(
    () => ["ALL", ...Array.from(new Set(roster.map((r) => r.team))).sort()],
    [roster],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter((r) => {
      if (divFilter !== "ALL") {
        // When viewing 250E or 250W, include riders explicitly assigned to that region
        if (r.division !== divFilter) return false;
      }
      if (oemFilter !== "ALL" && r.oem !== oemFilter) return false;
      if (teamFilter !== "ALL" && r.team !== teamFilter) return false;
      if (movesOnly && r.move_type === "stay") return false;
      if (q) {
        const hay = `${r.name} ${r.team} ${r.oem} ${r.number} ${r.previous_team ?? ""} ${r.previous_oem ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roster, divFilter, oemFilter, teamFilter, movesOnly, query]);

  return (
    <section className="sx-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="sx-kicker">Riders · Teams · Bikes</div>
          <h2
            className="font-display mt-0.5 text-[22px] font-bold tracking-[-0.015em]"
            style={{ color: "var(--sx-ink)" }}
          >
            {title}
          </h2>
        </div>
        <span className="font-mono-tab text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
          {filtered.length} / {roster.length} entries
        </span>
      </div>

      {/* Filters */}
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {DIV_PILLS.map((pill) => {
              const active = divFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setDivFilter(pill.id)}
                  className="cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{
                    background: active ? "var(--sx-pill-active-bg)" : "var(--sx-well)",
                    color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMovesOnly((v) => !v)}
            aria-pressed={movesOnly}
            className="cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold"
            style={{
              background: movesOnly ? "var(--sx-accent-bg)" : "var(--sx-well)",
              color: movesOnly ? "var(--sx-accent)" : "var(--sx-ink-2)",
            }}
          >
            Moves &amp; Step-Ups Only
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--sx-ink-3)" }}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rider, team, bike #..."
              className="sx-field w-full py-1.5 pl-8 pr-3 text-[12px]"
            />
          </div>
          <select
            value={oemFilter}
            onChange={(e) => setOemFilter(e.target.value)}
            className="sx-field px-3 py-1.5 text-[12px] font-medium"
            aria-label="Filter by manufacturer"
          >
            {oems.map((o) => (
              <option key={o} value={o}>
                {o === "ALL" ? "All OEMs" : o}
              </option>
            ))}
          </select>
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="sx-field max-w-[210px] px-3 py-1.5 text-[12px] font-medium"
            aria-label="Filter by team"
          >
            {teams.map((t) => (
              <option key={t} value={t}>
                {t === "ALL" ? "All Teams" : t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Roster rows */}
      {filtered.length === 0 ? (
        <div
          className="rounded-[16px] px-4 py-8 text-center text-[12.5px]"
          style={{ background: "var(--sx-well)", color: "var(--sx-ink-3)" }}
        >
          No 2027 pre-season riders match these filters.
        </div>
      ) : (
        <div className={compact ? "max-h-[680px] space-y-1.5 overflow-y-auto pr-1" : "grid gap-2.5 md:grid-cols-2"}>
          {filtered.map((rider) => {
            const moveLabel = formatMoveBadge(rider);
            const divTag =
              rider.division === "250SX-East"
                ? "250E"
                : rider.division === "250SX-West"
                  ? "250W"
                  : rider.division === "250SX-TBD"
                    ? "250 TBD"
                    : "450SX";
            return (
              <div
                key={rider.rider_id}
                className="relative flex items-start justify-between gap-3 overflow-hidden rounded-[15px] px-3.5 py-3"
                style={{ background: "var(--sx-well)" }}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full"
                  style={{ background: oemColorVar(rider.oem) }}
                />
                <div className="flex min-w-0 items-center gap-3 pl-1">
                  <RiderAvatar
                    riderId={rider.rider_id}
                    riderName={rider.name}
                    number={rider.number === "TBD" ? "?" : rider.number}
                    oem={rider.oem}
                    division={rider.division === "250SX-TBD" ? "250SX-East" : rider.division}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="truncate text-[13.5px] font-semibold"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rider.name}
                      </span>
                      <span
                        className="font-mono-tab rounded-full px-1.5 py-[1px] text-[9.5px] font-semibold"
                        style={{
                          background: "var(--sx-surface)",
                          color: "var(--sx-ink-2)",
                        }}
                      >
                        {divTag}
                      </span>
                    </div>
                    <div
                      className="mt-0.5 truncate text-[11.5px]"
                      style={{ color: "var(--sx-ink-2)" }}
                    >
                      {rider.team}
                    </div>
                    {moveLabel ? (
                      <div
                        className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold"
                        style={{ color: "var(--sx-accent)" }}
                      >
                        <ArrowRight className="h-3 w-3 shrink-0" />
                        <span>{moveLabel}</span>
                      </div>
                    ) : rider.note ? (
                      <div
                        className="mt-1 truncate text-[10.5px]"
                        style={{ color: "var(--sx-ink-3)" }}
                      >
                        {rider.note}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <OemBadge oem={rider.oem} />
                  <Pill tone={rider.status === "confirmed" ? "green" : "amber"}>
                    {rider.status === "confirmed" ? "Confirmed" : "TBD"}
                  </Pill>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
