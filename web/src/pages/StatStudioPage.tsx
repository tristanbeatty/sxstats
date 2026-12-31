import { Suspense, lazy, useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import { SkeletonCard } from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";

const RaceCenterPage = lazy(() =>
  import("./RaceCenterPage").then((m) => ({ default: m.RaceCenterPage })),
);
const TelemetryPage = lazy(() =>
  import("./TelemetryPage").then((m) => ({ default: m.TelemetryPage })),
);
const LapChartPage = lazy(() =>
  import("./LapChartPage").then((m) => ({ default: m.LapChartPage })),
);
const WhatIfPage = lazy(() =>
  import("./WhatIfPage").then((m) => ({ default: m.WhatIfPage })),
);
const SandboxPage = lazy(() =>
  import("./SandboxPage").then((m) => ({ default: m.SandboxPage })),
);

export type StudioTool = "races" | "telemetry" | "lap-chart" | "what-if" | "sandbox";

const STUDIO_TABS: { id: StudioTool; label: string }[] = [
  { id: "races", label: "Race Center" },
  { id: "telemetry", label: "Telemetry" },
  { id: "lap-chart", label: "Lap Chart" },
  { id: "what-if", label: "What-If" },
  { id: "sandbox", label: "Sandbox" },
];

export function StatStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTool = searchParams.get("tool") as StudioTool | null;
  const activeTool: StudioTool =
    rawTool && STUDIO_TABS.some((t) => t.id === rawTool) ? rawTool : "races";

  const handleChangeTool = useCallback(
    (next: StudioTool) => {
      const nextParams = new URLSearchParams();
      nextParams.set("tool", next);
      // Carry shared round/rider context smoothly across Race Center, Telemetry, and Sandbox
      const ev = searchParams.get("event");
      if (ev && (next === "races" || next === "telemetry" || next === "sandbox")) {
        nextParams.set("event", ev);
      }
      const rid = searchParams.get("rider");
      if (rid && (next === "telemetry" || next === "sandbox")) {
        nextParams.set("rider", rid);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs tabs={STUDIO_TABS} value={activeTool} onChange={handleChangeTool} />
        <span className="sx-kicker hidden sm:inline">Deep Telemetry Workspace</span>
      </div>

      <Suspense fallback={<SkeletonCard height={420} />}>
        {activeTool === "races" ? (
          <RaceCenterPage />
        ) : activeTool === "telemetry" ? (
          <TelemetryPage />
        ) : activeTool === "lap-chart" ? (
          <LapChartPage />
        ) : activeTool === "what-if" ? (
          <WhatIfPage />
        ) : (
          <SandboxPage />
        )}
      </Suspense>
    </div>
  );
}
