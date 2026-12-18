"use client";

import type { RefObject } from "react";
import type { Agent, RatedMetaEntry, Role } from "@/lib/types";
import { ROLE_ORDER } from "@/lib/types";
import { Icon } from "@/components/icon";
import { AgentIcon, ROLE_SHORT, roleColor, Segmented, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

export type RosterSort = "role" | "tier" | "name";

const TIER_RANK: Record<string, number> = { S: 0, A: 1, B: 2, C: 3, NR: 4 };

/** Agents visible under the current filters, in display order. */
export function filterRoster(
  agents: Agent[],
  meta: Map<string, RatedMetaEntry> | undefined,
  { query, role, sort }: { query: string; role: Role | null; sort: RosterSort }
): Agent[] {
  const q = query.trim().toLowerCase();
  const list = agents.filter(
    (a) => (!role || a.role === role) && (!q || a.name.toLowerCase().includes(q))
  );
  if (sort === "name") return list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "tier") {
    return list.sort((a, b) => {
      const ea = meta?.get(a.name);
      const eb = meta?.get(b.name);
      return (
        (TIER_RANK[ea?.tier ?? "NR"] ?? 4) - (TIER_RANK[eb?.tier ?? "NR"] ?? 4) ||
        (eb?.composite ?? -1) - (ea?.composite ?? -1) ||
        a.name.localeCompare(b.name)
      );
    });
  }
  return list.sort(
    (a, b) =>
      ROLE_ORDER.indexOf(a.role as Role) - ROLE_ORDER.indexOf(b.role as Role) ||
      a.name.localeCompare(b.name)
  );
}

export function RosterToolbar({
  agents,
  query,
  onQuery,
  role,
  onRole,
  sort,
  onSort,
  searchRef,
  onSubmitSearch,
  hasMeta,
}: {
  agents: Agent[];
  query: string;
  onQuery: (q: string) => void;
  role: Role | null;
  onRole: (r: Role | null) => void;
  sort: RosterSort;
  onSort: (s: RosterSort) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  onSubmitSearch: () => void;
  hasMeta: boolean;
}) {
  const counts = Object.fromEntries(
    ROLE_ORDER.map((r) => [r, agents.filter((a) => a.role === r).length])
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative flex h-8 min-w-0 flex-1 basis-48 items-center border border-line bg-ink-900 focus-within:border-fg-3 sm:max-w-64">
        <Icon name="search" size={15} className="ml-2.5 shrink-0 text-fg-3" />
        <span className="sr-only">Search agents</span>
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onSubmitSearch();
            } else if (e.key === "Escape") {
              onQuery("");
              e.currentTarget.blur();
            }
          }}
          placeholder="Search agents"
          spellCheck={false}
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-[14px] text-fg outline-none placeholder:text-fg-3"
        />
        <span className="kbd mr-1.5 hidden sm:inline-flex" aria-hidden>
          /
        </span>
      </label>

      <Segmented
        label="Filter by role"
        value={role ?? "all"}
        onChange={(v) => onRole(v === "all" ? null : (v as Role))}
        options={[
          { value: "all", label: "All" },
          ...ROLE_ORDER.map((r) => ({
            value: r,
            title: `${r}s`,
            label: (
              <>
                <span aria-hidden className="size-2 shrink-0" style={{ background: roleColor(r) }} />
                <span className="hidden md:inline">{r}</span>
                <span className="num text-[11px] md:hidden">{ROLE_SHORT[r]}</span>
                <span className="num text-[11px] text-fg-3">{counts[r]}</span>
              </>
            ),
          })),
        ]}
      />

      <Segmented
        label="Sort agents"
        className="ml-auto"
        value={sort}
        onChange={onSort}
        options={[
          { value: "role", label: "Role" },
          ...(hasMeta ? [{ value: "tier" as const, label: "Tier" }] : []),
          { value: "name", label: "A–Z" },
        ]}
      />
    </div>
  );
}

