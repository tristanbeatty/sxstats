import React, { useEffect } from "react";
import { motion } from "motion/react";
import { NavLink, useLocation } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  Calculator,
  Flag,
  LayoutDashboard,
  Menu,
  Moon,
  PencilLine,
  ShieldCheck,
  Sun,
  Timer,
  TrendingUp,
  User,
  Wrench,
  X,
} from "lucide-react";

import { PRESEASON_SEASON } from "../data/preseason2027";
import type { Division } from "../data/types";
import { applyThemeToDocument, useAppStore } from "../store/useAppStore";
import { useAppData } from "./AppContext";
import { useGlideIndicator } from "./useGlideIndicator";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  group: number;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Pit Board", icon: LayoutDashboard, group: 0 },
  { to: "/standings", label: "Standings", icon: BarChart3, group: 0 },
  { to: "/races", label: "Race Center", icon: Flag, group: 0 },
  { to: "/telemetry", label: "Lap Telemetry", icon: Timer, group: 1 },
  { to: "/lap-chart", label: "Lap Chart", icon: TrendingUp, group: 1 },
  { to: "/riders", label: "Riders", icon: User, group: 2 },
  { to: "/teams", label: "Teams & OEMs", icon: Wrench, group: 2 },
  { to: "/what-if", label: "What-If", icon: Calculator, group: 2 },
  { to: "/studio", label: "Data Studio", icon: PencilLine, group: 3 },
  { to: "/health", label: "Data Health", icon: ShieldCheck, group: 3 },
];

const DIVISION_OPTIONS: { value: Division; short: string; label: string }[] = [
  { value: "450SX", short: "450SX", label: "450SX" },
  { value: "250SX-East", short: "250E", label: "250SX East" },
  { value: "250SX-West", short: "250W", label: "250SX West" },
];

function pageTitleForPath(pathname: string): string {
  const hit = NAV_ITEMS.find((item) =>
    item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
  );
  return hit?.label ?? "Pit Board";
}

const PILL_SPRING = { type: "spring" as const, stiffness: 360, damping: 30, mass: 0.72 };

