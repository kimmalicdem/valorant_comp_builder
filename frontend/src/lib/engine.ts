/**
 * Comp engine: runs entirely in the browser.
 *
 * TypeScript port of app/services/scoring.py (scoring engine V4) and
 * app/services/suggestion_service.py. Per-map meta tiers are precomputed by
 * tools/export_static_data.py with app/services/meta_service.py, so this file
 * only looks them up. Breakdown numbers and suggestion rankings match the
 * Python implementation. On top of the port it itemizes the penalties, which
 * the Python engine only reports as a total.
 *
 * Pure module (type-only imports) so it can be checked against the Python
 * engine from plain Node.
 */
import type {
  Agent,
  Grade,
  MapMeta,
  Penalty,
  RatedMetaEntry,
  ScoreResult,
  Suggestion,
  Tier,
} from "./types";

export type EngineData = {
  agents: Agent[];
  /** data/agents.json order: the suggestion tie-break order. */
  curatedOrder: string[];
  meta: Record<string, MapMeta>;
};

/* ── Tag / utility groups (scoring.py) ──────────────────────────────────── */
const RECON_UTIL = new Set([
  "recon-bolt", "drone", "haunt", "camera", "tripwire", "trademark",
  "prowler", "trailblazer", "sonic-sensor", "alarmbot", "recon",
]);
const FLASH_UTIL = new Set(["flash", "paranoia", "blind"]);
const POST_PLANT_UTIL = new Set([
  "nanoswarm", "snake-bite", "shock-dart", "orbital", "molotov",
  "grenades", "razorvine", "guided-salvo", "post-plant",
]);
const VISION_BLOCK = new Set(["smokes", "wall", "orb", "cove", "cascade"]);
const ANCHOR_TAGS = new Set(["anchor", "site-control"]);
const FLANK_TAGS = new Set(["flank-control"]);
const ZONE_TAGS = new Set(["defensive", "zone-control"]);
const ZONE_UTIL = new Set(["wall", "walls", "barrier"]);

/* suggestion_service.py uses slightly narrower recon / post-plant sets */
const SUGGEST_RECON_UTIL = new Set([...RECON_UTIL].filter((u) => u !== "recon"));
const SUGGEST_POST_PLANT_UTIL = new Set(
  [...POST_PLANT_UTIL].filter((u) => u !== "post-plant")
);

const ROLE_DEFAULT_UTIL: Record<string, string[]> = {
  Controller: ["smokes"],
  Initiator: ["recon", "flash"],
  Sentinel: ["tripwire"],
  Duelist: [],
};
const ROLE_DEFAULT_TAGS: Record<string, string[]> = {
  Controller: ["smokes"],
  Initiator: ["information"],
  Sentinel: ["anchor", "flank-control"],
  Duelist: ["entry", "aggressive"],
};

