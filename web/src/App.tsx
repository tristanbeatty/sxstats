import { Suspense, lazy, useEffect } from "react";
import { MotionConfig } from "motion/react";
import { HashRouter, Route, Routes } from "react-router-dom";

import { AppDataProvider, useAppData } from "./components/AppContext";
import { AppShell } from "./components/AppShell";
import { GlobalDrawerHost } from "./components/drawers/GlobalDrawerHost";
import { EmptyState, SkeletonCard } from "./components/Primitives";
import { loadHealth, loadSeasonAnalytics, loadSeasonResults, loadStandings } from "./data/loader";
import { useAppStore } from "./store/useAppStore";

const loaders = {
  "/": () => import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage })),
  "/standings": () => import("./pages/StandingsPage").then((m) => ({ default: m.StandingsPage })),
  "/races": () => import("./pages/RaceCenterPage").then((m) => ({ default: m.RaceCenterPage })),
  "/telemetry": () => import("./pages/TelemetryPage").then((m) => ({ default: m.TelemetryPage })),
  "/lap-chart": () => import("./pages/LapChartPage").then((m) => ({ default: m.LapChartPage })),
  "/riders": () => import("./pages/RidersPage").then((m) => ({ default: m.RidersPage })),
  "/teams": () => import("./pages/TeamsOemsPage").then((m) => ({ default: m.TeamsOemsPage })),
  "/what-if": () => import("./pages/WhatIfPage").then((m) => ({ default: m.WhatIfPage })),
  "/studio": () => import("./pages/DataStudioPage").then((m) => ({ default: m.DataStudioPage })),
  "/health": () => import("./pages/DataHealthPage").then((m) => ({ default: m.DataHealthPage })),
};

const OverviewPage = lazy(loaders["/"]);
const StandingsPage = lazy(loaders["/standings"]);
const RaceCenterPage = lazy(loaders["/races"]);
const TelemetryPage = lazy(loaders["/telemetry"]);
const LapChartPage = lazy(loaders["/lap-chart"]);
const RidersPage = lazy(loaders["/riders"]);
const TeamsOemsPage = lazy(loaders["/teams"]);
const WhatIfPage = lazy(loaders["/what-if"]);
const DataStudioPage = lazy(loaders["/studio"]);
const DataHealthPage = lazy(loaders["/health"]);

function prefetchRoute(path: string): void {
  const fn = loaders[path as keyof typeof loaders];
  if (fn) void fn();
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
        <Route path="/" element={<OverviewPage />} />
        <Route path="/standings" element={<StandingsPage />} />
        <Route path="/races" element={<RaceCenterPage />} />
        <Route path="/telemetry" element={<TelemetryPage />} />
        <Route path="/lap-chart" element={<LapChartPage />} />
        <Route path="/riders" element={<RidersPage />} />
        <Route path="/teams" element={<TeamsOemsPage />} />
        <Route path="/what-if" element={<WhatIfPage />} />
        <Route path="/studio" element={<DataStudioPage />} />
        <Route path="/health" element={<DataHealthPage />} />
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