function FloatingIconRail({ onPrefetchRoute }: { onPrefetchRoute?: (path: string) => void }) {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const glide = useGlideIndicator({ axis: "y", stretchFactor: 0.48, maxStretchPx: 30, durationMs: 320 });
  const stagedCount = useAppStore(
    (s) =>
      s.stagedResultPatches.length +
      Object.keys(s.stagedEventMeta).length +
      s.stagedAliases.length,
  );

  return (
    <aside
      aria-label="Primary navigation"
      className="sticky top-5 z-40 hidden h-[calc(100vh-2.5rem)] w-[58px] shrink-0 flex-col items-center justify-between py-3 lg:flex sx-rail"
    >
      {/* Brand mark */}
      <div className="flex flex-col items-center gap-3">
        <NavLink
          to="/"
          title="sxstats"
          aria-label="sxstats home"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-bold tracking-[-0.04em] transition-transform duration-150 hover:scale-[1.04]"
          style={{
            background: "var(--sx-pill-active-bg)",
            color: "var(--sx-pill-active-ink)",
          }}
        >
          SX
        </NavLink>

        {/* Icon links with single GPU-composited gliding hover pill */}
        <nav
          ref={glide.containerRef}
          onMouseLeave={glide.hide}
          className="relative flex flex-col items-center gap-1 pt-1"
        >
          <div
            ref={glide.pillRef}
            aria-hidden="true"
            className="sx-glide-pill left-0 top-0 rounded-full"
          />
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const prevGroup = idx > 0 ? NAV_ITEMS[idx - 1].group : item.group;
            const showDivider = idx > 0 && item.group !== prevGroup;
            return (
              <React.Fragment key={item.to}>
                {showDivider ? (
                  <span
                    aria-hidden="true"
                    className="my-1 h-px w-5"
                    style={{ background: "var(--sx-divider-soft)" }}
                  />
                ) : null}
                <div
                  className="group relative"
                  ref={glide.registerItem(item.to)}
                  onMouseEnter={() => glide.moveToId(item.to)}
                >
                  <NavLink
                    to={item.to}
                    end={item.to === "/"}
                    aria-label={item.label}
                    onMouseEnter={() => onPrefetchRoute?.(item.to)}
                    onFocus={() => {
                      glide.moveToId(item.to);
                      onPrefetchRoute?.(item.to);
                    }}
                    onBlur={glide.hide}
                    className="relative flex h-9 w-9 items-center justify-center rounded-full"
                    style={({ isActive }) => ({
                      color: isActive ? "var(--sx-pill-active-ink)" : "var(--sx-ink-3)",
                    })}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? (
                          <motion.span
                            layoutId="sx-rail-active"
                            transition={PILL_SPRING}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full"
                            style={{ background: "var(--sx-pill-active-bg)" }}
                          />
                        ) : null}
                        <Icon className="relative z-10 h-[17px] w-[17px]" strokeWidth={1.8} />
                        {item.to === "/studio" && stagedCount > 0 ? (
                          <span
                            className="absolute right-1.5 top-1.5 z-10 h-1.5 w-1.5 rounded-full"
                            style={{ background: "var(--sx-amber)" }}
                          />
                        ) : null}
                      </>
                    )}
                  </NavLink>
                  {/* Floating hover tooltip */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                    style={{
                      background: "var(--sx-tooltip-bg)",
                      color: "var(--sx-tooltip-ink)",
                      boxShadow: "var(--sx-shadow-float)",
                    }}
                  >
                    {item.label}
                    {item.to === "/studio" && stagedCount > 0 ? ` (${stagedCount})` : ""}
                  </span>
                </div>
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Bottom theme toggle */}
      <div className="group relative pt-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-[var(--sx-surface-wash)]"
          style={{
            background: "var(--sx-surface-subtle)",
            color: "var(--sx-ink)",
          }}
        >
          {theme === "dark" ? (
            <Sun className="h-[16px] w-[16px]" strokeWidth={1.85} />
          ) : (
            <Moon className="h-[16px] w-[16px]" strokeWidth={1.85} />
          )}
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
          style={{
            background: "var(--sx-tooltip-bg)",
            color: "var(--sx-tooltip-ink)",
            boxShadow: "var(--sx-shadow-float)",
          }}
        >
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </span>
      </div>
    </aside>
  );
}

