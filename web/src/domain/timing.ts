/** Timing formatters and CSV/JSON download helpers. */

export function formatMs(ms: number | null | undefined, includeMinutes = true): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "—";
  const sign = ms < 0 ? "-" : "";
  const val = Math.round(Math.abs(ms));
  const mins = Math.floor(val / 60_000);
  const rem = val % 60_000;
  const secs = Math.floor(rem / 1000);
  const millis = rem % 1000;
  const msStr = String(millis).padStart(3, "0");
  if (includeMinutes && mins > 0) {
    return `${sign}${mins}:${String(secs).padStart(2, "0")}.${msStr}`;
  }
  const totalSecs = mins * 60 + secs;
  return `${sign}${totalSecs}.${msStr}`;
}

export function formatGapMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms === 0) return "—";
  return `+${formatMs(ms, false)}`;
}

export function downloadTextFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const escape = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    cols.join(","),
    ...rows.map((r) => cols.map((c) => escape(r[c])).join(",")),
  ].join("\n");
}
