"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AGENTS,
  AGENTS_BY_NAME,
  DEFAULT_MAP,
  engine,
  MAPS,
  MAPS_BY_NAME,
  META,
  PRESETS,
  resolveAgents,
  resolveMap,
  TEAM_COMPS,
} from "@/lib/data";
import { decodeComp } from "@/lib/comp-code";
import type { Role } from "@/lib/types";
import { MapStrip } from "@/components/map-strip";
import { AgentGrid, filterRoster, RosterToolbar, type RosterSort } from "@/components/builder/agent-roster";
import { CompSheet } from "@/components/builder/comp-sheet";
import { Presets, ProComps } from "@/components/builder/comp-library";
import { AgentIcon, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

type Tab = "agents" | "pro" | "presets";

function sideLabel(map: { attack_sided?: boolean; defense_sided?: boolean }): string {
  if (map.attack_sided) return "Attacker-sided";
  if (map.defense_sided) return "Defender-sided";
  return "Balanced";
}

export function BuilderClient() {
  const [mapName, setMapName] = useState(DEFAULT_MAP);
  const [selected, setSelected] = useState<string[]>([]);
  const [urlReady, setUrlReady] = useState(false);
  const [tab, setTab] = useState<Tab>("agents");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [sort, setSort] = useState<RosterSort>("role");
  const searchRef = useRef<HTMLInputElement>(null);

  const map = MAPS_BY_NAME[mapName];
  const meta = engine.metaFor(mapName);
  const hasMeta = !!meta;
  const effectiveSort: RosterSort = sort === "tier" && !hasMeta ? "role" : sort;
  const selectedAgents = selected.map((n) => AGENTS_BY_NAME[n]).filter(Boolean);
  const thin = META.maps[mapName]?.thin_data ?? false;

  const score = useMemo(
    () => (selectedAgents.length > 0 ? engine.scoreComp(selectedAgents, mapName) : null),
    // selectedAgents is derived from `selected`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, mapName]
  );
  const suggestions = useMemo(
    () => (selected.length > 0 && selected.length < 5 ? engine.suggestAgents(selected, mapName, 3) : []),
    [selected, mapName]
  );

  const visible = filterRoster(AGENTS, meta, { query, role, sort: effectiveSort });
  const proComps = TEAM_COMPS.comps[mapName] ?? [];
  const presets = PRESETS.presets[mapName] ?? [];

  // Restore a shared comp from the URL once, on load (?code= or ?map=&agents=).
  // The page is prerendered without it, so this has to run client-side.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const decoded = code ? decodeComp(code) : null;
    const nextMap = decoded ? resolveMap(decoded.map) : resolveMap(params.get("map"));
    const nextAgents = decoded
      ? resolveAgents(decoded.agents)
      : resolveAgents((params.get("agents") ?? "").split(",").filter(Boolean));
    /* eslint-disable react-hooks/set-state-in-effect -- syncing from the URL, an external system */
    if (nextMap) setMapName(nextMap);
    if (nextAgents.length > 0) setSelected(nextAgents);
    setUrlReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Keep the address bar shareable
  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams({ map: mapName });
    if (selected.length > 0) params.set("agents", selected.join(","));
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  }, [mapName, selected, urlReady]);

  // Keyboard: "/" search, Backspace removes the last pick
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const typing =
        target?.closest("input, textarea, select, [contenteditable='true']") != null;
      if (typing) return;
      if (e.key === "/") {
        e.preventDefault();
        setTab("agents");
        requestAnimationFrame(() => searchRef.current?.focus());
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setSelected((prev) => prev.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleAgent(name: string) {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : prev.length < 5 ? [...prev, name] : prev
    );
  }

  function addFirstMatch() {
    const first = visible.find((a) => !selected.includes(a.name));
    if (first && selected.length < 5) {
      toggleAgent(first.name);
      setQuery("");
    }
  }

  function loadComp(mapForComp: string, names: string[]): boolean {
    const resolvedMap = resolveMap(mapForComp);
    const resolved = resolveAgents(names);
    if (!resolvedMap || resolved.length !== names.length) return false;
    setMapName(resolvedMap);
    setSelected(resolved);
    return true;
  }

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "agents", label: "Agents", count: AGENTS.length },
    { id: "pro", label: "Pro comps", count: proComps.length },
    { id: "presets", label: "Presets", count: presets.length },
  ];

  return (
    <div className="relative isolate">
      {/* Selected map's art as page context */}
      {map?.splash && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={map.name}
          src={map.splash}
          alt=""
          aria-hidden
          crossOrigin="anonymous"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[340px] w-full object-cover opacity-[0.16] saturate-50 [mask-image:linear-gradient(180deg,#000_10%,transparent)]"
        />
      )}

      <div className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 lg:pb-16">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pt-6 pb-3">
          <h1 className="font-display text-[40px] leading-none font-bold tracking-[0.01em] uppercase sm:text-[52px]">
            <span className="sr-only">Comp builder: </span>
            {mapName}
          </h1>
          <p className="num flex flex-wrap gap-x-2 pb-1 text-[12px] text-fg-3 [&>span]:whitespace-nowrap">
            {map?.sites && <span>{map.sites}</span>}
            {map && <span>· {sideLabel(map)}</span>}
            {hasMeta ? (
              <span className={thin ? "text-accent-strong" : undefined}>
                · {thin ? "thin ranked sample" : `ranked stats ${META.last_updated ?? ""}`}
              </span>
            ) : (
              <span>· no ranked stats (out of pool)</span>
            )}
          </p>
        </header>

        <MapStrip maps={MAPS} selected={mapName} onSelect={setMapName} />

        <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px] xl:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-label="Pick agents" className="min-w-0">
            <div role="tablist" aria-label="Pick from" className="flex border-b border-line">
              {tabs.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`panel-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "relative flex items-baseline gap-1.5 pt-1 pb-2.5 font-display text-[16px] font-semibold tracking-[0.03em] uppercase transition-colors",
                    i === 0 ? "pr-3" : "px-3",
                    tab === t.id ? "text-fg" : "text-fg-3 hover:text-fg-2"
                  )}
                >
                  {t.label}
                  <span className="num text-[11px] font-normal text-fg-3">{t.count}</span>
                  {tab === t.id && (
                    <span aria-hidden className={cn("absolute right-3 -bottom-px h-[2px] bg-accent", i === 0 ? "left-0" : "left-3")} />
                  )}
                </button>
              ))}
            </div>

            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-4">
              {tab === "agents" && (
                <>
                  <RosterToolbar
                    agents={AGENTS}
                    query={query}
                    onQuery={setQuery}
                    role={role}
                    onRole={setRole}
                    sort={effectiveSort}
                    onSort={setSort}
                    searchRef={searchRef}
                    onSubmitSearch={addFirstMatch}
                    hasMeta={hasMeta}
                  />
                  {selected.length >= 5 && (
                    <p className="mt-3 text-[13px] text-fg-3">
                      Lineup full. Remove a pick from the sheet (or press <span className="kbd">⌫</span>) to swap.
                    </p>
                  )}
                  <div className="mt-4">
                    <AgentGrid
                      agents={visible}
                      grouped={effectiveSort === "role" && !role && !query}
                      selected={selected}
                      meta={meta}
                      onToggle={toggleAgent}
                    />
                  </div>
                  {hasMeta && (
                    <p className="mt-5 text-[13px] leading-relaxed text-fg-3">
                      Tier and win rate are {META.series ?? "ranked"} stats for {mapName}.{" "}
                      {thin && "This map has a thin sample, so treat outlier win rates with caution."}
                    </p>
                  )}
                </>
              )}
              {tab === "pro" && (
                <ProComps
                  comps={proComps}
                  mapName={mapName}
                  eventWindow={TEAM_COMPS.event_window}
                  patch={TEAM_COMPS.patch}
                  selected={selected}
                  onLoad={(names) => setSelected(resolveAgents(names))}
                />
              )}
              {tab === "presets" && (
                <Presets
                  presets={presets}
                  mapName={mapName}
                  series={PRESETS.series}
                  selected={selected}
                  onLoad={(names) => setSelected(resolveAgents(names))}
                />
              )}
            </div>
          </section>

          <aside
            id="comp-sheet"
            aria-label="Comp sheet"
            className="min-w-0 scroll-mt-20 lg:sticky lg:top-[72px] lg:max-h-[calc(100dvh-88px)] lg:overflow-y-auto"
          >
            {map && (
              <CompSheet
                map={map}
                agents={selectedAgents}
                score={score}
                suggestions={suggestions}
                onRemove={toggleAgent}
                onClear={() => setSelected([])}
                onAdd={toggleAgent}
                onLoadCode={loadComp}
              />
            )}
          </aside>
        </div>
      </div>

      {/* Mobile: the sheet sits below the roster, so keep the lineup and score in reach */}
      <div className="sticky bottom-0 z-30 border-t border-line bg-ink-950/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden">
        <a href="#comp-sheet" className="flex items-center gap-3" aria-label="Jump to the comp sheet">
          <span className="flex gap-1">
            {Array.from({ length: 5 }, (_, i) =>
              selectedAgents[i] ? (
                <AgentIcon key={selectedAgents[i].name} agent={selectedAgents[i]} size={34} />
              ) : (
                <span key={i} className="size-[34px] border border-dashed border-line-strong" />
              )
            )}
          </span>
          <span className="ml-auto flex items-center gap-2">
            {score ? (
              <>
                <span className="num text-[22px] leading-none">{score.score}</span>
                <TierBadge tier={score.grade} size="md" />
              </>
            ) : (
              <span className="text-[13px] text-fg-3">{selected.length}/5</span>
            )}
          </span>
        </a>
      </div>
    </div>
  );
}
