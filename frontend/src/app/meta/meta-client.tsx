"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AGENTS, AGENTS_BY_NAME, engine, MAPS, META, resolveMap } from "@/lib/data";
import { builderHref } from "@/lib/paths";
import type { RatedMetaEntry, Role } from "@/lib/types";
import { ROLE_ORDER } from "@/lib/types";
import { Icon } from "@/components/icon";
import { MapStrip } from "@/components/map-strip";
import { AgentIcon, roleColor, ROLE_SHORT, Segmented, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

const META_MAPS = MAPS.filter((m) => META.maps[m.name]);
const DEFAULT = META_MAPS.find((m) => m.in_active_pool)?.name ?? META_MAPS[0]?.name ?? "";

const TIERS = [
  { key: "S", desc: "Top performers" },
  { key: "A", desc: "Strong" },
  { key: "B", desc: "Viable" },
  { key: "C", desc: "Niche" },
  { key: "NR", desc: "No stats" },
] as const;
const TIER_RANK: Record<string, number> = { S: 0, A: 1, B: 2, C: 3, NR: 4 };

type View = "tiers" | "table";
type SortKey = "tier" | "name" | "role" | "win_rate" | "pick_rate" | "composite";

export function MetaClient() {
  const [mapName, setMapName] = useState(DEFAULT);
  const [view, setView] = useState<View>("tiers");
  const [role, setRole] = useState<Role | null>(null);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("tier");
  const [sortDesc, setSortDesc] = useState(false);
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const fromUrl = resolveMap(new URLSearchParams(window.location.search).get("map"));
    /* eslint-disable react-hooks/set-state-in-effect -- syncing from the URL, an external system */
    if (fromUrl && META.maps[fromUrl]) setMapName(fromUrl);
    setUrlReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (urlReady) window.history.replaceState(null, "", `${window.location.pathname}?map=${encodeURIComponent(mapName)}`);
  }, [mapName, urlReady]);

  const mapMeta = META.maps[mapName];
  const entries = useMemo(() => [...(engine.metaFor(mapName)?.values() ?? [])], [mapName]);
  const maxPick = Math.max(1, ...entries.map((e) => e.pick_rate ?? 0));

  const q = query.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    const agent = AGENTS_BY_NAME[e.name];
    return (!role || agent?.role === role) && (!q || e.name.toLowerCase().includes(q));
  });

  function setSort(key: SortKey) {
    if (key === sortKey) setSortDesc(!sortDesc);
    else {
      setSortKey(key);
      setSortDesc(key === "win_rate" || key === "pick_rate" || key === "composite");
    }
  }

  const rows = [...filtered].sort((a, b) => {
    const dir = sortDesc ? -1 : 1;
    const nullLast = (x: number | null, y: number | null) =>
      x == null && y == null ? 0 : x == null ? 1 : y == null ? -1 : dir * (x - y);
    switch (sortKey) {
      case "name":
        return dir * a.name.localeCompare(b.name);
      case "role":
        return (
          dir *
            (ROLE_ORDER.indexOf(AGENTS_BY_NAME[a.name]?.role as Role) -
              ROLE_ORDER.indexOf(AGENTS_BY_NAME[b.name]?.role as Role)) || a.name.localeCompare(b.name)
        );
      case "win_rate":
      case "pick_rate":
      case "composite":
        return nullLast(a[sortKey], b[sortKey]) || a.name.localeCompare(b.name);
      default:
        return (
          dir * (TIER_RANK[a.tier] - TIER_RANK[b.tier]) ||
          (b.composite ?? -1) - (a.composite ?? -1) ||
          a.name.localeCompare(b.name)
        );
    }
  });

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pt-6 pb-3">
        <h1 className="font-display text-[40px] leading-none font-bold tracking-[0.01em] uppercase sm:text-[52px]">
          {mapName} <span className="text-fg-3">meta</span>
        </h1>
        <p className="num pb-1 text-[12px] text-fg-3">
          {META.series} · updated {META.last_updated}
        </p>
      </header>

      <MapStrip maps={META_MAPS} selected={mapName} onSelect={setMapName} />

      {mapMeta?.thin_data && (
        <p className="mt-3 flex items-start gap-2 border-l-2 border-accent bg-accent/5 px-3 py-2 text-[14px] text-fg-2">
          <Icon name="warning" size={16} className="mt-0.5 shrink-0 text-accent-strong" />
          {mapName} has a thin ranked sample. Treat outlier win rates with caution.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "tiers", label: "Tier list" },
            { value: "table", label: "Table" },
          ]}
        />
        <Segmented
          label="Filter by role"
          value={role ?? "all"}
          onChange={(v) => setRole(v === "all" ? null : (v as Role))}
          options={[
            { value: "all", label: "All roles" },
            ...ROLE_ORDER.map((r) => ({
              value: r,
              title: `${r}s`,
              label: (
                <>
                  <span aria-hidden className="size-2 shrink-0" style={{ background: roleColor(r) }} />
                  <span className="hidden md:inline">{r}</span>
                  <span className="num text-[11px] md:hidden">{ROLE_SHORT[r]}</span>
                </>
              ),
            })),
          ]}
        />
        <label className="flex h-8 min-w-0 flex-1 basis-40 items-center border border-line bg-ink-900 focus-within:border-fg-3 sm:ml-auto sm:max-w-56">
          <Icon name="search" size={15} className="ml-2.5 shrink-0 text-fg-3" />
          <span className="sr-only">Search agents</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search agents"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] outline-none placeholder:text-fg-3"
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="mt-6 border border-dashed border-line px-4 py-10 text-center text-[14px] text-fg-3">
          No agent matches these filters.
        </p>
      ) : view === "tiers" ? (
        <TierList entries={filtered} mapName={mapName} />
      ) : (
        <MetaTable
          rows={rows}
          mapName={mapName}
          maxPick={maxPick}
          sortKey={sortKey}
          sortDesc={sortDesc}
          onSort={setSort}
        />
      )}

      <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-fg-3">
        Tier comes from a composite score: win rate, plus up to 8 points for pick rate relative to the
        most-picked agent on the map, plus 3 points when the map is in the agent&apos;s curated map pool.
        S ≥ 56, A ≥ 52, B ≥ 49, otherwise C. Agents with no games on the map are not rated. Select an
        agent to open the builder with them locked in. {AGENTS.length} agents in this build.
      </p>
    </div>
  );
}

