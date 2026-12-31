import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, MapPin, RotateCcw, Save } from "lucide-react";

import { useAppData } from "../components/AppContext";
import { DataTable } from "../components/DataTable";
import {
  ExportBar,
  PageHeader,
  Pill,
  SectionHeading,
} from "../components/Primitives";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { NumberPlate } from "../components/identity/NumberPlate";
import { OemBadge } from "../components/identity/OemBadge";
import { PreSeasonEmptyState } from "../components/preseason/PreSeasonEmptyState";
import { PRESEASON_SEASON } from "../data/preseason2027";
import { buildPatchExportJson } from "../data/overrides";
import { resolveStadium } from "../data/stadiums";
import type { ResultRow } from "../data/types";
import { downloadTextFile } from "../domain/timing";
import { useAppStore } from "../store/useAppStore";

export function DataStudioPage() {
  const { overview, effectiveEvents, loadEffectiveSeasonResults } = useAppData();
  const season = useAppStore((s) => s.season);
  const division = useAppStore((s) => s.division);
  const openDrawer = useAppStore((s) => s.openDrawer);
  const stagedResultPatches = useAppStore((s) => s.stagedResultPatches);
  const stagedEventMeta = useAppStore((s) => s.stagedEventMeta);
  const stagedAliases = useAppStore((s) => s.stagedAliases);
  const upsertResultPatch = useAppStore((s) => s.upsertResultPatch);
  const upsertEventMeta = useAppStore((s) => s.upsertEventMeta);
  const upsertAlias = useAppStore((s) => s.upsertAlias);
  const resetStagedOverrides = useAppStore((s) => s.resetStagedOverrides);

  const [tab, setTab] = useState<"overrides" | "metadata" | "explorer">("overrides");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [eventId, setEventId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [note, setNote] = useState("");
  const [savedToast, setSavedToast] = useState("");
  const [showPatchPreview, setShowPatchPreview] = useState(false);

  // Metadata form state
  const [roof, setRoof] = useState("");
  const [weather, setWeather] = useState("");
  const [dirt, setDirt] = useState("");
  const [rawAlias, setRawAlias] = useState("");
  const [canonId, setCanonId] = useState("");

  // Explorer structured filters
  const [expOem, setExpOem] = useState("ALL");
  const [expStatus, setExpStatus] = useState("ALL");
  const [expMainOnly, setExpMainOnly] = useState(true);

  const seasonEvents = useMemo(
    () =>
      effectiveEvents
        .filter((e) => e.season === season)
        .sort((a, b) => a.round_number - b.round_number),
    [effectiveEvents, season],
  );

  useEffect(() => {
    let active = true;
    loadEffectiveSeasonResults(season)
      .then((rb) => active && setResults(rb.results))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [season, loadEffectiveSeasonResults]);

  useEffect(() => {
    if (!seasonEvents.length) return;
    if (!seasonEvents.some((e) => e.event_id === eventId)) {
      setEventId(seasonEvents[0].event_id);
    }
  }, [seasonEvents, eventId]);

  const evSessions = useMemo(
    () =>
      (overview?.sessions ?? [])
        .filter((s) => s.event_id === eventId)
        .sort((a, b) => a.session_order - b.session_order),
    [overview, eventId],
  );

  useEffect(() => {
    if (!evSessions.length) return;
    if (!evSessions.some((s) => s.session_id === sessionId)) {
      const main =
        evSessions.find((s) => s.championship_division === division && s.is_points_paying) ??
        evSessions.find((s) => s.race_class === "450" && s.is_points_paying);
      setSessionId(main?.session_id ?? evSessions[0].session_id);
    }
  }, [evSessions, sessionId, division]);

  const activeEv = seasonEvents.find((e) => e.event_id === eventId) ?? null;
  const activeStadium = useMemo(
    () => (activeEv ? resolveStadium(activeEv.city_state || activeEv.event_name) : null),
    [activeEv],
  );

  useEffect(() => {
    if (activeEv) {
      setRoof(activeEv.roof_type);
      setWeather(activeEv.weather_summary);
      setDirt(activeEv.dirt_notes);
    }
  }, [activeEv]);

  const sessResults = useMemo(
    () =>
      results
        .filter((r) => r.session_id === sessionId)
        .sort((a, b) => a.position - b.position),
    [results, sessionId],
  );

  const totalStaged =
    stagedResultPatches.length + Object.keys(stagedEventMeta).length + stagedAliases.length;

  const patchJson = useMemo(
    () => buildPatchExportJson(stagedResultPatches, stagedEventMeta, stagedAliases),
    [stagedResultPatches, stagedEventMeta, stagedAliases],
  );

  const flash = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(""), 2800);
  };

  const handleExportPatch = () => {
    downloadTextFile(patchJson, "sxstats_overrides_patch.json", "application/json");
  };

  const handleInspectRider = useCallback(
    (riderId: string) => openDrawer({ kind: "rider", riderId }),
    [openDrawer],
  );

  const oems = useMemo(
    () => ["ALL", ...Array.from(new Set(results.map((r) => r.oem))).sort()],
    [results],
  );
  const explored = useMemo(() => {
    return results.filter((r) => {
      if (expOem !== "ALL" && r.oem !== expOem) return false;
      if (expStatus !== "ALL" && r.status !== expStatus) return false;
      if (
        expMainOnly &&
        !(r.session_id.endsWith("main_event") || r.session_id.endsWith("tc_overall"))
      ) {
        return false;
      }
      return true;
    });
  }, [results, expOem, expStatus, expMainOnly]);

  const expCols = useMemo<ColumnDef<ResultRow, unknown>[]>(
    () => [
      { header: "Event", accessorKey: "event_id", cell: (c) => <span className="font-mono-tab" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue())}</span> },
      { header: "Div", accessorKey: "championship_division" },
      { header: "Pos", accessorKey: "position", cell: (c) => <span className="font-mono-tab font-semibold">{String(c.getValue())}</span> },
      {
        header: "Rider",
        accessorKey: "rider_name",
        cell: (c) => {
          const r = c.row.original;
          return (
            <button
              type="button"
              onClick={() => handleInspectRider(r.rider_id)}
              className="flex cursor-pointer items-center gap-2 text-left hover:underline"
            >
              <NumberPlate number={r.bike_number || r.position} oem={r.oem} division={r.championship_division} size="xs" />
              <span className="font-semibold">{String(c.getValue())}</span>
            </button>
          );
        },
      },
      { header: "OEM", accessorKey: "oem", cell: (c) => <OemBadge oem={String(c.getValue())} /> },
      { header: "Team", accessorKey: "team", cell: (c) => <span className="inline-block max-w-[180px] truncate align-bottom" style={{ color: "var(--sx-ink-2)" }}>{String(c.getValue() || "—")}</span> },
      { header: "Pts", accessorKey: "points_earned", cell: (c) => <span className="font-mono-tab">{String(c.getValue())}</span> },
      { header: "HS", accessorKey: "holeshot", cell: (c) => (c.getValue() ? <Pill tone="neutral">HS</Pill> : null) },
      { header: "Note", accessorKey: "penalty_note", cell: (c) => <span className="text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>{String(c.getValue() || "")}</span> },
    ],
    [handleInspectRider],
  );

  if (season === PRESEASON_SEASON) {
    return <PreSeasonEmptyState feature="2027 Data Studio" />;
  }

  return (
    <div>
      <PageHeader
        subtitle="Browser-staged result overrides, venue & alias metadata manager (with stadiums.ts preview), and export tools"
        pills={savedToast ? <Pill tone="green">{savedToast}</Pill> : undefined}
      />

      {/* Persistent Staging Summary Bar */}
      <div className="sx-card mb-5 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="sx-kicker">Local Staging Queue</span>
            <Pill tone={totalStaged > 0 ? "blue" : "neutral"}>
              {totalStaged} staged edit{totalStaged === 1 ? "" : "s"}
            </Pill>
            {stagedResultPatches.length > 0 ? (
              <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                {stagedResultPatches.length} results
              </span>
            ) : null}
            {Object.keys(stagedEventMeta).length > 0 ? (
              <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                {Object.keys(stagedEventMeta).length} events
              </span>
            ) : null}
            {stagedAliases.length > 0 ? (
              <span className="font-mono-tab text-[11px]" style={{ color: "var(--sx-ink-3)" }}>
                {stagedAliases.length} aliases
              </span>
            ) : null}
          </div>
          <p className="text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
            Edits persist in <code className="font-mono-tab" style={{ color: "var(--sx-ink)" }}>localStorage</code> and overlay immediately. Export JSON to commit into <code className="font-mono-tab" style={{ color: "var(--sx-ink)" }}>data/overrides/</code>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={totalStaged === 0}
            onClick={handleExportPatch}
            className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12px] font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            Export Patch JSON
          </button>
          <button
            type="button"
            disabled={totalStaged === 0}
            onClick={() => {
              resetStagedOverrides();
              flash("Cleared staged edits");
            }}
            className="sx-btn-ghost inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium"
            style={{ color: "var(--sx-ink-2)" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      <SegmentedTabs
        tabs={[
          { id: "overrides", label: "Result Overrides" },
          { id: "metadata", label: "Metadata & Aliases" },
          { id: "explorer", label: "Export & Explorer" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "overrides" ? (
        <div className="space-y-5">
          <div className="sx-card grid gap-4 p-5 sm:grid-cols-3">
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Event</span>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {seasonEvents.map((e) => (
                  <option key={e.event_id} value={e.event_id}>
                    R{String(e.round_number).padStart(2, "0")} · {e.event_name.replace(/^\d{4}\s+/, "")}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Session</span>
              <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {evSessions.map((s) => (
                  <option key={s.session_id} value={s.session_id}>{s.session_name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Audit Note</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. AMA penalty / broadcast HS" className="sx-field w-full px-3.5 py-2.5 text-[13px]" />
            </label>
          </div>

          <div className="sx-card overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead
                className="text-[10.5px] font-semibold uppercase tracking-[0.07em]"
                style={{
                  background: "var(--sx-well)",
                  color: "var(--sx-ink-3)",
                  borderBottom: "1px solid var(--sx-divider-soft)",
                }}
              >
                <tr>
                  <th className="px-3.5 py-2.5">Pos</th>
                  <th className="px-3.5 py-2.5">Rider</th>
                  <th className="px-3.5 py-2.5">OEM</th>
                  <th className="px-3.5 py-2.5">Pts</th>
                  <th className="px-3.5 py-2.5">Holeshot</th>
                  <th className="px-3.5 py-2.5">Penalty / Note</th>
                  <th className="px-3.5 py-2.5">State</th>
                </tr>
              </thead>
              <tbody>
                {sessResults.map((r) => (
                  <tr
                    key={r.rider_id}
                    className="transition-colors hover:bg-[var(--sx-surface-wash)]"
                    style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}
                  >
                    <td className="font-mono-tab px-3.5 py-2.5 font-semibold" style={{ color: "var(--sx-ink)" }}>{r.position}</td>
                    <td className="px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleInspectRider(r.rider_id)}
                        className="flex cursor-pointer items-center gap-2 text-left hover:underline"
                      >
                        <NumberPlate number={r.bike_number || r.position} oem={r.oem} division={r.championship_division} size="xs" />
                        <span className="font-semibold" style={{ color: "var(--sx-ink)" }}>{r.rider_name}</span>
                      </button>
                    </td>
                    <td className="px-3.5 py-2.5"><OemBadge oem={r.oem} /></td>
                    <td className="px-3.5 py-2.5">
                      <input
                        type="number"
                        defaultValue={r.points_earned}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (val !== r.points_earned) {
                            upsertResultPatch({
                              session_id: sessionId,
                              rider_id: r.rider_id,
                              set: { points_earned: val },
                              reason: note,
                              updated_at_utc: new Date().toISOString(),
                            });
                            flash(`Updated ${r.rider_name} points`);
                          }
                        }}
                        className="sx-field font-mono-tab w-16 px-2.5 py-1 text-[12px]"
                      />
                    </td>
                    <td className="px-3.5 py-2.5">
                      <input
                        type="checkbox"
                        checked={r.holeshot}
                        onChange={(e) => {
                          upsertResultPatch({
                            session_id: sessionId,
                            rider_id: r.rider_id,
                            set: { holeshot: e.target.checked, holeshot_source: e.target.checked ? "manual" : "unknown" },
                            reason: note,
                            updated_at_utc: new Date().toISOString(),
                          });
                          flash(`Updated ${r.rider_name} holeshot`);
                        }}
                        className="sx-checkbox"
                      />
                    </td>
                    <td className="px-3.5 py-2.5">
                      <input
                        type="text"
                        defaultValue={r.penalty_note}
                        placeholder="Add note..."
                        onBlur={(e) => {
                          if (e.target.value !== r.penalty_note) {
                            upsertResultPatch({
                              session_id: sessionId,
                              rider_id: r.rider_id,
                              set: { penalty_note: e.target.value },
                              reason: note,
                              updated_at_utc: new Date().toISOString(),
                            });
                            flash(`Saved note for ${r.rider_name}`);
                          }
                        }}
                        className="sx-field w-48 px-2.5 py-1 text-[12px]"
                      />
                    </td>
                    <td className="px-3.5 py-2.5">
                      {r.has_manual_override ? (
                        <Pill tone="blue">Patched</Pill>
                      ) : (
                        <span className="text-[11px]" style={{ color: "var(--sx-ink-3)" }}>Raw</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "metadata" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="sx-card space-y-4 p-5">
            <SectionHeading title="Event Conditions" />
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Event</span>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="sx-field w-full px-3.5 py-2.5 text-[13px] font-medium">
                {seasonEvents.map((e) => (
                  <option key={e.event_id} value={e.event_id}>
                    R{String(e.round_number).padStart(2, "0")} · {e.event_name.replace(/^\d{4}\s+/, "")}
                  </option>
                ))}
              </select>
            </label>

            {/* stadiums.ts Canonical Venue Preview */}
            <div className="rounded-[16px] p-4" style={{ background: "var(--sx-well)" }}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="sx-kicker inline-flex items-center gap-1.5">
                  <MapPin className="h-3 w-3" />
                  stadiums.ts Canonical Venue Preview
                </span>
                {activeStadium ? (
                  <Pill tone="green">{activeStadium.shortCode}</Pill>
                ) : (
                  <Pill tone="amber">Unmapped</Pill>
                )}
              </div>
              {activeStadium ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <div className="font-display text-[20px] font-bold leading-tight" style={{ color: "var(--sx-ink)" }}>
                      {activeStadium.stadium}
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
                      {activeStadium.cityLabel}, {activeStadium.state}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-mono-tab text-[11.5px]" style={{ color: "var(--sx-ink-2)" }}>
                      {activeStadium.lat.toFixed(4)}, {activeStadium.lon.toFixed(4)}
                    </div>
                    <div className="mt-0.5 text-[11.5px]" style={{ color: "var(--sx-ink-3)" }}>
                      Default roof: <strong style={{ color: "var(--sx-ink)" }}>{activeStadium.roofHint}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                  No normalized stadium entry matched this event city yet.
                </p>
              )}
            </div>

            <label className="block">
              <span className="sx-kicker mb-1.5 block">Roof Type Override</span>
              <input value={roof} onChange={(e) => setRoof(e.target.value)} placeholder="Open / Dome / Retractable" className="sx-field w-full px-3.5 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Weather</span>
              <input value={weather} onChange={(e) => setWeather(e.target.value)} placeholder="e.g. 64F Clear / Mudder" className="sx-field w-full px-3.5 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Dirt / Track Notes</span>
              <textarea value={dirt} onChange={(e) => setDirt(e.target.value)} rows={3} className="sx-field w-full px-3.5 py-2.5 text-[13px]" />
            </label>
            <button
              type="button"
              onClick={() => {
                upsertEventMeta(eventId, { roof_type: roof, weather_summary: weather, dirt_notes: dirt, updated_at_utc: new Date().toISOString() });
                flash(`Staged metadata for ${eventId}`);
              }}
              className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              Stage Metadata
            </button>
          </div>

          <div className="sx-card space-y-4 p-5">
            <SectionHeading title="Rider Alias Mapping" />
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Raw Name</span>
              <input value={rawAlias} onChange={(e) => setRawAlias(e.target.value)} placeholder="e.g. E. Tomac" className="sx-field w-full px-3.5 py-2.5 text-[13px]" />
            </label>
            <label className="block">
              <span className="sx-kicker mb-1.5 block">Canonical rider_id</span>
              <input
                list="sx-rider-id-list"
                value={canonId}
                onChange={(e) => setCanonId(e.target.value)}
                placeholder="e.g. eli-tomac"
                className="sx-field w-full px-3.5 py-2.5 text-[13px]"
              />
              <datalist id="sx-rider-id-list">
                {(overview?.riders ?? []).map((r) => (
                  <option key={r.rider_id} value={r.rider_id}>{r.canonical_name}</option>
                ))}
              </datalist>
            </label>
            <button
              type="button"
              onClick={() => {
                if (!rawAlias.trim() || !canonId.trim()) return;
                upsertAlias({ raw_name: rawAlias.trim(), rider_id: canonId.trim(), note: "", updated_at_utc: new Date().toISOString() });
                setRawAlias("");
                setCanonId("");
                flash("Staged rider alias");
              }}
              className="sx-btn-primary inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              Stage Alias
            </button>

            <div className="rounded-[16px] p-4" style={{ background: "var(--sx-well)" }}>
              <div className="sx-kicker mb-2">Staged Aliases ({stagedAliases.length})</div>
              {stagedAliases.length ? (
                <ul className="space-y-1.5 text-[12px]" style={{ color: "var(--sx-ink-2)" }}>
                  {stagedAliases.map((a) => (
                    <li key={a.raw_name} className="font-mono-tab flex items-center justify-between gap-2">
                      <span>{a.raw_name}</span>
                      <span style={{ color: "var(--sx-ink-3)" }}>→ {a.rider_id}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12px]" style={{ color: "var(--sx-ink-3)" }}>
                  No rider alias overrides staged in this browser.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="sx-card flex flex-wrap items-end justify-between gap-4 p-5">
            <div className="flex flex-wrap items-end gap-4">
              <label className="block">
                <span className="sx-kicker mb-1.5 block">OEM</span>
                <select value={expOem} onChange={(e) => setExpOem(e.target.value)} className="sx-field px-3.5 py-2 text-[12.5px] font-medium">
                  {oems.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="sx-kicker mb-1.5 block">Status</span>
                <select value={expStatus} onChange={(e) => setExpStatus(e.target.value)} className="sx-field px-3.5 py-2 text-[12.5px] font-medium">
                  {["ALL", "FIN", "DNF", "DNS", "DQ"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="mb-2 flex cursor-pointer items-center gap-2 text-[12.5px] font-medium" style={{ color: "var(--sx-ink-2)" }}>
                <input type="checkbox" checked={expMainOnly} onChange={(e) => setExpMainOnly(e.target.checked)} className="sx-checkbox" />
                Points-paying mains only
              </label>
            </div>

            <button
              type="button"
              onClick={() => setShowPatchPreview((v) => !v)}
              className="sx-btn-ghost cursor-pointer px-3.5 py-2 text-[12px] font-medium"
              style={{ color: "var(--sx-ink-2)" }}
            >
              {showPatchPreview ? "Hide Patch JSON" : "Preview Patch JSON"}
            </button>
          </div>

          {showPatchPreview ? (
            <pre
              className="sx-card font-mono-tab overflow-x-auto p-4 text-[11.5px]"
              style={{ color: "var(--sx-ink-2)" }}
            >
              {patchJson}
            </pre>
          ) : null}

          <DataTable data={explored} columns={expCols} searchable searchPlaceholder="Search across results..." maxHeight={520} />
          <ExportBar rows={explored as unknown as Record<string, unknown>[]} filenameStem={`sxstats_export_${season}`} />
        </div>
      )}
    </div>
  );
}
