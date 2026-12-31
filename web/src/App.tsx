import { Suspense, lazy, useEffect } from "react";
import { MotionConfig } from "motion/react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AppDataProvider, useAppData } from "./components/AppContext";
import { AppShell } from "./components/AppShell";
import { GlobalDrawerHost } from "./components/drawers/GlobalDrawerHost";
import { EmptyState, SkeletonCard } from "./components/Primitives";
import { loadHealth, loadSeasonAnalytics, loadSeasonResults, loadStandings } from "./data/loader";
import { useAppStore } from "./store/useAppStore";

const loaders = {
  "/": () => import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage })),
  "/standings": () => import("./pages/StandingsPage").then((m) => ({ default: m.StandingsPage })),
  "/schedule": () => import("./pages/SchedulePage").then((m) => ({ default: m.SchedulePage })),
  "/riders": () => import("./pages/RidersPage").then((m) => ({ default: m.RidersPage })),
  "/teams": () => import("./pages/TeamsOemsPage").then((m) => ({ default: m.TeamsOemsPage })),
  "/studio": () => import("./pages/StatStudioPage").then((m) => ({ default: m.StatStudioPage })),
  "/admin": () => import("./pages/AdminHubPage").then((m) => ({ default: m.AdminHubPage })),
};

const OverviewPage = lazy(loaders["/"]);
const StandingsPage = lazy(loaders["/standings"]);
const SchedulePage = lazy(loaders["/schedule"]);
const RidersPage = lazy(loaders["/riders"]);
const TeamsOemsPage = lazy(loaders["/teams"]);
const StatStudioPage = lazy(loaders["/studio"]);
const AdminHubPage = lazy(loaders["/admin"]);

function prefetchRoute(path: string): void {
  const fn = loaders[path as keyof typeof loaders];
  if (fn) void fn();
}

function LegacyRedirect({
  targetBase,
  tool,
}: {
  targetBase: "/studio" | "/admin";
  tool: string;
}) {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("tool", tool);
  return <Navigate to={`${targetBase}?${params.toString()}`} replace />;
}

function IdlePrefetcher() {
  const { loading } = useAppData();
  const season = useAppStore((s) => s.season);

  useEffect(() => {
    if (loading) return;
    const warm = () => {
      Object.values(loaders).forEach((fn) => {
        void fn();
      });
      void loadStandings(season);
      void loadSeasonResults(season);
      void loadSeasonAnalytics(season);
      void loadHealth();
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warm, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = globalThis.setTimeout(warm, 250);
    return () => globalThis.clearTimeout(timer);
  }, [loading, season]);

  return null;
}

function RouterBody() {
  const { loading, error } = useAppData();

  if (loading) {
    return (
      <div className="space-y-5">
        <SkeletonCard height={68} />
        <div className="grid gap-6 lg:grid-cols-[1.22fr_0.98fr]">
          <SkeletonCard height={360} />
          <SkeletonCard height={360} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load race artifacts"
        body={`${error}. Run \`python scripts/run_ingest.py --mode export-web --sync-web-public\` and reload.`}
      />
    );
  }

  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Routes>
        {/* 5 Surface pages */}
        <Route path="/" element={<OverviewPage />} />
        <Route path="/standings" element={<StandingsPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/riders" element={<RidersPage />} />
        <Route path="/teams" element={<TeamsOemsPage />} />

        {/* 2 Deep hubs */}
        <Route path="/studio" element={<StatStudioPage />} />
        <Route path="/admin" element={<AdminHubPage />} />

        {/* Legacy hash redirects preserving query parameters */}
        <Route path="/races" element={<LegacyRedirect targetBase="/studio" tool="races" />} />
        <Route
          path="/telemetry"
          element={<LegacyRedirect targetBase="/studio" tool="telemetry" />}
        />
        <Route
          path="/lap-chart"
          element={<LegacyRedirect targetBase="/studio" tool="lap-chart" />}
        />
        <Route path="/what-if" element={<LegacyRedirect targetBase="/studio" tool="what-if" />} />
        <Route
          path="/data-studio"
          element={<LegacyRedirect targetBase="/admin" tool="data-studio" />}
        />
        <Route
          path="/data-health"
          element={<LegacyRedirect targetBase="/admin" tool="data-health" />}
        />
        <Route path="/health" element={<LegacyRedirect targetBase="/admin" tool="data-health" />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <HashRouter>
        <AppDataProvider>
          <IdlePrefetcher />
          <AppShell onPrefetchRoute={prefetchRoute}>
            <RouterBody />
          </AppShell>
          <GlobalDrawerHost />
        </AppDataProvider>
      </HashRouter>
    </MotionConfig>
  );
}
