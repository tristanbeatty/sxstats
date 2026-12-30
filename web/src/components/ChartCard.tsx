import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import { ImageDown } from "lucide-react";

import { useChartTheme } from "./useChartTheme";

export function ChartCard({
  title,
  subtitle,
  option,
  height = 340,
  filename = "sxstats-chart",
}: {
  title: string;
  subtitle?: string;
  option: EChartsOption;
  height?: number;
  filename?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const ct = useChartTheme();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    instanceRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    chart.setOption(
      {
        color: ct.series,
        backgroundColor: "transparent",
        animation: !prefersReduced,
        animationDuration: 260,
        animationEasing: "cubicOut",
        textStyle: {
          color: ct.ink,
          fontFamily:
            'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif',
        },
        tooltip: {
          backgroundColor: ct.tooltipBg,
          borderColor: "transparent",
          borderWidth: 0,
          padding: [8, 12],
          extraCssText: "border-radius: 12px; box-shadow: var(--sx-shadow-float);",
          textStyle: {
            color: ct.tooltipInk,
            fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
            fontSize: 11.5,
          },
          ...((option.tooltip as object) ?? {}),
        },
        ...option,
      },
      { notMerge: true },
    );
  }, [option, ct]);

  const handleExportPng = () => {
    const chart = instanceRef.current;
    if (!chart) return;
    const url = chart.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: ct.surface,
    });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.png`;
    a.click();
  };

  return (
    <div className="sx-card p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3
            className="font-display text-[15px] font-semibold tracking-[-0.015em]"
            style={{ color: "var(--sx-ink)" }}
          >
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleExportPng}
          title="Download chart PNG"
          className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium"
          style={{ color: "var(--sx-ink-2)" }}
        >
          <ImageDown className="h-3.5 w-3.5" />
          PNG
        </button>
      </div>
      <div ref={containerRef} style={{ width: "100%", height }} />
    </div>
  );
}
