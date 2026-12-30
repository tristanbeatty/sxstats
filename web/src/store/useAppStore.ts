/** Global Zustand store with theme preference and persistent localStorage staging for Data Studio overrides. */

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AliasEntry, Division, EventMetaPatch, ResultPatch } from "../data/types";

export type ThemeMode = "light" | "dark";

export type DrawerTarget =
  | { kind: "rider"; riderId: string }
  | { kind: "round"; eventId: string }
  | { kind: "sector"; eventId: string; sessionId: string; segmentIndex: number };

function detectInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  try {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light" || attr === "dark") return attr;
  } catch {
    // ignore DOM access issues
  }
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}

interface AppState {
  theme: ThemeMode;
  season: number;
  division: Division;
  cleanLapsOnly: boolean;
  outlierFactor: number;
  showHoleshotProxy: boolean;
  mobileNavOpen: boolean;
  drawerStack: DrawerTarget[];

  stagedResultPatches: ResultPatch[];
  stagedEventMeta: Record<string, EventMetaPatch>;
  stagedAliases: AliasEntry[];

  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setSeason: (s: number) => void;
  setDivision: (d: Division) => void;
  setCleanLapsOnly: (v: boolean) => void;
  setOutlierFactor: (v: number) => void;
  setShowHoleshotProxy: (v: boolean) => void;
  setMobileNavOpen: (v: boolean) => void;
  openDrawer: (target: DrawerTarget) => void;
  pushDrawer: (target: DrawerTarget) => void;
  popDrawer: () => void;
  closeDrawer: () => void;

  upsertResultPatch: (patch: ResultPatch) => void;
  upsertEventMeta: (eventId: string, patch: EventMetaPatch) => void;
  upsertAlias: (entry: AliasEntry) => void;
  resetStagedOverrides: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      theme: detectInitialTheme(),
      season: 2026,
      division: "450SX",
      cleanLapsOnly: true,
      outlierFactor: 1.35,
      showHoleshotProxy: true,
      mobileNavOpen: false,
      drawerStack: [],

      stagedResultPatches: [],
      stagedEventMeta: {},
      stagedAliases: [],

      setTheme: (theme) => {
        applyThemeToDocument(theme);
        set({ theme });
      },
      toggleTheme: () =>
        set((state) => {
          const next: ThemeMode = state.theme === "dark" ? "light" : "dark";
          applyThemeToDocument(next);
          return { theme: next };
        }),
      setSeason: (season) => set({ season }),
      setDivision: (division) => set({ division }),
      setCleanLapsOnly: (cleanLapsOnly) => set({ cleanLapsOnly }),
      setOutlierFactor: (outlierFactor) => set({ outlierFactor }),
      setShowHoleshotProxy: (showHoleshotProxy) => set({ showHoleshotProxy }),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      openDrawer: (target) => set({ drawerStack: [target] }),
      pushDrawer: (target) =>
        set((state) => {
          const top = state.drawerStack[state.drawerStack.length - 1];
          if (
            top &&
            top.kind === target.kind &&
            ((top.kind === "rider" && target.kind === "rider" && top.riderId === target.riderId) ||
              (top.kind === "round" && target.kind === "round" && top.eventId === target.eventId))
          ) {
            return state;
          }
          return { drawerStack: [...state.drawerStack.slice(-5), target] };
        }),
      popDrawer: () =>
        set((state) => ({ drawerStack: state.drawerStack.slice(0, -1) })),
      closeDrawer: () => set({ drawerStack: [] }),

      upsertResultPatch: (patch) =>
        set((state) => {
          const rest = state.stagedResultPatches.filter(
            (p) => !(p.session_id === patch.session_id && p.rider_id === patch.rider_id),
          );
          return { stagedResultPatches: [...rest, patch] };
        }),
      upsertEventMeta: (eventId, patch) =>
        set((state) => ({
          stagedEventMeta: {
            ...state.stagedEventMeta,
            [eventId]: { ...(state.stagedEventMeta[eventId] ?? {}), ...patch },
          },
        })),
      upsertAlias: (entry) =>
        set((state) => {
          const key = entry.raw_name.toLowerCase().replace(/[^a-z0-9]+/g, "");
          const rest = state.stagedAliases.filter(
            (a) => a.raw_name.toLowerCase().replace(/[^a-z0-9]+/g, "") !== key,
          );
          return { stagedAliases: [...rest, entry] };
        }),
      resetStagedOverrides: () =>
        set({ stagedResultPatches: [], stagedEventMeta: {}, stagedAliases: [] }),
    }),
    {
      name: "sxstats-web-state-v1",
      partialize: (s) => ({
        theme: s.theme,
        season: s.season,
        division: s.division,
        cleanLapsOnly: s.cleanLapsOnly,
        outlierFactor: s.outlierFactor,
        showHoleshotProxy: s.showHoleshotProxy,
        stagedResultPatches: s.stagedResultPatches,
        stagedEventMeta: s.stagedEventMeta,
        stagedAliases: s.stagedAliases,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.theme) applyThemeToDocument(state.theme);
      },
    },
  ),
);
