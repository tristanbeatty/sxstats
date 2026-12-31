import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

import {
  areAssetManifestsLoaded,
  ensureAssetManifestsLoaded,
  resolveRiderPortraitUrl,
  subscribeAssetManifests,
} from "../../data/assets";
import {
  getCachedEventTelemetry,
  getCachedSeasonResults,
  getCachedStandings,
  loadEventTelemetry,
  loadStandings,
} from "../../data/loader";
import type { EventTelemetryBundle, LineupRow, ResultRow, StandingsRow } from "../../data/types";
import { useAppStore } from "../../store/useAppStore";
import { useAppData } from "../AppContext";
import { NumberPlate } from "../identity/NumberPlate";
import { oemColorVar, splitRiderName } from "../overview/overviewUtils";
import { RiderDrawerBody } from "./RiderDrawer";
import { RoundDrawerBody } from "./RoundDrawer";
import { SlideOverDrawer } from "./SlideOverDrawer";

export function GlobalDrawerHost() {
  const navigate = useNavigate();
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const drawerStack = useAppStore((s) => s.drawerStack);
  const pushDrawer = useAppStore((s) => s.pushDrawer);
  const popDrawer = useAppStore((s) => s.popDrawer);
  const closeDrawer = useAppStore((s) => s.closeDrawer);

  const top = drawerStack[drawerStack.length - 1] ?? null;
  const open = top !== null;

  const [standings, setStandings] = useState<StandingsRow[]>(() => getCachedStandings(season) ?? []);
  const [results, setResults] = useState<ResultRow[]>(() => getCachedSeasonResults(season)?.results ?? []);
  const [lineups, setLineups] = useState<LineupRow[]>(() => getCachedSeasonResults(season)?.lineups ?? []);
  const [telemetry, setTelemetry] = useState<EventTelemetryBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [, bumpAssets] = useState(0);
  const [brokenPortraitUrl, setBrokenPortraitUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!areAssetManifestsLoaded()) {
      void ensureAssetManifestsLoaded();
    }
    return subscribeAssetManifests(() => bumpAssets((n) => n + 1));
  }, []);

  // Load season data when any drawer opens (instant when cached in RAM)
  useEffect(() => {
    if (!open) return;
    let active = true;
    const cachedSt = getCachedStandings(season);
    const cachedRb = getCachedSeasonResults(season);
    if (cachedSt) setStandings(cachedSt);
    if (!(cachedSt && cachedRb)) setLoading(true);
    Promise.all([loadStandings(season), loadEffectiveSeasonResults(season)])
      .then(([st, rb]) => {
        if (!active) return;
        setStandings(st);
        setResults(rb.results);
        setLineups(rb.lineups);
        setLoading(false);
      })
      .catch(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [open, season, loadEffectiveSeasonResults]);

  // Lazy-load telemetry when inspecting a round
  const topEventId = top?.kind === "round" ? top.eventId : null;
  useEffect(() => {
    if (!topEventId) {
      setTelemetry(null);
      return;
    }
    const cached = getCachedEventTelemetry(topEventId);
    if (cached) {
      setTelemetry(cached);
      return;
    }
    let active = true;
    loadEventTelemetry(topEventId)
      .then((t) => active && setTelemetry(t))
      .catch(() => active && setTelemetry(null));
    return () => {
      active = false;
    };
  }, [topEventId]);

  const seasonEvents = useMemo(
    () => effectiveEvents.filter((e) => e.season === season),
    [effectiveEvents, season],
  );
  const seasonSessions = useMemo(
    () => (overview?.sessions ?? []).filter((s) => s.season === season),
    [overview, season],
  );

  // Resolve active drawer metadata for header
  const header = useMemo(() => {
    if (!top) {
      return { kicker: "", title: "", subtitle: "", badge: null as React.ReactNode, banner: null as React.ReactNode };
    }
    if (top.kind === "rider") {
      const rMeta = overview?.riders.find((r) => r.rider_id === top.riderId);
      const stSub = standings
        .filter((s) => s.rider_id === top.riderId && s.championship_division === division)
        .sort((a, b) => b.round_number - a.round_number);
      const fallbackSt = stSub.length
        ? stSub
        : standings
            .filter((s) => s.rider_id === top.riderId)
            .sort((a, b) => b.round_number - a.round_number);
      const latestSt = fallbackSt[0] ?? null;
      const latestRes = results
        .filter((r) => r.rider_id === top.riderId && r.bike_number)
        .sort((a, b) => b.event_id.localeCompare(a.event_id))[0];
      const isLeader = latestSt?.rank === 1;
      const divLabel = latestSt?.championship_division ?? division;
      const num = latestRes?.bike_number || rMeta?.current_number || (latestSt ? String(latestSt.rank) : "—");
      const name = latestSt?.rider_name ?? rMeta?.canonical_name ?? top.riderId;
      const oem = latestSt?.oem ?? latestRes?.oem ?? rMeta?.default_oem;
      const oemColor = oemColorVar(oem);
      const portraitUrl = resolveRiderPortraitUrl(top.riderId);
      const showPortrait = Boolean(portraitUrl) && portraitUrl !== brokenPortraitUrl;
      const { firstName, lastName } = splitRiderName(name);
      const kickerText = isLeader ? `${season} ${divLabel} Leader` : `${season} Rider Profile`;
      const subtitleText = latestSt
        ? `P${latestSt.rank} in ${divLabel} · ${latestSt.cumulative_points} pts`
        : `${season} AMA Supercross`;

      return {
        kicker: kickerText,
        title: name,
        subtitle: subtitleText,
        badge: null,
        banner: (
          <div className="relative min-h-[144px] w-full overflow-hidden">
            {/* Top accent hairline */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 z-20 h-[3px]"
              style={{ background: isLeader ? "var(--sx-red-plate-bg)" : oemColor }}
            />
            {/* OEM-tinted gradient backdrop */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0"
              style={{
                background: `linear-gradient(135deg, color-mix(in srgb, ${oemColor} var(--sx-banner-glow-mix), transparent) 0%, var(--sx-surface) 74%)`,
              }}
            />
            {/* Ghosted race number watermark */}
            <span
              aria-hidden="true"
              className="sx-watermark-num pointer-events-none absolute -bottom-3 left-2 z-0 text-[118px]"
              style={{ color: "var(--sx-ink)" }}
            >
              {num}
            </span>

            <div className="relative z-10 flex min-h-[144px] items-stretch gap-3">
              {showPortrait && portraitUrl ? (
                <div className="flex w-[134px] shrink-0 items-end justify-center self-end pl-3 pt-3">
                  <img
                    src={portraitUrl}
                    alt={name}
                    onError={() => setBrokenPortraitUrl(portraitUrl)}
                    loading="eager"
                    decoding="async"
                    className="sx-cutout-mask-hero block h-[132px] w-full select-none object-contain object-bottom"
                  />
                </div>
              ) : (
                <div className="flex w-[108px] shrink-0 items-center justify-center pl-5">
                  <NumberPlate
                    number={num}
                    oem={oem}
                    division={divLabel}
                    isLeader={isLeader}
                    size="xl"
                    title={`${name} · #${num}`}
                  />
                </div>
              )}

              <div className="flex min-w-0 flex-1 flex-col justify-end pb-4 pr-16 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  {showPortrait ? (
                    <NumberPlate
                      number={num}
                      oem={oem}
                      division={divLabel}
                      isLeader={isLeader}
                      size="xs"
                    />
                  ) : null}
                  <span className="sx-kicker">{kickerText}</span>
                </div>
                {firstName ? (
                  <div
                    className="mt-2 truncate text-[11.5px] font-semibold uppercase leading-none tracking-[0.16em]"
                    style={{ color: "var(--sx-ink-2)" }}
                  >
                    {firstName}
                  </div>
                ) : null}
                <h2
                  className="font-display mt-0.5 truncate text-[34px] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {lastName}
                </h2>
                <p
                  className="font-mono-tab mt-1.5 truncate text-[11.5px] font-medium"
                  style={{ color: "var(--sx-ink-3)" }}
                >
                  {subtitleText}
                </p>
              </div>
            </div>
          </div>
        ),
      };
    }
    if (top.kind === "round") {
      const ev = seasonEvents.find((e) => e.event_id === top.eventId);
      return {
        kicker: ev ? `Round ${String(ev.round_number).padStart(2, "0")} · ${season}` : "Round Details",
        title: ev?.city_state || ev?.event_name.replace(/^\d{4}\s+/, "") || top.eventId,
        subtitle: ev?.venue && ev.venue !== ev.city_state ? ev.venue : `${division} Race Snapshot`,
        badge: null,
        banner: null,
      };
    }
    return { kicker: "Sector", title: "Sector Detail", subtitle: "", badge: null, banner: null };
  }, [top, overview, standings, results, seasonEvents, season, division, brokenPortraitUrl]);

  const hasOfficialHoleshots = useMemo(
    () =>
      results.some(
        (r) => r.holeshot && (r.holeshot_source === "official" || r.holeshot_source === "manual"),
      ),
    [results],
  );

  const footer = top ? (
    top.kind === "rider" ? (
      <>
        <button
          type="button"
          onClick={() => {
            const rid = top.riderId;
            closeDrawer();
            navigate(`/riders?tab=h2h&rider=${encodeURIComponent(rid)}`);
          }}
          className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium"
        >
          Head-to-Head
        </button>
        <button
          type="button"
          onClick={() => {
            const rid = top.riderId;
            closeDrawer();
            navigate(`/studio?tool=telemetry&rider=${encodeURIComponent(rid)}`);
          }}
          className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
        >
          Open Telemetry
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => {
            const evId = top.kind === "round" ? top.eventId : "";
            closeDrawer();
            navigate(
              evId
                ? `/studio?tool=telemetry&event=${encodeURIComponent(evId)}`
                : "/studio?tool=telemetry",
            );
          }}
          className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium"
        >
          Lap Telemetry
        </button>
        <button
          type="button"
          onClick={() => {
            const evId = top.kind === "round" ? top.eventId : "";
            const targetSess = evId
              ? seasonSessions.find(
                  (s) => s.event_id === evId && s.session_type === "main_event" && s.championship_division === division,
                ) ??
                seasonSessions.find(
                  (s) => s.event_id === evId && s.session_type === "tc_race_1" && s.championship_division === division,
                ) ??
                seasonSessions.find(
                  (s) => s.event_id === evId && s.is_points_paying && s.championship_division === division,
                ) ??
                seasonSessions.find((s) => s.event_id === evId && s.is_points_paying)
              : undefined;
            closeDrawer();
            navigate(
              evId
                ? `/studio?tool=races&event=${encodeURIComponent(evId)}${targetSess ? `&session=${encodeURIComponent(targetSess.session_id)}` : ""}`
                : "/studio?tool=races",
            );
          }}
          className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
        >
          Open in Race Center
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </>
    )
  ) : null;

  const activeRound =
    top?.kind === "round" ? seasonEvents.find((e) => e.event_id === top.eventId) ?? null : null;

  return (
    <SlideOverDrawer
      open={open}
      canGoBack={drawerStack.length > 1}
      kicker={header.kicker}
      title={header.title}
      subtitle={header.subtitle}
      headerExtra={header.badge}
      bannerHeader={header.banner}
      onBack={popDrawer}
      onClose={closeDrawer}
      footer={footer}
    >
      {loading && !results.length ? (
        <div className="space-y-3">
          <div className="sx-skeleton h-20 w-full" />
          <div className="sx-skeleton h-40 w-full" />
          <div className="sx-skeleton h-48 w-full" />
        </div>
      ) : top?.kind === "rider" ? (
        <RiderDrawerBody
          riderId={top.riderId}
          season={season}
          division={division}
          riders={overview?.riders ?? []}
          standings={standings}
          events={seasonEvents}
          sessions={seasonSessions}
          results={results}
          hasOfficialHoleshots={hasOfficialHoleshots}
          onSelectRound={(eventId) => pushDrawer({ kind: "round", eventId })}
        />
      ) : activeRound ? (
        <RoundDrawerBody
          event={activeRound}
          division={division}
          sessions={seasonSessions}
          results={results}
          lineups={lineups}
          telemetry={telemetry}
          cleanLapsOnly={cleanLapsOnly}
          onSelectRider={(riderId) => pushDrawer({ kind: "rider", riderId })}
        />
      ) : (
        <div className="py-10 text-center text-[13px]" style={{ color: "var(--sx-ink-3)" }}>
          No details found for this selection.
        </div>
      )}
    </SlideOverDrawer>
  );
}
