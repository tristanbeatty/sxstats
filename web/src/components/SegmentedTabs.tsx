import { useId } from "react";
import { motion } from "motion/react";

const TAB_SPRING = { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.7 };

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const scopeId = useId();
  return (
    <div
      role="tablist"
      className="sx-capsule mb-5 inline-flex max-w-full flex-wrap items-center gap-1 p-1"
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className="relative cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold"
            style={{
              color: active ? "var(--sx-pill-active-ink)" : "var(--sx-ink-2)",
            }}
          >
            {active ? (
              <motion.span
                layoutId={`sx-seg-tab-${scopeId}`}
                transition={TAB_SPRING}
                aria-hidden="true"
                className="absolute inset-0 rounded-full"
                style={{ background: "var(--sx-pill-active-bg)" }}
              />
            ) : null}
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
