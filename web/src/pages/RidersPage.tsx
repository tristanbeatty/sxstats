import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import type { EChartsOption } from "echarts";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";

import { useAppData } from "../components/AppContext";
import { ChartCard } from "../components/ChartCard";
import { DataTable } from "../components/DataTable";
import { EmptyState, PageHeader, Pill, SkeletonCard } from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { RiderAvatar } from "../components/identity/RiderAvatar";
import { oemColorVar, splitRiderName } from "../components/overview/overviewUtils";
import { useChartTheme } from "../components/useChartTheme";
import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../data/assets";
import {
  PRESEASON_ROSTER_2027,
  PRESEASON_SEASON,
  formatMoveBadge,
  type PreSeasonRider,
} from "../data/preseason2027";
import {
  getCachedSeasonAnalytics,
  getCachedSeasonResults,
  getCachedStandings,
  loadSeasonAnalytics,
  loadStandings,
} from "../data/loader";
import type {
  CareerSummaryRow,
  Division,
  ResultRow,
  SeasonAnalyticsBundle,
  StandingsRow,
} from "../data/types";
import { formatMs } from "../domain/timing";
import { useAppStore } from "../store/useAppStore";

interface TapeStat {
  label: string;
  leftVal: string | number;
  rightVal: string | number;
  leftScore: number;
  rightScore: number;
  invert?: boolean;
}

interface ActiveRiderEntry {
  riderId: string;
  name: string;
  oem: string;
  team: string;
  bikeNumber: string;
  division: string;
  rank: number | null;
  points: number;
  wins: number;
  podiums: number;
  avgFinish: number;
  starts: number;
  isLeader: boolean;
}

