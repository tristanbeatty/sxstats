import { Suspense, lazy, useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import { SkeletonCard } from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { useAppStore } from "../store/useAppStore";

const DataStudioPage = lazy(() =>
  import("./DataStudioPage").then((m) => ({ default: m.DataStudioPage })),
);
const DataHealthPage = lazy(() =>
  import("./DataHealthPage").then((m) => ({ default: m.DataHealthPage })),
);

export type AdminTool = "data-studio" | "data-health";

export function AdminHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const stagedCount = useAppStore(
    (s) =>
      s.stagedResultPatches.length +
      Object.keys(s.stagedEventMeta).length +
      s.stagedAliases.length,
  );
  const rawTool = searchParams.get("tool") as AdminTool | null;
  const activeTool: AdminTool =
    rawTool === "data-health" ? "data-health" : "data-studio";

  const handleChangeTool = useCallback(
    (next: AdminTool) => {
      setSearchParams({ tool: next }, { replace: true });
    },
    [setSearchParams],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            {
              id: "data-studio",
              label: stagedCount > 0 ? `Data Studio (${stagedCount})` : "Data Studio",
            },
            { id: "data-health", label: "Data Health" },
          ]}
          value={activeTool}
          onChange={handleChangeTool}
        />
        <span className="sx-kicker hidden sm:inline">Overrides &amp; Dataset Integrity</span>
      </div>

      <Suspense fallback={<SkeletonCard height={420} />}>
        {activeTool === "data-studio" ? <DataStudioPage /> : <DataHealthPage />}
      </Suspense>
    </div>
  );
}
