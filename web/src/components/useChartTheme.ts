import { useMemo } from "react";

import { useAppStore } from "../store/useAppStore";

export interface ChartTheme {
  theme: "light" | "dark";
  ink: string;
  ink2: string;
  ink3: string;
  surface: string;
  canvas: string;
  well: string;
  splitLine: string;
  axisLine: string;
  tooltipBg: string;
  tooltipInk: string;
  accent: string;
  green: string;
  amber: string;
  red: string;
  series: string[];
  heat: [string, string, string];
  heatInk: string;
  resolveOem: (oem: string | null | undefined) => string;
}

function readToken(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const KNOWN_OEMS = new Set([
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

/**
 * Resolves live CSS custom properties from `tokens.css` for canvas-rendered ECharts
 * so every chart, tooltip, legend, heatmap, and OEM bar updates cleanly across Light/Dark mode.
 */
export function useChartTheme(): ChartTheme {
  const theme = useAppStore((s) => s.theme);

  return useMemo(() => {
    const resolveOem = (oem: string | null | undefined): string => {
      const key = (oem ?? "").trim().toLowerCase();
      return readToken(KNOWN_OEMS.has(key) ? `--sx-oem-${key}` : "--sx-oem-other");
    };

    return {
      theme,
      ink: readToken("--sx-ink"),
      ink2: readToken("--sx-ink-2"),
      ink3: readToken("--sx-ink-3"),
      surface: readToken("--sx-surface"),
      canvas: readToken("--sx-canvas"),
      well: readToken("--sx-well"),
      splitLine: readToken("--sx-divider-soft"),
      axisLine: readToken("--sx-divider-track"),
      tooltipBg: readToken("--sx-tooltip-bg"),
      tooltipInk: readToken("--sx-tooltip-ink"),
      accent: readToken("--sx-accent"),
      green: readToken("--sx-green"),
      amber: readToken("--sx-amber"),
      red: readToken("--sx-red"),
      series: [
        readToken("--sx-series-1"),
        readToken("--sx-series-2"),
        readToken("--sx-series-3"),
        readToken("--sx-series-4"),
        readToken("--sx-series-5"),
        readToken("--sx-series-6"),
        readToken("--sx-series-7"),
        readToken("--sx-series-8"),
      ].filter(Boolean),
      heat: [
        readToken("--sx-heat-low"),
        readToken("--sx-heat-mid"),
        readToken("--sx-heat-high"),
      ],
      heatInk: readToken("--sx-heat-ink"),
      resolveOem,
    };
  }, [theme]);
}
