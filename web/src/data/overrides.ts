/** Pure TypeScript mirror of `src/sxstats/ingestion/overrides.py`. */

import type { AliasEntry, EventMetaPatch, EventRow, ResultPatch, ResultRow } from "./types";

function normAliasKey(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export function applyAliasRemapsToResults(
  rows: ResultRow[],
  aliases: AliasEntry[],
): ResultRow[] {
  if (!aliases.length || !rows.length) return rows;
  const map = new Map<string, string>();
  for (const entry of aliases) {
    if (entry.raw_name && entry.rider_id) {
      map.set(normAliasKey(entry.raw_name), entry.rider_id);
    }
  }
  if (!map.size) return rows;
  return rows.map((r) => {
    const mapped = map.get(normAliasKey(r.rider_name));
    return mapped ? { ...r, rider_id: mapped } : r;
  });
}

export function applyResultPatches(
  rows: ResultRow[],
  patches: ResultPatch[],
): ResultRow[] {
  if (!patches.length || !rows.length) return rows;
  const byKey = new Map<string, ResultPatch>();
  for (const p of patches) {
    byKey.set(`${p.session_id}::${p.rider_id}`, p);
  }
  return rows.map((row) => {
    const hit = byKey.get(`${row.session_id}::${row.rider_id}`);
    if (!hit) return row;
    return {
      ...row,
      ...hit.set,
      has_manual_override: true,
    };
  });
}

export function applyEventMetaPatches(
  events: EventRow[],
  meta: Record<string, EventMetaPatch>,
): EventRow[] {
  const keys = Object.keys(meta);
  if (!keys.length || !events.length) return events;
  return events.map((ev) => {
    const patch = meta[ev.event_id];
    if (!patch) return ev;
    return {
      ...ev,
      roof_type: patch.roof_type ?? ev.roof_type,
      dirt_notes: patch.dirt_notes ?? ev.dirt_notes,
      weather_summary: patch.weather_summary ?? ev.weather_summary,
      points_multiplier: patch.points_multiplier ?? ev.points_multiplier,
    };
  });
}

export function buildPatchExportJson(
  resultPatches: ResultPatch[],
  eventMetadata: Record<string, EventMetaPatch>,
  riderAliases: AliasEntry[],
): string {
  return JSON.stringify(
    {
      exported_at_utc: new Date().toISOString(),
      result_patches: resultPatches,
      event_metadata: eventMetadata,
      rider_aliases: riderAliases,
    },
    null,
    2,
  );
}