function FeaturedRiderCard({
  entry,
  brokenUrls,
  onBroken,
  onClick,
  eager = false,
}: {
  entry: ActiveRiderEntry;
  brokenUrls: Record<string, boolean>;
  onBroken: (url: string) => void;
  onClick: () => void;
  eager?: boolean;
}) {
  const oemColor = oemColorVar(entry.oem);
  const portraitUrl = resolveRiderPortraitUrl(entry.riderId);
  const showPortrait = Boolean(portraitUrl) && !brokenUrls[portraitUrl!];
  const { firstName, lastName } = splitRiderName(entry.name);

  return (
    <button
      type="button"
      onClick={onClick}
      className="sx-card group relative flex min-h-[154px] cursor-pointer flex-col justify-between overflow-hidden p-4 text-left transition-transform duration-150 hover:-translate-y-0.5"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-20 h-[3px]"
        style={{ background: entry.isLeader ? "var(--sx-red-plate-bg)" : oemColor }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background: `radial-gradient(circle at 86% 80%, color-mix(in srgb, ${oemColor} var(--sx-hero-glow-mix), transparent) 0%, transparent 64%)`,
        }}
      />
      <span
        aria-hidden="true"
        className="sx-watermark-num pointer-events-none absolute -bottom-2 right-2 z-0 text-[84px]"
        style={{ color: "var(--sx-ink)" }}
      >
        {entry.bikeNumber}
      </span>

      {showPortrait && portraitUrl ? (
        <div className="pointer-events-none absolute bottom-0 right-0 z-10 flex h-[116px] w-[116px] items-end justify-end">
          <img
            src={portraitUrl}
            alt={entry.name}
            onError={() => onBroken(portraitUrl)}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className="sx-cutout-mask-hero block h-full w-full select-none object-contain object-bottom"
          />
        </div>
      ) : null}

      <div className={`relative z-20 ${showPortrait ? "pr-[96px]" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {entry.rank !== null ? (
              <span
                className="font-mono-tab text-[10.5px] font-bold uppercase tracking-[0.06em]"
                style={{ color: entry.isLeader ? "var(--sx-red)" : "var(--sx-ink-3)" }}
              >
                P{entry.rank}
                {entry.isLeader ? " · LEAD" : ""}
              </span>
            ) : null}
            <ArrowUpRight
              className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-80"
              style={{ color: "var(--sx-ink-2)" }}
            />
          </div>
          {!showPortrait ? (
            <NumberPlate
              number={entry.bikeNumber}
              oem={entry.oem}
              division={entry.division}
              isLeader={entry.isLeader}
              size="xs"
            />
          ) : null}
        </div>

        <div className="mt-2 min-w-0">
          {firstName ? (
            <div
              className="truncate text-[10px] font-semibold uppercase leading-none tracking-[0.14em]"
              style={{ color: "var(--sx-ink-2)" }}
            >
              {firstName}
            </div>
          ) : null}
          <div
            className="font-display mt-0.5 truncate text-[25px] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
            style={{ color: "var(--sx-ink)" }}
          >
            {lastName}
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-1.5">
          {showPortrait ? (
            <NumberPlate
              number={entry.bikeNumber}
              oem={entry.oem}
              division={entry.division}
              isLeader={entry.isLeader}
              size="xs"
            />
          ) : null}
          <OemBadge oem={entry.oem} />
        </div>
      </div>

      <div className={`relative z-20 mt-3 ${showPortrait ? "pr-[96px]" : ""}`}>
        <div className="flex items-baseline gap-1">
          <span
            className="font-display tabular-nums text-[28px] font-bold leading-none"
            style={{ color: "var(--sx-ink)" }}
          >
            {entry.points}
          </span>
          <span className="text-[9.5px] font-semibold uppercase tracking-[0.07em]" style={{ color: "var(--sx-ink-3)" }}>
            PTS
          </span>
        </div>
        <div
          className="font-mono-tab mt-1 text-[10.5px] font-medium"
          style={{ color: "var(--sx-ink-2)" }}
        >
          {entry.wins}W · {entry.podiums}P · P{entry.avgFinish}
        </div>
      </div>
    </button>
  );
}

function CompactRiderCard({
  entry,
  onClick,
}: {
  entry: ActiveRiderEntry;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="sx-card group relative flex cursor-pointer items-center justify-between gap-3 overflow-hidden px-3.5 py-3 text-left transition-colors hover:bg-[var(--sx-surface-hover)]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-2.5 left-0 w-[2.5px] rounded-r-full"
        style={{ background: entry.isLeader ? "var(--sx-red-plate-bg)" : oemColorVar(entry.oem) }}
      />
      <div className="flex min-w-0 items-center gap-2.5 pl-1">
        <RiderAvatar
          riderId={entry.riderId}
          riderName={entry.name}
          number={entry.bikeNumber}
          oem={entry.oem}
          division={entry.division}
          isLeader={entry.isLeader}
          size="sm"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {entry.rank !== null ? (
              <span
                className="font-mono-tab shrink-0 text-[10.5px] font-bold"
                style={{ color: entry.isLeader ? "var(--sx-red)" : "var(--sx-ink-3)" }}
              >
                P{entry.rank}
              </span>
            ) : null}
            <span
              className="truncate text-[13.5px] font-semibold"
              style={{ color: "var(--sx-ink)" }}
            >
              {entry.name}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
            {entry.team || entry.oem}
          </div>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div
          className="font-display tabular-nums text-[18px] font-bold leading-none"
          style={{ color: "var(--sx-ink)" }}
        >
          {entry.points}
        </div>
        <div className="font-mono-tab mt-0.5 text-[10px]" style={{ color: "var(--sx-ink-3)" }}>
          {entry.wins}W · {entry.podiums}P
        </div>
      </div>
    </button>
  );
}

function PreSeasonRiderTile({ rider }: { rider: PreSeasonRider }) {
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
      className="sx-card relative flex items-start justify-between gap-2.5 overflow-hidden px-3.5 py-3"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-2.5 left-0 w-[2.5px] rounded-r-full"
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
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="truncate text-[13.5px] font-semibold"
              style={{ color: "var(--sx-ink)" }}
            >
              {rider.name}
            </span>
            <span
              className="font-mono-tab rounded-full px-1.5 py-[1px] text-[9.5px] font-semibold"
              style={{ background: "var(--sx-well)", color: "var(--sx-ink-2)" }}
            >
              {divTag}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
            {rider.team}
          </div>
          {moveLabel ? (
            <div
              className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold"
              style={{ color: "var(--sx-accent)" }}
            >
              <ArrowRight className="h-3 w-3 shrink-0" />
              <span className="truncate">{moveLabel}</span>
            </div>
          ) : rider.note ? (
            <div className="mt-1 truncate text-[10.5px]" style={{ color: "var(--sx-ink-3)" }}>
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
}

function PreSeasonRidersView() {
  const [groupBy, setGroupBy] = useState<"team" | "division" | "oem">("team");
  const [movesOnly, setMovesOnly] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRESEASON_ROSTER_2027.filter((r) => {
      if (movesOnly && r.move_type === "stay") return false;
      if (q) {
        const hay = `${r.name} ${r.team} ${r.oem} ${r.number} ${r.previous_team ?? ""} ${r.previous_oem ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movesOnly, query]);

  const groups = useMemo(() => {
    const orderDiv: Record<string, number> = {
      "450SX": 0,
      "250SX-East": 1,
      "250SX-West": 2,
      "250SX-TBD": 3,
    };
    const labelDiv: Record<string, string> = {
      "450SX": "450SX",
      "250SX-East": "250E",
      "250SX-West": "250W",
      "250SX-TBD": "250 TBD",
    };

    const map = new Map<string, { title: string; oem?: string; items: PreSeasonRider[]; sortKey: number }>();
    for (const r of filtered) {
      const key =
        groupBy === "team" ? r.team : groupBy === "division" ? r.division : r.oem;
      const cur = map.get(key) ?? {
        title: groupBy === "division" ? labelDiv[key] ?? key : key,
        oem: groupBy === "division" ? undefined : r.oem,
        items: [],
        sortKey: groupBy === "division" ? (orderDiv[key] ?? 9) : 0,
      };
      cur.items.push(r);
      map.set(key, cur);
    }
    const list = Array.from(map.values());
    if (groupBy === "division") {
      list.sort((a, b) => a.sortKey - b.sortKey);
    } else {
      list.sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));
    }
    return list;
  }, [filtered, groupBy]);

  const moves = PRESEASON_ROSTER_2027.filter((r) => r.move_type !== "stay").length;
  const confirmed = PRESEASON_ROSTER_2027.filter((r) => r.status === "confirmed").length;

  return (
    <div className="space-y-5">
      <PageHeader subtitle="2027 pre-season rosters organized by team, division, or OEM (no race results recorded yet)" />

      {/* Compact Toolbar + Summary */}
      <div className="sx-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[190px] max-w-xs flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--sx-ink-3)" }}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rider, team, #..."
              className="sx-field w-full py-1.5 pl-8 pr-3 text-[12px]"
            />
          </div>

          <SegmentedTabs
            tabs={[
              { id: "team", label: "Team" },
              { id: "division", label: "Division" },
              { id: "oem", label: "OEM" },
            ]}
            value={groupBy}
            onChange={setGroupBy}
          />

          <button
            type="button"
            onClick={() => setMovesOnly((v) => !v)}
            aria-pressed={movesOnly}
            className="cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold"
            style={{
              background: movesOnly ? "var(--sx-accent-bg)" : "var(--sx-well)",
              color: movesOnly ? "var(--sx-accent)" : "var(--sx-ink-2)",
            }}
          >
            Moves &amp; Step-Ups Only
          </button>
        </div>

        <div className="font-mono-tab flex shrink-0 items-center gap-3 text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
          <span>{filtered.length}/{PRESEASON_ROSTER_2027.length}</span>
          <span style={{ color: "var(--sx-accent)" }}>{moves} moves</span>
          <span style={{ color: "var(--sx-green)" }}>{confirmed} locked</span>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState title="No matching riders" body="Clear the search filter or turn off Moves & Step-Ups Only." />
      ) : (
        <div className="space-y-6">
          {groups.map((grp) => (
            <section key={grp.title} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5">
                  {grp.oem ? <OemBadge oem={grp.oem} /> : null}
                  <h2
                    className="font-display text-[20px] font-bold tracking-[-0.015em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {grp.title}
                  </h2>
                </div>
                <span className="sx-kicker">{grp.items.length} {grp.items.length === 1 ? "Rider" : "Riders"}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {grp.items.map((r) => (
                  <PreSeasonRiderTile key={r.rider_id} rider={r} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function RidersPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const ct = useChartTheme();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const [searchParams, setSearchParams] = useSearchParams();

  const paramTab = searchParams.get("tab");
  const paramRider = searchParams.get("rider") ?? "";
  const tab: "roster" | "h2h" = paramTab === "h2h" ? "h2h" : "roster";

  const [analytics, setAnalytics] = useState<SeasonAnalyticsBundle | null>(() =>
    getCachedSeasonAnalytics(season),
  );
  const [results, setResults] = useState<ResultRow[]>(
    () => getCachedSeasonResults(season)?.results ?? [],
  );
  const [standings, setStandings] = useState<StandingsRow[]>(
    () => getCachedStandings(season) ?? [],
  );
  const [loading, setLoading] = useState(
    () => !(getCachedSeasonAnalytics(season) && getCachedSeasonResults(season)),
  );
  const [groupBy, setGroupBy] = useState<"standings" | "team" | "oem">("standings");
  const [query, setQuery] = useState("");
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [, bumpAssets] = useState(0);

  const [riderA, setRiderA] = useState(
    () => getCachedSeasonAnalytics(season)?.career_summary[0]?.rider_id ?? "",
  );
  const [riderB, setRiderB] = useState(
    () => getCachedSeasonAnalytics(season)?.career_summary[1]?.rider_id ?? "",
  );

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bumpAssets((n) => n + 1));
  }, []);

  useEffect(() => {
    if (season === PRESEASON_SEASON) {
      setLoading(false);
      return;
    }
    let active = true;
    const cachedAn = getCachedSeasonAnalytics(season);
    const cachedSt = getCachedStandings(season);
    if (cachedSt) setStandings(cachedSt);
    if (cachedAn && getCachedSeasonResults(season)) {
      setAnalytics(cachedAn);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([
      loadSeasonAnalytics(season),
      loadEffectiveSeasonResults(season),
      loadStandings(season),
    ])
      .then(([an, rb, st]) => {
        if (!active) return;
        setAnalytics(an);
        setResults(rb.results);
        setStandings(st);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults, paramRider]);

  const career = useMemo(() => analytics?.career_summary ?? [], [analytics]);
  const careerById = useMemo(() => new Map(career.map((c) => [c.rider_id, c])), [career]);
  const riderMetaById = useMemo(
    () => new Map((overview?.riders ?? []).map((r) => [r.rider_id, r])),
    [overview?.riders],
  );

  // Latest rank in active division (and fallback rank across divisions)
  const divSnapById = useMemo(() => {
    const sub = standings.filter((s) => s.championship_division === division);
    const map = new Map<string, StandingsRow>();
    if (!sub.length) return map;
    const mx = Math.max(...sub.map((s) => s.round_number));
    for (const s of sub) {
      if (s.round_number === mx) map.set(s.rider_id, s);
    }
    return map;
  }, [standings, division]);

  // Honor ?rider= when landing directly on Head-to-Head from RiderDrawer, picking a same-division rival for Rider B
  useEffect(() => {
    if (!analytics?.career_summary.length) return;
    const careerSet = new Set(analytics.career_summary.map((c) => c.rider_id));
    const divRanked = Array.from(divSnapById.values())
      .filter((s) => careerSet.has(s.rider_id))
      .sort((a, b) => a.rank - b.rank)
      .map((s) => s.rider_id);

    if (paramRider && careerSet.has(paramRider)) {
      setRiderA(paramRider);
      const bInSameDiv = divSnapById.has(riderB) && riderB !== paramRider;
      if (!bInSameDiv) {
        const sameDivRival = divRanked.find((id) => id !== paramRider);
        const fallback = analytics.career_summary.find((c) => c.rider_id !== paramRider)?.rider_id;
        if (sameDivRival || fallback) setRiderB(sameDivRival ?? fallback!);
      }
    } else if (divRanked.length >= 2 && (!divSnapById.has(riderA) || !divSnapById.has(riderB) || riderA === riderB)) {
      setRiderA(divRanked[0]);
      setRiderB(divRanked[1]);
    }
  }, [paramRider, analytics, divSnapById]); // eslint-disable-line react-hooks/exhaustive-deps

  const leaderIds = useMemo(() => {
    const set = new Set<string>();
    const divs = new Set(standings.map((s) => s.championship_division));
    for (const d of divs) {
      const sub = standings.filter((s) => s.championship_division === d);
      if (!sub.length) continue;
      const mx = Math.max(...sub.map((s) => s.round_number));
      const p1 = sub.find((s) => s.round_number === mx && s.rank === 1);
      if (p1) set.add(p1.rider_id);
    }
    return set;
  }, [standings]);

  const bikeByRider = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...results].sort((a, b) => b.event_id.localeCompare(a.event_id));
    for (const r of sorted) {
      if (r.bike_number && !map.has(r.rider_id)) map.set(r.rider_id, r.bike_number);
    }
    return map;
  }, [results]);

  const getNum = useCallback(
    (rid: string) => bikeByRider.get(rid) || riderMetaById.get(rid)?.current_number || "—",
    [bikeByRider, riderMetaById],
  );

  const rosterEntries = useMemo<ActiveRiderEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: ActiveRiderEntry[] = [];
    for (const c of career) {
      const snap = divSnapById.get(c.rider_id);
      if (!snap) continue;
      if (q) {
        const hay = `${c.rider_name} ${c.team} ${c.oem} ${getNum(c.rider_id)}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      list.push({
        riderId: c.rider_id,
        name: c.rider_name,
        oem: snap.oem || c.oem,
        team: snap.team || c.team,
        bikeNumber: getNum(c.rider_id),
        division,
        rank: snap.rank,
        points: snap.cumulative_points,
        wins: snap.wins,
        podiums: snap.podiums,
        avgFinish: c.avg_finish,
        starts: c.starts,
        isLeader: snap.rank === 1,
      });
    }
    return list.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  }, [career, divSnapById, query, getNum, division]);

  const top10 = useMemo(() => rosterEntries.slice(0, 10), [rosterEntries]);
  const fullFieldRest = useMemo(() => rosterEntries.slice(10), [rosterEntries]);

  const groupedByTeamOrOem = useMemo(() => {
    const map = new Map<string, { title: string; oem: string; items: ActiveRiderEntry[] }>();
    for (const r of rosterEntries) {
      const key =
        groupBy === "team" ? r.team || `${r.oem} Privateers` : r.oem || "Other";
      const cur = map.get(key) ?? { title: key, oem: r.oem, items: [] };
      cur.items.push(r);
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        ptsSum: g.items.reduce((s, r) => s + r.points, 0),
      }))
      .sort((a, b) => b.ptsSum - a.ptsSum || a.title.localeCompare(b.title));
  }, [rosterEntries, groupBy]);

  const paySids = useMemo(
    () =>
      new Set(
        (overview?.sessions ?? [])
          .filter((s) => s.season === season && s.is_points_paying)
          .map((s) => s.session_id),
      ),
    [overview, season],
  );

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );
  const handleInspectRound = useCallback(
    (eventId: string) => openDrawer({ kind: "round", eventId }),
    [openDrawer],
  );
  const handleBroken = useCallback(
    (url: string) => setBrokenUrls((prev) => ({ ...prev, [url]: true })),
    [],
  );

  const h2h = useMemo(() => {
    if (!riderA || !riderB) return [];
    const bySessA = new Map<string, ResultRow>();
    const bySessB = new Map<string, ResultRow>();
    for (const r of results) {
      if (!paySids.has(r.session_id)) continue;
      if (r.rider_id === riderA) bySessA.set(r.session_id, r);
      if (r.rider_id === riderB) bySessB.set(r.session_id, r);
    }
    const shared: {
      event_id: string;
      pos_a: number;
      pos_b: number;
      best_a: number | null;
      best_b: number | null;
      pts_a: number;
      pts_b: number;
    }[] = [];
    for (const [sid, ra] of bySessA.entries()) {
      const rb = bySessB.get(sid);
      if (rb) {
        shared.push({
          event_id: ra.event_id,
          pos_a: ra.position,
          pos_b: rb.position,
          best_a: ra.best_lap_ms,
          best_b: rb.best_lap_ms,
          pts_a: ra.points_earned,
          pts_b: rb.points_earned,
        });
      }
    }
    return shared.sort((a, b) => a.event_id.localeCompare(b.event_id));
  }, [results, paySids, riderA, riderB]);

  const rowA: CareerSummaryRow | null = careerById.get(riderA) ?? null;
  const rowB: CareerSummaryRow | null = careerById.get(riderB) ?? null;
  const nameById = useMemo(() => new Map(career.map((c) => [c.rider_id, c.rider_name])), [career]);
  const eventsById = useMemo(
    () => new Map(effectiveEvents.map((e) => [e.event_id, e])),
    [effectiveEvents],
  );
  const aWins = h2h.filter((x) => x.pos_a < x.pos_b).length;
  const bWins = h2h.filter((x) => x.pos_b < x.pos_a).length;
  const aBestEdge = h2h.filter(
    (x) => x.best_a !== null && x.best_b !== null && x.best_a < x.best_b,
  ).length;
  const bBestEdge = h2h.filter(
    (x) => x.best_a !== null && x.best_b !== null && x.best_b < x.best_a,
  ).length;

  const tapeStats: TapeStat[] = useMemo(() => {
    if (!rowA || !rowB) return [];
    return [
      { label: "H2H Finishes Ahead", leftVal: aWins, rightVal: bWins, leftScore: aWins, rightScore: bWins },
      { label: "Best-Lap Edge", leftVal: aBestEdge, rightVal: bBestEdge, leftScore: aBestEdge, rightScore: bBestEdge },
      { label: "Season Points", leftVal: rowA.total_points, rightVal: rowB.total_points, leftScore: rowA.total_points, rightScore: rowB.total_points },
      { label: "Avg Finish", leftVal: `P${rowA.avg_finish}`, rightVal: `P${rowB.avg_finish}`, leftScore: rowA.avg_finish, rightScore: rowB.avg_finish, invert: true },
      { label: "Wins", leftVal: rowA.wins, rightVal: rowB.wins, leftScore: rowA.wins, rightScore: rowB.wins },
      { label: "Podiums", leftVal: rowA.podiums, rightVal: rowB.podiums, leftScore: rowA.podiums, rightScore: rowB.podiums },
      { label: "Holeshots", leftVal: rowA.holeshots, rightVal: rowB.holeshots, leftScore: rowA.holeshots, rightScore: rowB.holeshots },
    ];
  }, [rowA, rowB, aWins, bWins, aBestEdge, bBestEdge]);

  const h2hOption: EChartsOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: ct.ink2, fontSize: 11 } },
      grid: { left: 42, right: 18, top: 40, bottom: 38 },
      xAxis: {
        type: "category",
        data: h2h.map((x) => eventsById.get(x.event_id)?.city_state ?? x.event_id.replace(`${season}-SX-`, "")),
        axisLine: { lineStyle: { color: ct.axisLine } },
        axisLabel: { color: ct.ink3, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        inverse: true,
        min: 1,
        minInterval: 1,
        splitLine: { lineStyle: { color: ct.splitLine } },
        axisLabel: { color: ct.ink3, fontSize: 11, formatter: (v: number) => `P${v}` },
      },
      series: [
        {
          name: nameById.get(riderA) ?? riderA,
          type: "line",
          smooth: 0.2,
          symbolSize: 6.5,
          lineStyle: { width: 2.5, color: ct.resolveOem(rowA?.oem) },
          itemStyle: { color: ct.resolveOem(rowA?.oem) },
          data: h2h.map((x) => x.pos_a),
        },
        {
          name: nameById.get(riderB) ?? riderB,
          type: "line",
          smooth: 0.2,
          symbolSize: 6.5,
          lineStyle: { width: 2.2, type: "dashed", color: ct.resolveOem(rowB?.oem) },
          itemStyle: { color: ct.resolveOem(rowB?.oem) },
          data: h2h.map((x) => x.pos_b),
        },
      ],
    }),
    [h2h, eventsById, season, nameById, riderA, riderB, rowA?.oem, rowB?.oem, ct],
  );

  const h2hCols = useMemo<ColumnDef<(typeof h2h)[number], unknown>[]>(
    () => [
      {
        header: "Event",
        accessorKey: "event_id",
        cell: (c) => (
          <button
            type="button"
            onClick={() => handleInspectRound(String(c.getValue()))}
            className="font-mono-tab cursor-pointer underline-offset-2 hover:underline"
            style={{ color: "var(--sx-ink-3)" }}
          >
            {String(c.getValue())}
          </button>
        ),
      },
      { header: nameById.get(riderA) ?? "A", accessorKey: "pos_a", cell: (c) => <span className="font-mono-tab font-semibold">P{String(c.getValue())}</span> },
      { header: nameById.get(riderB) ?? "B", accessorKey: "pos_b", cell: (c) => <span className="font-mono-tab font-semibold">P{String(c.getValue())}</span> },
      { header: "Best A", accessorKey: "best_a", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Best B", accessorKey: "best_b", cell: (c) => <span className="font-mono-tab">{formatMs(c.getValue() as number | null)}</span> },
      { header: "Pts A", accessorKey: "pts_a", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "Pts B", accessorKey: "pts_b", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
    ],
    [nameById, riderA, riderB, handleInspectRound],
  );

  if (season === PRESEASON_SEASON) {
    return <PreSeasonRidersView />;
  }

  return (
    <div className="space-y-5">
      <PageHeader subtitle={`${season} ${division} rider roster directory and head-to-head Tale of the Tape`} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: "roster", label: "Roster" },
            { id: "h2h", label: "Head-to-Head" },
          ]}
          value={tab}
          onChange={(next) => {
            const p = new URLSearchParams(searchParams);
            p.set("tab", next);
            setSearchParams(p, { replace: true });
          }}
        />
        {tab === "roster" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[180px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: "var(--sx-ink-3)" }}
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search rider, team, #..."
                className="sx-field w-full py-1.5 pl-8 pr-3 text-[12px]"
              />
            </div>
            <SegmentedTabs
              tabs={[
                { id: "standings", label: "Standings" },
                { id: "team", label: "Team" },
                { id: "oem", label: "OEM" },
              ]}
              value={groupBy}
              onChange={setGroupBy}
            />
          </div>
        ) : null}
      </div>

      {loading ? (
        <SkeletonCard height={420} />
      ) : !career.length ? (
        <EmptyState title="No rider stats" body="Select another season." />
      ) : tab === "roster" ? (
        rosterEntries.length === 0 ? (
          <EmptyState title="No riders match" body="Clear the search query or switch division." />
        ) : groupBy === "standings" ? (
          <div className="space-y-6">
            {/* Top 10 Featured Contenders Grid */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between px-1">
                <h2
                  className="font-display text-[22px] font-bold tracking-[-0.015em]"
                  style={{ color: "var(--sx-ink)" }}
                >
                  Top 10 Contenders
                </h2>
                <span className="sx-kicker">Click any card to open Rider Drawer</span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {top10.map((entry) => (
                  <FeaturedRiderCard
                    key={entry.riderId}
                    entry={entry}
                    brokenUrls={brokenUrls}
                    onBroken={handleBroken}
                    onClick={() => handleInspectRider(entry.riderId)}
                    eager
                  />
                ))}
              </div>
            </section>

            {/* Full Field */}
            {fullFieldRest.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-baseline justify-between px-1">
                  <h2
                    className="font-display text-[20px] font-bold tracking-[-0.015em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    Full {division} Field
                  </h2>
                  <span className="sx-kicker">{fullFieldRest.length} Riders</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {fullFieldRest.map((entry) => (
                    <CompactRiderCard
                      key={entry.riderId}
                      entry={entry}
                      onClick={() => handleInspectRider(entry.riderId)}
                    />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByTeamOrOem.map((grp) => (
              <section key={grp.title} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2.5">
                    <OemBadge oem={grp.oem} />
                    <h2
                      className="font-display text-[20px] font-bold tracking-[-0.015em]"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {grp.title}
                    </h2>
                  </div>
                  <span className="sx-kicker font-mono-tab">
                    {grp.items.length} {grp.items.length === 1 ? "Rider" : "Riders"} · {grp.ptsSum} PTS
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {grp.items.map((entry) => (
                    <CompactRiderCard
                      key={entry.riderId}
                      entry={entry}
                      onClick={() => handleInspectRider(entry.riderId)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-5">
          <div className="sx-card grid gap-4 p-5 sm:grid-cols-2">
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Rider A</span>
              <select
                value={riderA}
                onChange={(e) => setRiderA(e.target.value)}
                className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
              >
                {career.map((c) => (
                  <option key={c.rider_id} value={c.rider_id}>
                    {c.rider_name} ({c.oem})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Rider B</span>
              <select
                value={riderB}
                onChange={(e) => setRiderB(e.target.value)}
                className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium"
              >
                {career.map((c) => (
                  <option key={c.rider_id} value={c.rider_id}>
                    {c.rider_name} ({c.oem})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!rowA || !rowB || !h2h.length ? (
            <EmptyState
              title="No shared Main Events"
              body="Pick two riders racing in the same division."
            />
          ) : (
            <>
              <section className="sx-card relative overflow-hidden p-5 sm:p-6">
                <div className="pointer-events-none absolute inset-x-0 top-0 grid h-[3px] grid-cols-2">
                  <span style={{ background: oemColorVar(rowA.oem) }} />
                  <span style={{ background: oemColorVar(rowB.oem) }} />
                </div>

                <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
                  <button
                    type="button"
                    onClick={() => handleInspectRider(rowA.rider_id)}
                    className="flex cursor-pointer items-center gap-3.5 text-left"
                  >
                    <RiderAvatar
                      riderId={rowA.rider_id}
                      riderName={rowA.rider_name}
                      number={getNum(rowA.rider_id)}
                      oem={rowA.oem}
                      division={division as Division}
                      isLeader={leaderIds.has(rowA.rider_id)}
                      size="lg"
                      eager
                    />
                    <div className="min-w-0">
                      <div className="sx-kicker">Corner A</div>
                      <div
                        className="font-display truncate text-[24px] font-bold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rowA.rider_name}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <OemBadge oem={rowA.oem} showName />
                      </div>
                    </div>
                  </button>

                  <div className="text-center">
                    <div className="sx-kicker">Tale of the Tape · {h2h.length} Shared Mains</div>
                    <div
                      className="font-display tabular-nums mt-1 text-[44px] font-bold leading-none tracking-[-0.02em]"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {aWins}
                      <span className="mx-2 text-[28px]" style={{ color: "var(--sx-ink-3)" }}>
                        –
                      </span>
                      {bWins}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleInspectRider(rowB.rider_id)}
                    className="flex cursor-pointer items-center justify-end gap-3.5 text-right"
                  >
                    <div className="min-w-0">
                      <div className="sx-kicker">Corner B</div>
                      <div
                        className="font-display truncate text-[24px] font-bold leading-tight"
                        style={{ color: "var(--sx-ink)" }}
                      >
                        {rowB.rider_name}
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-2">
                        <OemBadge oem={rowB.oem} showName />
                      </div>
                    </div>
                    <RiderAvatar
                      riderId={rowB.rider_id}
                      riderName={rowB.rider_name}
                      number={getNum(rowB.rider_id)}
                      oem={rowB.oem}
                      division={division as Division}
                      isLeader={leaderIds.has(rowB.rider_id)}
                      size="lg"
                      eager
                    />
                  </button>
                </div>

                <div className="mt-6 space-y-3.5">
                  {tapeStats.map((st) => {
                    const effA = st.invert
                      ? st.rightScore > 0
                        ? 1 / Math.max(0.5, st.leftScore)
                        : 1
                      : st.leftScore;
                    const effB = st.invert
                      ? st.leftScore > 0
                        ? 1 / Math.max(0.5, st.rightScore)
                        : 1
                      : st.rightScore;
                    const total = effA + effB;
                    const leftPct = total > 0 ? Math.round((effA / total) * 100) : 50;
                    const rightPct = 100 - leftPct;
                    const aAhead = st.invert ? st.leftScore < st.rightScore : st.leftScore > st.rightScore;
                    const bAhead = st.invert ? st.rightScore < st.leftScore : st.rightScore > st.leftScore;

                    return (
                      <div key={st.label}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
                          <span
                            className="font-mono-tab font-semibold"
                            style={{ color: aAhead ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                          >
                            {st.leftVal}
                          </span>
                          <span className="sx-kicker">{st.label}</span>
                          <span
                            className="font-mono-tab font-semibold"
                            style={{ color: bAhead ? "var(--sx-ink)" : "var(--sx-ink-3)" }}
                          >
                            {st.rightVal}
                          </span>
                        </div>
                        <div
                          className="flex h-[6px] w-full gap-1 overflow-hidden rounded-full"
                          style={{ background: "var(--sx-well)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${leftPct}%`,
                              background: oemColorVar(rowA.oem),
                              opacity: bAhead ? 0.36 : 0.95,
                            }}
                          />
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${rightPct}%`,
                              background: oemColorVar(rowB.oem),
                              opacity: aAhead ? 0.36 : 0.95,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <ChartCard
                title="Shared Main Event Finishes"
                option={h2hOption}
                height={320}
                filename={`h2h_${season}`}
              />
              <DataTable data={h2h} columns={h2hCols} maxHeight={380} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
