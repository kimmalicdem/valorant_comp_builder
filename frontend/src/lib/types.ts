/** Shapes of frontend/src/data/snapshot.json (written by tools/export_static_data.py). */

export type Role = "Duelist" | "Initiator" | "Controller" | "Sentinel";

export type Agent = {
  name: string;
  role: string;
  display_icon: string | null;
  strengths: string[];
  weaknesses: string[];
  good_maps: string[];
  synergy_tags: string[];
  utility: string[];
  /** false = in the live roster but not yet in data/agents.json (no synergy data). */
  curated: boolean;
  /** Profile generated from the ability kit by tools/sync_game_data.py, not yet reviewed */
  auto?: boolean;
};

export type MapInfo = {
  name: string;
  description?: string;
  attack_sided?: boolean;
  defense_sided?: boolean;
  balanced?: boolean;
  splash: string | null;
  list_view_icon: string | null;
  sites: string | null;
  in_active_pool: boolean;
  has_meta_data: boolean;
};

export type MetaEntry = {
  name: string;
  win_rate: number | null;
  pick_rate: number | null;
  composite: number | null;
  on_meta: boolean;
  meta_pick: boolean;
};

export type Tier = "S" | "A" | "B" | "C" | "NR";

/** MetaEntry flattened out of the tier groups, tagged with its tier key. */
export type RatedMetaEntry = MetaEntry & { tier: Tier };

export type MapMeta = {
  thin_data: boolean;
  tiers: Record<string, MetaEntry[]>;
};

export type MetaInfo = {
  last_updated: string | null;
  series: string | null;
  note: string | null;
  active_maps: string[];
  thin_maps: string[];
  maps: Record<string, MapMeta>;
};

export type Preset = {
  name: string;
  agents: string[];
  description: string;
  source: string;
  score: number;
  grade: string;
};

export type PresetsData = {
  generated: string | null;
  series: string | null;
  presets: Record<string, Preset[]>;
};

export type VodLink = {
  label: string;
  url: string;
};

export type TeamComp = {
  team: string;
  region?: string;
  agents: string[];
  wins: number;
  losses: number;
  winrate: number;
  event: string;
  note: string;
  vods: VodLink[];
  twitch?: string;
  source_url?: string;
};

export type TeamCompsData = {
  generated: string | null;
  event_window: string | null;
  /** Comps come from maps played in this many days */
  window_days?: number;
  patch: string | null;
  note?: string;
  comps: Record<string, TeamComp[]>;
};

export type CompCodes = {
  agents: Record<string, string>;
  maps: Record<string, string>;
};

export type GameInfo = {
  patch: string | null;
  act: string | null;
  build_date: string | null;
};

export type Snapshot = {
  generated: string;
  agents: Agent[];
  curated_order: string[];
  maps: MapInfo[];
  meta: MetaInfo;
  presets: PresetsData;
  team_comps: TeamCompsData;
  codes: CompCodes;
  game: GameInfo;
};

/* ── Engine results ─────────────────────────────────────────────────────── */

export type Grade = "S" | "A" | "B" | "C" | "D";

export type Penalty = { reason: string; points: number };

export type ScoreAgent = {
  name: string;
  role: string;
  on_meta: boolean;
  tier: Tier | null;
};

export type ScoreResult = {
  map: string;
  score: number;
  grade: Grade;
  label: string;
  breakdown: Record<string, number>;
  /** Each soft penalty that fired; the total is capped at -20 in breakdown.Penalties. */
  penalties: Penalty[];
  agents: ScoreAgent[];
};

export type Suggestion = {
  name: string;
  role: string;
  tier: Tier | null;
  wr: number | null;
  pr: number | null;
  score: number;
  pros: string[];
  cons: string[];
};

export const ROLE_ORDER: Role[] = ["Duelist", "Initiator", "Controller", "Sentinel"];

export const BREAKDOWN_MAX: Record<string, number> = {
  "Role Balance": 25,
  "Map Fit": 20,
  "Agent Synergy": 20,
  "Utility Coverage": 15,
  "Attack Strength": 10,
  "Defense Strength": 10,
};