function overlaps(a: Iterable<string>, b: Set<string>): boolean {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

/** Real utility data; role defaults only when the agent has none at all. */
function effectiveUtil(agent: Agent): string[] {
  return agent.utility.length > 0 ? agent.utility : ROLE_DEFAULT_UTIL[agent.role] ?? [];
}

/** Real synergy tags; role defaults only when the agent has none at all. */
function effectiveTags(agent: Agent): string[] {
  return agent.synergy_tags.length > 0
    ? agent.synergy_tags
    : ROLE_DEFAULT_TAGS[agent.role] ?? [];
}

/* ── Meta lookups ───────────────────────────────────────────────────────── */

export function createEngine(data: EngineData) {
  const byName = new Map(data.agents.map((a) => [a.name, a]));
  const metaLoaded = Object.keys(data.meta).length > 0;

  const metaIndex = new Map<string, Map<string, RatedMetaEntry>>();
  for (const [map, mapMeta] of Object.entries(data.meta)) {
    const flat = new Map<string, RatedMetaEntry>();
    for (const [tier, entries] of Object.entries(mapMeta.tiers)) {
      for (const entry of entries) flat.set(entry.name, { ...entry, tier: tier as Tier });
    }
    metaIndex.set(map, flat);
  }

  function metaFor(map: string): Map<string, RatedMetaEntry> | undefined {
    return metaIndex.get(map);
  }

  /** S/A/B/C on this map, or null when the agent has no stats there. */
  function tierOf(name: string, map: string): Tier | null {
    const entry = metaIndex.get(map)?.get(name);
    if (!entry || entry.tier === "NR") return null;
    return entry.tier;
  }

  /** Builder badge: good_maps profile OR S/A tier (thin-data maps: good_maps only). */
  function isMetaPick(name: string, map: string): boolean {
    const entry = metaIndex.get(map)?.get(name);
    if (entry) return entry.meta_pick;
    return byName.get(name)?.good_maps.includes(map) ?? false;
  }

  /* ── Scoring (scoring.py::score_comp) ─────────────────────────────────── */

  function scoreComp(agents: Agent[], map: string): ScoreResult {
    const breakdown: Record<string, number> = {};
    const roles = agents.map((a) => a.role);
    const duelists = roles.filter((r) => r === "Duelist").length;

    const tagSet = new Set<string>();
    const utilSet = new Set<string>();
    for (const a of agents) {
      effectiveTags(a).forEach((t) => tagSet.add(t));
      effectiveUtil(a).forEach((u) => utilSet.add(u));
    }

    const hasSmokes = agents.some(
      (a) => a.role === "Controller" && overlaps(effectiveUtil(a), VISION_BLOCK)
    );
    const hasRecon = overlaps(utilSet, RECON_UTIL);
    const hasFlash = overlaps(utilSet, FLASH_UTIL);
    const hasPostPlant = overlaps(utilSet, POST_PLANT_UTIL);
    const hasEntry = tagSet.has("entry");
    const hasAggressive = tagSet.has("aggressive");
    const hasAnchor = overlaps(tagSet, ANCHOR_TAGS);
    const hasFlank = overlaps(tagSet, FLANK_TAGS);
    const hasZone = overlaps(tagSet, ZONE_TAGS) || overlaps(utilSet, ZONE_UTIL);

    // 1. Role Balance (25)
    let role = 0;
    if (roles.includes("Controller")) role += 8;
    if (roles.includes("Initiator")) role += 6;
    if (roles.includes("Sentinel")) role += 6;
    if (duelists >= 1 && duelists <= 2) role += 5;
    else if (duelists === 0) role += 2;
    breakdown["Role Balance"] = Math.min(role, 25);

    // 2. Map Fit (20): good_maps match OR S/A meta tier on the map
    let mapFit = 0;
    for (const a of agents) {
      if (a.good_maps.includes(map)) mapFit += 4;
      else if (metaLoaded) {
        const t = tierOf(a.name, map);
        if (t === "S" || t === "A") mapFit += 4;
      }
    }
    breakdown["Map Fit"] = Math.min(mapFit, 20);

    // 3. Agent Synergy (20): complementary combos
    let syn = 0;
    if (hasEntry && hasFlash) syn += 5;
    if (hasSmokes && hasEntry) syn += 5;
    if (hasRecon && hasEntry) syn += 4;
    if (hasAnchor && hasFlank) syn += 3;
    if (hasPostPlant && hasZone) syn += 3;
    breakdown["Agent Synergy"] = Math.min(syn, 20);

    // 4. Utility Coverage (15)
    let util = 0;
    if (hasSmokes) util += 5;
    if (hasRecon) util += 4;
    if (hasFlash) util += 3;
    if (hasPostPlant) util += 3;
    breakdown["Utility Coverage"] = Math.min(util, 15);

    // 5. Attack Strength (10)
    let atk = 0;
    if (hasEntry) atk += 5;
    if (hasAggressive) atk += 3;
    if (hasFlash) atk += 2;
    breakdown["Attack Strength"] = Math.min(atk, 10);

    // 6. Defense Strength (10)
    let dfn = 0;
    if (hasAnchor) dfn += 4;
    if (hasZone) dfn += 3;
    if (hasFlank) dfn += 3;
    breakdown["Defense Strength"] = Math.min(dfn, 10);

    // Penalties (soft, capped at -20)
    const penalties: Penalty[] = [];
    const pen = (cond: boolean, points: number, reason: string) => {
      if (cond) penalties.push({ reason, points });
    };
    pen(!roles.includes("Controller"), -10, "No Controller");
    pen(!roles.includes("Initiator"), -6, "No Initiator");
    pen(!roles.includes("Sentinel"), -6, "No Sentinel");
    pen(duelists === 3, -4, "Three Duelists");
    pen(duelists >= 4, -8, `${duelists} Duelists`);
    pen(!hasSmokes, -6, "No smokes or vision block");
    pen(!hasRecon, -4, "No recon");
    pen(!hasFlash, -3, "No flashes");
    pen(!hasEntry, -3, "No entry threat");
    const penTotal = Math.max(
      penalties.reduce((sum, p) => sum + p.points, 0),
      -20
    );
    breakdown["Penalties"] = penTotal;

    const total = Object.values(breakdown).reduce((s, v) => s + v, 0);
    const score = Math.max(0, Math.min(100, total));

    return {
      map,
      score,
      grade: gradeOf(score),
      label: labelOf(score),
      breakdown,
      penalties,
      agents: agents.map((a) => ({
        name: a.name,
        role: a.role,
        on_meta: isMetaPick(a.name, map),
        tier: tierOf(a.name, map),
      })),
    };
  }

  /* ── Suggestions (suggestion_service.py::suggest_agents) ─────────────── */

  const profiles = data.curatedOrder
    .map((n) => byName.get(n))
    .filter((a): a is Agent => !!a && a.curated);

  function suggestAgents(selectedNames: string[], map: string, topN = 3): Suggestion[] {
    const profileNames = new Set(profiles.map((p) => p.name));
    const selected = selectedNames
      .filter((n) => profileNames.has(n))
      .map((n) => byName.get(n)!);
    if (selected.length === 0 || selected.length >= 5) return [];

    // What the current selection already covers (raw data, no role defaults)
    const roles = selected.map((a) => a.role);
    const tags = new Set<string>();
    const util = new Set<string>();
    for (const a of selected) {
      a.synergy_tags.forEach((t) => tags.add(t));
      a.utility.forEach((u) => util.add(u));
    }
    const state = {
      duelists: roles.filter((r) => r === "Duelist").length,
      hasController: roles.includes("Controller"),
      hasInitiator: roles.includes("Initiator"),
      hasSentinel: roles.includes("Sentinel"),
      hasSmokes: selected.some(
        (a) => a.role === "Controller" && overlaps(a.utility, VISION_BLOCK)
      ),
      hasRecon: overlaps(util, SUGGEST_RECON_UTIL),
      hasFlash: overlaps(util, FLASH_UTIL),
      hasPostPlant: overlaps(util, SUGGEST_POST_PLANT_UTIL),
      hasEntry: tags.has("entry"),
      hasAnchor: overlaps(tags, ANCHOR_TAGS),
      hasFlank: overlaps(tags, FLANK_TAGS),
    };

    const results: Suggestion[] = [];
    for (const agent of profiles) {
      const { name, role } = agent;
      if (selectedNames.includes(name)) continue;
      const aTags = new Set(agent.synergy_tags);
      const aUtil = agent.utility;
      const pros: string[] = [];
      const cons: string[] = [];
      let score = 0;

      // Role need
      if (role === "Controller" && !state.hasController) {
        score += 25;
        pros.push("Fills your missing **Controller** slot — smokes enable site executes");
      } else if (role === "Initiator" && !state.hasInitiator) {
        score += 20;
        pros.push("Fills your missing **Initiator** slot — opening utility and info");
      } else if (role === "Sentinel" && !state.hasSentinel) {
        score += 20;
        pros.push("Fills your missing **Sentinel** slot — site anchor and flank watch");
      } else if (role === "Duelist" && state.duelists === 0) {
        score += 18;
        pros.push("Adds your first **Duelist** — someone to take opening duels");
      } else if (role === "Duelist" && state.duelists >= 2) {
        score -= 15;
        cons.push(
          `Would be your **${ordinal(state.duelists + 1)} Duelist** — comp loses utility`
        );
      } else if (roles.includes(role)) {
        cons.push(`Role overlap — you already have a ${role}`);
      }

      // Utility gaps it fills
      if (!state.hasSmokes && role === "Controller" && overlaps(aUtil, VISION_BLOCK)) {
        score += 10;
        pros.push("Brings **smokes/vision-block** — currently missing");
      }
      if (!state.hasRecon && overlaps(aUtil, SUGGEST_RECON_UTIL)) {
        score += 8;
        pros.push("Adds **recon** — your comp is playing blind right now");
      }
      if (!state.hasFlash && overlaps(aUtil, FLASH_UTIL)) {
        score += 7;
        pros.push("Adds **flashes** — enables entries and retakes");
      }
      if (!state.hasPostPlant && overlaps(aUtil, SUGGEST_POST_PLANT_UTIL)) {
        score += 5;
        pros.push("Adds **post-plant utility** — helps close out rounds");
      }
      if (!state.hasEntry && aTags.has("entry")) {
        score += 6;
        pros.push("Adds an **entry threat** — someone has to open sites");
      }
      if (!state.hasFlank && overlaps(aTags, FLANK_TAGS)) {
        score += 4;
        pros.push("Adds **flank control** — protects your team's back");
      }
      if (!state.hasAnchor && overlaps(aTags, ANCHOR_TAGS)) {
        score += 4;
        pros.push("Adds a **site anchor** for defense");
      }

      // Map fit & meta
      let tier: Tier | null = null;
      let wr: number | null = null;
      let pr: number | null = null;
      if (agent.good_maps.includes(map)) {
        score += 8;
        pros.push(`**${map}** is one of ${name}'s best maps`);
      } else {
        cons.push(`${map} isn't in ${name}'s strongest map pool`);
      }
      if (metaLoaded) {
        tier = tierOf(name, map);
        const entry = tier ? metaIndex.get(map)?.get(name) : undefined;
        wr = entry?.win_rate ?? null;
        pr = entry?.pick_rate ?? null;
        if (tier === "S") {
          score += 12;
          pros.push(`**S-tier meta pick** on ${map} (${pct(wr)} WR · ${pct(pr)} PR)`);
        } else if (tier === "A") {
          score += 8;
          pros.push(`**A-tier meta pick** on ${map} (${pct(wr)} WR · ${pct(pr)} PR)`);
        } else if (tier === "C") {
          score -= 4;
          cons.push(`Off-meta on ${map} (${pct(pr)} pick rate)`);
        }
      }

      // Synergy with selected agents
      const shared = [...aTags].filter((t) => tags.has(t)).sort();
      if (shared.length > 0) {
        score += Math.min(shared.length * 1.5, 5);
        pros.push(`Playstyle synergy with your picks: *${shared.slice(0, 3).join(", ")}*`);
      }

      if (pros.length === 0) cons.push("Doesn't address any current gap in this comp");

      results.push({
        name,
        role,
        tier,
        wr,
        pr,
        score: Math.round(score * 10) / 10,
        pros: pros.slice(0, 4),
        cons: cons.slice(0, 2),
      });
    }

    // Array.prototype.sort is stable, like Python's sort
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topN);
  }

  return { metaFor, tierOf, isMetaPick, scoreComp, suggestAgents };
}

export type Engine = ReturnType<typeof createEngine>;

/* ── Grades (scoring.py::get_score_grade / get_score_label) ─────────────── */

export function gradeOf(score: number): Grade {
  if (score >= 85) return "S";
  if (score >= 70) return "A";
  if (score >= 55) return "B";
  if (score >= 40) return "C";
  return "D";
}

export function labelOf(score: number): string {
  if (score >= 85) return "Tournament ready";
  if (score >= 70) return "Solid comp";
  if (score >= 55) return "Playable";
  if (score >= 40) return "Needs work";
  return "Weak comp";
}

function ordinal(n: number): string {
  const suffix = n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

function pct(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}%`;
}