export function AgentGrid({
  agents,
  grouped,
  selected,
  meta,
  onToggle,
}: {
  agents: Agent[];
  grouped: boolean;
  selected: string[];
  meta: Map<string, RatedMetaEntry> | undefined;
  onToggle: (name: string) => void;
}) {
  const full = selected.length >= 5;

  if (agents.length === 0) {
    return (
      <p className="border border-dashed border-line px-4 py-10 text-center text-[14px] text-fg-3">
        No agent matches that search.
      </p>
    );
  }

  const tiles = (list: Agent[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(108px,1fr))]">
      {list.map((agent) => {
        const slot = selected.indexOf(agent.name);
        return (
          <li key={agent.name}>
            <AgentTile
              agent={agent}
              slot={slot}
              disabled={full && slot < 0}
              meta={meta?.get(agent.name)}
              hasMeta={!!meta}
              onToggle={onToggle}
            />
          </li>
        );
      })}
    </ul>
  );

  if (!grouped) return tiles(agents);

  return (
    <div className="space-y-5">
      {ROLE_ORDER.map((role) => {
        const list = agents.filter((a) => a.role === role);
        if (list.length === 0) return null;
        return (
          <section key={role} aria-label={`${role}s`}>
            <h3 className="mb-2 flex items-center gap-2 font-display text-[15px] font-semibold tracking-[0.03em] uppercase">
              <span aria-hidden className="size-2.5" style={{ background: roleColor(role) }} />
              {role}s
              <span className="num text-[12px] font-normal text-fg-3">{list.length}</span>
            </h3>
            {tiles(list)}
          </section>
        );
      })}
    </div>
  );
}

function AgentTile({
  agent,
  slot,
  disabled,
  meta,
  hasMeta,
  onToggle,
}: {
  agent: Agent;
  slot: number;
  disabled: boolean;
  meta: RatedMetaEntry | undefined;
  hasMeta: boolean;
  onToggle: (name: string) => void;
}) {
  const selected = slot >= 0;
  const wr = meta?.tier !== "NR" ? meta?.win_rate : null;

  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onToggle(agent.name)}
      title={
        disabled
          ? "Lineup is full: remove an agent first"
          : agent.auto || !agent.curated
            ? `${agent.name} · ${agent.role} · new agent, profile generated from the ability kit`
            : `${agent.name} · ${agent.role}`
      }
      className={cn(
        "group frame cut-sm relative flex w-full flex-col items-center px-1.5 pt-2.5 pb-2 transition-colors",
        selected
          ? "bg-accent/10 [--frame-line:var(--color-accent)]"
          : "bg-ink-900 hover:bg-ink-800 [--frame-line:var(--color-line)] hover:[--frame-line:var(--color-line-strong)]",
        disabled && "opacity-35"
      )}
    >
      {selected && (
        <span className="num absolute top-1 right-1.5 text-[11px] font-medium text-accent-strong">
          {slot + 1}
        </span>
      )}
      {(agent.auto || !agent.curated) && (
        <span className="absolute top-1.5 left-1.5 font-display text-[10px] font-bold tracking-[0.04em] text-fg-3 uppercase">
          New
        </span>
      )}
      <AgentIcon agent={agent} size={52} />
      <span
        className={cn(
          "mt-1.5 w-full truncate text-center text-[14px] leading-tight font-semibold",
          selected ? "text-fg" : "text-fg-2 group-hover:text-fg"
        )}
      >
        {agent.name}
      </span>
      {hasMeta && (
        <span className="mt-1 flex h-[18px] items-center gap-1.5">
          <TierBadge tier={meta?.tier ?? "NR"} />
          <span className="num text-[11px] text-fg-3">
            {wr != null ? (
              <>
                {wr.toFixed(1)}%<span className="sr-only"> win rate</span>
              </>
            ) : (
              "no data"
            )}
          </span>
        </span>
      )}
    </button>
  );
}