/* ── Tier list ─────────────────────────────────────────────────────────── */

function TierList({ entries, mapName }: { entries: RatedMetaEntry[]; mapName: string }) {
  return (
    <div className="mt-5 border-t border-line">
      {TIERS.map(({ key, desc }) => {
        const list = entries
          .filter((e) => e.tier === key)
          .sort((a, b) => (b.composite ?? -1) - (a.composite ?? -1) || a.name.localeCompare(b.name));
        if (list.length === 0) return null;
        return (
          <section key={key} className="grid grid-cols-[64px_1fr] border-b border-line sm:grid-cols-[96px_1fr]" aria-label={`${key} tier`}>
            <div className="flex flex-col items-start gap-1.5 border-r border-line py-3 pr-3">
              <TierBadge tier={key} size="md" />
              <span className="text-[12px] leading-tight text-fg-3">{desc}</span>
            </div>
            <ul className="flex flex-wrap gap-1.5 py-3 pl-3">
              {list.map((e) => (
                <li key={e.name} className="max-sm:w-full">
                  <AgentChip entry={e} mapName={mapName} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function AgentChip({ entry, mapName }: { entry: RatedMetaEntry; mapName: string }) {
  const agent = AGENTS_BY_NAME[entry.name];
  const rated = entry.tier !== "NR";
  return (
    <Link
      href={builderHref(mapName, [entry.name])}
      title={`Build a ${mapName} comp around ${entry.name}`}
      className={cn(
        "group frame cut-sm flex w-[184px] items-center max-sm:w-full gap-2.5 bg-ink-900 py-1.5 pr-2 pl-1.5 transition-colors hover:bg-ink-800 [--frame-line:var(--color-line)] hover:[--frame-line:var(--color-line-strong)]",
        !rated && "opacity-60"
      )}
    >
      <AgentIcon agent={agent} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[14px] leading-tight font-semibold">{entry.name}</span>
        <span className="num mt-0.5 block text-[11px] text-fg-3">
          {rated ? (
            <>
              <span className="text-fg-2">{entry.win_rate?.toFixed(1)}</span> WR ·{" "}
              <span className="text-fg-2">{entry.pick_rate?.toFixed(1)}</span> PR
            </>
          ) : (
            "no games"
          )}
        </span>
      </span>
    </Link>
  );
}

/* ── Table ─────────────────────────────────────────────────────────────── */

function MetaTable({
  rows,
  mapName,
  maxPick,
  sortKey,
  sortDesc,
  onSort,
}: {
  rows: RatedMetaEntry[];
  mapName: string;
  maxPick: number;
  sortKey: SortKey;
  sortDesc: boolean;
  onSort: (key: SortKey) => void;
}) {
  const head = (key: SortKey, label: string, align: "left" | "right" = "left", className?: string) => (
    <th
      scope="col"
      aria-sort={sortKey === key ? (sortDesc ? "descending" : "ascending") : "none"}
      className={cn("py-2 font-normal", align === "right" ? "text-right" : "text-left", className)}
    >
      <button
        type="button"
        onClick={() => onSort(key)}
        className={cn(
          "inline-flex items-center gap-1 font-display text-[13px] font-semibold tracking-[0.04em] uppercase transition-colors",
          sortKey === key ? "text-fg" : "text-fg-3 hover:text-fg-2"
        )}
      >
        {label}
        <span aria-hidden className="num w-2 text-[10px]">
          {sortKey === key ? (sortDesc ? "↓" : "↑") : ""}
        </span>
      </button>
    </th>
  );

  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse">
        <thead className="border-b border-line-strong">
          <tr>
            {head("tier", "Tier", "left", "w-16")}
            {head("name", "Agent")}
            {head("role", "Role", "left", "w-24")}
            {head("win_rate", "Win rate", "left", "w-[30%]")}
            {head("pick_rate", "Pick rate", "left", "w-[22%]")}
            {head("composite", "Score", "right", "w-16")}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const agent = AGENTS_BY_NAME[e.name];
            const rated = e.tier !== "NR" && e.win_rate != null;
            const delta = rated ? e.win_rate! - 50 : 0;
            return (
              <tr key={e.name} className="group border-b border-line hover:bg-ink-900">
                <td className="py-1.5">
                  <TierBadge tier={e.tier} />
                </td>
                <td className="py-1.5">
                  <Link
                    href={builderHref(mapName, [e.name])}
                    className="flex items-center gap-2.5 font-semibold hover:text-accent-strong"
                    title={`Build a ${mapName} comp around ${e.name}`}
                  >
                    <AgentIcon agent={agent} size={30} />
                    {e.name}
                  </Link>
                </td>
                <td className="num py-1.5 text-[12px]" style={{ color: roleColor(agent?.role ?? "") }}>
                  {ROLE_SHORT[agent?.role ?? ""] ?? "—"}
                </td>
                <td className="py-1.5 pr-4">
                  {rated ? (
                    <div className="flex items-center gap-3">
                      <span className="num w-11 text-right text-[13px]">{e.win_rate!.toFixed(1)}</span>
                      {/* Diverging bar around 50%: right = above even, left = below (±15 pts full scale) */}
                      <span className="relative h-2 flex-1 bg-ink-800" aria-hidden>
                        <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
                        <span
                          className={cn("absolute inset-y-0", delta >= 0 ? "left-1/2 bg-fg-2" : "right-1/2 bg-fg-3/60")}
                          style={{ width: `${Math.min(50, (Math.abs(delta) / 15) * 50)}%` }}
                        />
                      </span>
                      <span className={cn("num w-10 text-[11px]", delta >= 0 ? "text-fg-2" : "text-fg-3")}>
                        {delta >= 0 ? "+" : "−"}
                        {Math.abs(delta).toFixed(1)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[13px] text-fg-3">no games</span>
                  )}
                </td>
                <td className="py-1.5 pr-4">
                  {rated && e.pick_rate != null ? (
                    <div className="flex items-center gap-3">
                      <span className="num w-10 text-right text-[13px]">{e.pick_rate.toFixed(1)}</span>
                      <span className="relative h-2 flex-1 bg-ink-800" aria-hidden>
                        <span className="absolute inset-y-0 left-0 bg-fg-2" style={{ width: `${(e.pick_rate / maxPick) * 100}%` }} />
                      </span>
                    </div>
                  ) : (
                    <span className="text-[13px] text-fg-3">—</span>
                  )}
                </td>
                <td className="num py-1.5 text-right text-[13px] text-fg-2">
                  {e.composite != null ? e.composite.toFixed(1) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-fg-3">
        Win-rate bar is centred on 50%; full width is ±15 points. Pick-rate bar is relative to the most-picked
        agent on {mapName} (<span className="num">{maxPick.toFixed(1)}%</span>).
      </p>
    </div>
  );
}
