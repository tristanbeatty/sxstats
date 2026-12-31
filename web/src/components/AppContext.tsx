import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

import {
  loadManifest,
  loadOverview,
  loadOverridesSnapshot,
  loadSeasonResults,
} from "../data/loader";
import {
  applyAliasRemapsToResults,
  applyEventMetaPatches,
  applyResultPatches,
} from "../data/overrides";
import { PRESEASON_SEASON } from "../data/preseason2027";
import type {
  EventRow,
  LineupRow,
  OverviewBundle,
  OverridesSnapshot,
  ResultRow,
  WebManifest,
} from "../data/types";
import { useAppStore } from "../store/useAppStore";

interface AppDataContextValue {
  loading: boolean;
  error: string | null;
  manifest: WebManifest | null;
  overview: OverviewBundle | null;
  repoOverrides: OverridesSnapshot | null;
  effectiveEvents: EventRow[];
  oemColor: (oem: string | null | undefined) => string;
  loadEffectiveSeasonResults: (
    season: number,
  ) => Promise<{ results: ResultRow[]; lineups: LineupRow[] }>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<WebManifest | null>(null);
  const [overview, setOverview] = useState<OverviewBundle | null>(null);
  const [repoOverrides, setRepoOverrides] = useState<OverridesSnapshot | null>(null);

  const stagedEventMeta = useAppStore((s) => s.stagedEventMeta);
  const stagedResultPatches = useAppStore((s) => s.stagedResultPatches);
  const stagedAliases = useAppStore((s) => s.stagedAliases);
  const setSeason = useAppStore((s) => s.setSeason);
  const season = useAppStore((s) => s.season);

  useEffect(() => {
    let active = true;
    Promise.all([loadManifest(), loadOverview(), loadOverridesSnapshot()])
      .then(([m, o, ov]) => {
        if (!active) return;
        setManifest(m);
        setOverview(o);
        setRepoOverrides(ov);
        if (
          m.seasons.length &&
          season !== PRESEASON_SEASON &&
          !m.seasons.includes(season)
        ) {
          setSeason(m.seasons[m.seasons.length - 1]);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [season, setSeason]);

  const effectiveEvents = useMemo(() => {
    if (!overview) return [];
    return applyEventMetaPatches(overview.events, stagedEventMeta);
  }, [overview, stagedEventMeta]);

  const oemColor = useMemo(() => {
    const known = new Set([
      "honda",
      "yamaha",
      "ktm",
      "kawasaki",
      "husqvarna",
      "gasgas",
      "suzuki",
      "triumph",
      "beta",
      "ducati",
      "stark",
    ]);
    return (oem: string | null | undefined) => {
      const key = (oem ?? "").trim().toLowerCase();
      return known.has(key) ? `var(--sx-oem-${key})` : "var(--sx-oem-other)";
    };
  }, []);

  const loadEffectiveSeasonResults = useMemo(() => {
    return async (yr: number) => {
      const bundle = await loadSeasonResults(yr);
      let res = applyAliasRemapsToResults(bundle.results, stagedAliases);
      res = applyResultPatches(res, stagedResultPatches);
      return { results: res, lineups: bundle.lineups };
    };
  }, [stagedAliases, stagedResultPatches]);

  const value: AppDataContextValue = {
    loading,
    error,
    manifest,
    overview,
    repoOverrides,
    effectiveEvents,
    oemColor,
    loadEffectiveSeasonResults,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used inside AppDataProvider");
  return ctx;
}