function CapsuleControls({ compact = false }: { compact?: boolean }) {
  const { manifest } = useAppData();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const cleanLapsOnly = useAppStore((s) => s.cleanLapsOnly);
  const setSeason = useAppStore((s) => s.setSeason);
  const setDivision = useAppStore((s) => s.setDivision);
  const setCleanLapsOnly = useAppStore((s) => s.setCleanLapsOnly);

  const baseSeasons = manifest?.seasons ? [...manifest.seasons].reverse() : [2026];
  const seasons = baseSeasons.includes(PRESEASON_SEASON)
    ? baseSeasons
    : [PRESEASON_SEASON, ...baseSeasons];

  return (
    <div
      className={`flex items-center gap-2 ${
        compact ? "sx-no-scrollbar overflow-x-auto pb-1" : "flex-wrap justify-end"
      }`}
    >
      {/* Season capsule */}
      <div
        role="group"
        aria-label="Season"
        className="sx-capsule inline-flex shrink-0 items-center p-1"
      >
        {seasons.slice(0, 5).map((yr) => {
          const active = yr === season;
          return (
            <button
              key={yr}
              type="button"
              onClick={() => setSeason(yr)}
              aria-pressed={active}
              className="tabular-nums relative cursor-pointer rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors duration-150"
              style={{
                color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
              }}
            >
              {active ? (
                <motion.span
                  layoutId={compact ? "sx-season-pill-m" : "sx-season-pill"}
                  transition={PILL_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full"
                  style={{ background: "var(--sx-pill-active-bg)" }}
                />
              ) : null}
              <span className="relative z-10">{yr}</span>
            </button>
          );
        })}
      </div>

      {/* Division capsule */}
      <div
        role="group"
        aria-label="Division"
        className="sx-capsule inline-flex shrink-0 items-center p-1"
      >
        {DIVISION_OPTIONS.map((opt) => {
          const active = opt.value === division;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDivision(opt.value)}
              aria-pressed={active}
              title={opt.label}
              className="relative cursor-pointer whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors duration-150"
              style={{
                color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
              }}
            >
              {active ? (
                <motion.span
                  layoutId={compact ? "sx-division-pill-m" : "sx-division-pill"}
                  transition={PILL_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full"
                  style={{ background: "var(--sx-pill-active-bg)" }}
                />
              ) : null}
              <span className="relative z-10">{opt.short}</span>
            </button>
          );
        })}
      </div>

      {/* Clean Laps subtle toggle pill (visually quieter than Season/Division active pills) */}
      <button
        type="button"
        onClick={() => setCleanLapsOnly(!cleanLapsOnly)}
        aria-pressed={cleanLapsOnly}
        title="Exclude lap 1 and crash outliers from pace & sector calculations"
        className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-[12px] font-medium transition-all duration-150"
        style={{
          background: "var(--sx-surface)",
          color: cleanLapsOnly ? "var(--sx-ink)" : "var(--sx-ink-3)",
          border: `1px solid ${cleanLapsOnly ? "var(--sx-divider-track)" : "var(--sx-divider-soft)"}`,
          boxShadow: "var(--sx-shadow-capsule)",
        }}
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full transition-colors duration-150"
          style={{
            background: cleanLapsOnly ? "var(--sx-green)" : "var(--sx-divider-track)",
          }}
        />
        <span>Clean Laps</span>
      </button>
    </div>
  );
}

