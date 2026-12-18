import rawSnapshot from "@/data/snapshot.json";
import { createEngine } from "./engine";
import type { Agent, MapInfo, Snapshot } from "./types";

/** Build-time data snapshot (regenerate with tools/export_static_data.py). */
export const SNAPSHOT = rawSnapshot as unknown as Snapshot;

export const AGENTS: Agent[] = SNAPSHOT.agents;
export const AGENTS_BY_NAME: Record<string, Agent> = Object.fromEntries(
  AGENTS.map((a) => [a.name, a])
);

/** Active pool first, then alphabetical. */
export const MAPS: MapInfo[] = [...SNAPSHOT.maps].sort(
  (a, b) =>
    Number(b.in_active_pool) - Number(a.in_active_pool) ||
    a.name.localeCompare(b.name)
);
export const MAPS_BY_NAME: Record<string, MapInfo> = Object.fromEntries(
  MAPS.map((m) => [m.name, m])
);
export const DEFAULT_MAP = MAPS.find((m) => m.in_active_pool)?.name ?? MAPS[0].name;

export const META = SNAPSHOT.meta;
export const PRESETS = SNAPSHOT.presets;
export const TEAM_COMPS = SNAPSHOT.team_comps;

export const engine = createEngine({
  agents: AGENTS,
  curatedOrder: SNAPSHOT.curated_order,
  meta: META.maps,
});

/** Case-insensitive map lookup for URL params and comp codes. */
export function resolveMap(name: string | null | undefined): string | null {
  if (!name) return null;
  const target = name.trim().toLowerCase();
  return MAPS.find((m) => m.name.toLowerCase() === target)?.name ?? null;
}

/** Keeps known agent names, drops duplicates, caps at 5. */
export function resolveAgents(names: string[]): string[] {
  const out: string[] = [];
  for (const raw of names) {
    const target = raw.trim().toLowerCase();
    const agent = AGENTS.find((a) => a.name.toLowerCase() === target);
    if (agent && !out.includes(agent.name)) out.push(agent.name);
  }
  return out.slice(0, 5);
}
