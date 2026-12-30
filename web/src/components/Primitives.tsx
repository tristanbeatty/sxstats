import React from "react";
import { Download } from "lucide-react";

import { downloadTextFile, toCsv } from "../domain/timing";

/**
 * Editorial context strip used across secondary pages (avoids duplicating AppShell's H1).
 */
export function PageHeader({
  subtitle,
  pills,
}: {
  title?: string;
  subtitle: string;
  pills?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13px]" style={{ color: "var(--sx-ink-2)" }}>
        {subtitle}
      </p>
      {pills ? <div className="flex flex-wrap items-center gap-1.5">{pills}</div> : null}
    </div>
  );
}

export function SectionHeading({
  title,
  detail,
  right,
}: {
  title: string;
  detail?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
      <div className="flex flex-wrap items-baseline gap-2.5">
        <h2
          className="font-display text-[17px] font-semibold tracking-[-0.02em]"
          style={{ color: "var(--sx-ink)" }}
        >
          {title}
        </h2>
        {detail ? (
          <span className="text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
            {detail}
          </span>
        ) : null}
      </div>
      {right}
    </div>
  );
}

/**
 * Clean editorial stat strip — replaces bordered 4/5-box KPI rows with open typographic rhythm.
 */
export function EditorialMetrics({
  items,
}: {
  items: { label: string; value: string | number; sub?: string }[];
}) {
  return (
    <div className="sx-card grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-4 sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr">
      {items.map((item, idx) => (
        <div
          key={item.label}
          className="min-w-0"
          style={
            idx > 0
              ? { borderLeft: "0 solid transparent" }
              : undefined
          }
        >
          <div className="sx-kicker">{item.label}</div>
          <div
            className="font-display tabular-nums mt-1.5 truncate text-[24px] font-semibold leading-tight tracking-[-0.03em] sm:text-[26px]"
            style={{ color: "var(--sx-ink)" }}
          >
            {item.value}
          </div>
          {item.sub ? (
            <div
              className="tabular-nums mt-0.5 truncate text-[11.5px]"
              style={{ color: "var(--sx-ink-3)" }}
            >
              {item.sub}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function MetricCell({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="sx-card px-5 py-4">
      <div className="sx-kicker">{label}</div>
      <div
        className="font-display tabular-nums mt-1.5 truncate text-[24px] font-semibold leading-tight tracking-[-0.03em]"
        style={{ color: "var(--sx-ink)" }}
      >
        {value}
      </div>
      {sub ? (
        <div className="tabular-nums mt-0.5 truncate text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
          {sub}
        </div>
      ) : null}
    </div>
  );
}

export function Pill({
  tone = "neutral",
  children,
}: {
  tone?: "green" | "amber" | "red" | "blue" | "neutral";
  children: React.ReactNode;
}) {
  return <span className={`sx-pill sx-pill-${tone}`}>{children}</span>;
}

export function SkeletonCard({ height = 220 }: { height?: number }) {
  return <div className="sx-skeleton w-full" style={{ height }} />;
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="sx-card px-6 py-10 text-center">
      <div
        className="font-display text-[16px] font-semibold tracking-[-0.015em]"
        style={{ color: "var(--sx-ink)" }}
      >
        {title}
      </div>
      <p className="mx-auto mt-1.5 max-w-md text-[13px]" style={{ color: "var(--sx-ink-2)" }}>
        {body}
      </p>
    </div>
  );
}

export function ExportBar({
  rows,
  filenameStem,
}: {
  rows: Record<string, unknown>[];
  filenameStem: string;
}) {
  if (!rows.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => downloadTextFile(toCsv(rows), `${filenameStem}.csv`, "text/csv;charset=utf-8")}
        className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium"
      >
        <Download className="h-3.5 w-3.5" style={{ color: "var(--sx-ink-3)" }} />
        Export CSV
      </button>
      <button
        type="button"
        onClick={() =>
          downloadTextFile(
            JSON.stringify(rows, null, 2),
            `${filenameStem}.json`,
            "application/json",
          )
        }
        className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium"
      >
        <Download className="h-3.5 w-3.5" style={{ color: "var(--sx-ink-3)" }} />
        Export JSON
      </button>
    </div>
  );
}