export function AppShell({
  children,
  onPrefetchRoute,
}: {
  children: React.ReactNode;
  onPrefetchRoute?: (path: string) => void;
}) {
  const { manifest } = useAppData();
  const location = useLocation();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const season = useAppStore((s) => s.season);
  const mobileNavOpen = useAppStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useAppStore((s) => s.setMobileNavOpen);
  const stagedCount = useAppStore(
    (s) =>
      s.stagedResultPatches.length +
      Object.keys(s.stagedEventMeta).length +
      s.stagedAliases.length,
  );

  // Ensure DOM attribute stays synchronized with store
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const title = pageTitleForPath(location.pathname);

  useEffect(() => {
    document.title = `sxstats — ${title} · AMA Supercross Telemetry`;
  }, [title]);
  const showSynthBanner =
    manifest && (manifest.provenance === "synthetic" || manifest.provenance === "mixed");

  return (
    <div
      className="min-h-screen transition-colors duration-200"
      style={{ background: "var(--sx-canvas)", color: "var(--sx-ink)" }}
    >
      <div className="mx-auto flex max-w-[1520px] gap-5 px-3 pb-10 pt-3 sm:px-5 lg:gap-6 lg:px-6 lg:pt-5">
        {/* Desktop floating slim icon rail */}
        <FloatingIconRail onPrefetchRoute={onPrefetchRoute} />

        {/* Right workspace column */}
        <div className="min-w-0 flex-1">
          {/* Desktop top header bar */}
          <header className="mb-5 hidden items-center justify-between gap-4 pt-1 lg:flex">
            <div className="min-w-0">
              <div className="flex items-baseline gap-3">
                <h1
                  className="sx-page-title text-[30px] leading-none"
                  style={{ color: "var(--sx-ink)" }}
                >
                  {title}
                </h1>
                <span className="sx-kicker tabular-nums">
                  {season} AMA Supercross
                  {season === PRESEASON_SEASON
                    ? " · Pre-Season"
                    : manifest?.provenance === "official"
                      ? " · Official"
                      : ""}
                </span>
              </div>
            </div>
            <CapsuleControls />
          </header>

          {/* Mobile compact header */}
          <header className="sticky top-0 z-30 -mx-3 mb-4 px-3 pb-2.5 pt-2 backdrop-blur-md sm:-mx-5 sm:px-5 lg:hidden"
            style={{ background: "color-mix(in srgb, var(--sx-canvas) 88%, transparent)" }}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation"
                  className="sx-capsule flex h-9 w-9 cursor-pointer items-center justify-center"
                  style={{ color: "var(--sx-ink)" }}
                >
                  <Menu className="h-[17px] w-[17px]" strokeWidth={1.85} />
                </button>
                <div>
                  <div
                    className="font-display text-[19px] font-semibold leading-none tracking-[-0.03em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    {title}
                  </div>
                  <div className="sx-kicker tabular-nums mt-1">{season} Supercross</div>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                className="sx-capsule flex h-9 w-9 cursor-pointer items-center justify-center"
                style={{ color: "var(--sx-ink)" }}
              >
                {theme === "dark" ? (
                  <Sun className="h-[16px] w-[16px]" strokeWidth={1.85} />
                ) : (
                  <Moon className="h-[16px] w-[16px]" strokeWidth={1.85} />
                )}
              </button>
            </div>
            <CapsuleControls compact />
          </header>

          {/* Calm provenance banner if seed/mixed data is ever loaded */}
          {showSynthBanner ? (
            <div
              className="mb-4 flex items-center gap-2.5 rounded-[16px] px-4 py-2.5 text-[12.5px]"
              style={{
                background: "var(--sx-amber-bg)",
                color: "var(--sx-amber)",
              }}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {manifest.provenance === "synthetic"
                  ? "Synthetic seed dataset active — not official AMA results."
                  : "Mixed dataset active — some rounds still use synthetic seed rows."}
              </span>
            </div>
          ) : null}

          <main className="min-w-0">
            {children}
          </main>

          <footer
            className="mt-10 border-t pt-4 text-[11px] leading-relaxed"
            style={{
              borderColor: "var(--sx-divider-soft)",
              color: "var(--sx-ink-3)",
            }}
          >
            Unofficial, non-commercial fan project. Not affiliated with or endorsed by AMA, Feld Motor Sports, MX Sports, or any racing team or manufacturer. Rider, team, and OEM names and any locally supplied marks remain the property of their respective owners.
          </footer>
        </div>
      </div>

      {/* Mobile slide-over navigation sheet */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 backdrop-blur-xs"
            style={{ background: "var(--sx-scrim)" }}
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            className="relative z-10 flex h-full w-[264px] flex-col p-4"
            style={{
              background: "var(--sx-surface)",
              boxShadow: "var(--sx-shadow-float)",
            }}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{
                    background: "var(--sx-pill-active-bg)",
                    color: "var(--sx-pill-active-ink)",
                  }}
                >
                  SX
                </span>
                <div>
                  <div
                    className="font-display text-[15px] font-semibold tracking-[-0.02em]"
                    style={{ color: "var(--sx-ink)" }}
                  >
                    sxstats
                  </div>
                  <div className="sx-kicker">Telemetry</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full"
                style={{
                  background: "var(--sx-surface-subtle)",
                  color: "var(--sx-ink-2)",
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    onClick={() => setMobileNavOpen(false)}
                    className="flex items-center justify-between rounded-full px-3.5 py-2.5 text-[13.5px] font-medium transition-colors"
                    style={({ isActive }) => ({
                      background: isActive ? "var(--sx-pill-active-bg)" : "transparent",
                      color: isActive ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
                    })}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" strokeWidth={1.85} />
                      <span>{item.label}</span>
                    </span>
                    {item.to === "/studio" && stagedCount > 0 ? (
                      <span className="tabular-nums text-[11px] opacity-80">{stagedCount}</span>
                    ) : null}
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
