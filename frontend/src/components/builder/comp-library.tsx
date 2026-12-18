"use client";

import { useState } from "react";
import { AGENTS_BY_NAME, engine } from "@/lib/data";
import type { Preset, TeamComp } from "@/lib/types";
import { compTier, searchLinks } from "@/lib/vod-links";
import { Icon } from "@/components/icon";
import { AgentIcon, Button, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

function sameComp(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((n) => b.includes(n));
}

function Lineup({ agents }: { agents: string[] }) {
  return (
    <span className="flex gap-1" aria-label={agents.join(", ")}>
      {agents.map((name) => (
        <span key={name} title={name}>
          <AgentIcon agent={AGENTS_BY_NAME[name]} size={34} />
        </span>
      ))}
    </span>
  );
}

function LoadButton({ loaded, onClick }: { loaded: boolean; onClick: () => void }) {
  return (
    <Button size="sm" disabled={loaded} onClick={onClick}>
      {loaded ? (
        <>
          <Icon name="check" size={15} />
          Loaded
        </>
      ) : (
        "Load"
      )}
    </Button>
  );
}

export function ProComps({
  comps,
  mapName,
  windowDays,
  selected,
  onLoad,
}: {
  comps: TeamComp[];
  mapName: string;
  windowDays: number;
  selected: string[];
  onLoad: (agents: string[]) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const sorted = [...comps].sort((a, b) => b.winrate - a.winrate || b.wins - a.wins);
  const events = [...new Set(sorted.map((c) => c.event))];

  return (
    <div>
      <p className="text-[14px] leading-relaxed text-fg-2">
        Best five-agent comps run on {mapName} by VCT teams in the last {windowDays} days
        {events.length > 0 && <>, from {events.join(", ")}</>}. Records are per team and event, from vlr.gg.
      </p>

      {sorted.length === 0 ? (
        <p className="mt-4 border border-dashed border-line px-4 py-10 text-center text-[14px] text-fg-3">
          No VCT team has played {mapName} in the last {windowDays} days.
        </p>
      ) : (
        <ul className="mt-4 border-t border-line">
          {sorted.map((comp) => {
            const tier = compTier(comp.winrate);
            const key = `${comp.team}-${comp.agents.join("")}`;
            const open = expanded === key;
            return (
              <li key={key} className="border-b border-line py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                    <TierBadge tier={tier.tier} size="md" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {comp.team}
                        {comp.region && <span className="ml-2 text-[13px] font-normal text-fg-3">{comp.region}</span>}
                      </p>
                      <p className="num mt-0.5 text-[12px] text-fg-3">
                        <span className="text-fg-2">
                          {comp.wins}–{comp.losses}
                        </span>{" "}
                        · {comp.winrate}% WR · {comp.event}
                      </p>
                    </div>
                  </div>
                  <Lineup agents={comp.agents} />
                  <div className="flex gap-1.5">
                    <LoadButton loaded={sameComp(comp.agents, selected)} onClick={() => onLoad(comp.agents)} />
                    <Button
                      size="sm"
                      aria-expanded={open}
                      onClick={() => setExpanded(open ? null : key)}
                    >
                      <Icon name="play" size={15} />
                      VODs
                      <Icon name="chevronDown" size={13} className={cn("transition-transform", open && "rotate-180")} />
                    </Button>
                  </div>
                </div>

                {open && (
                  <div className="mt-3 grid gap-4 border-l-2 border-line-strong pl-4 sm:grid-cols-[1.4fr_1fr]">
                    <div>
                      <p className="text-[14px] leading-relaxed text-fg-2">{comp.note}</p>
                      {comp.vods.length > 0 ? (
                        <ul className="mt-2 space-y-1">
                          {comp.vods.map((vod) => (
                            <li key={vod.url}>
                              <a
                                href={vod.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-fg hover:text-accent-strong"
                              >
                                <Icon name="play" size={15} className="text-accent" />
                                {vod.label}
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[13px] text-fg-3">No direct VOD curated yet.</p>
                      )}
                    </div>
                    <div>
                      <h4 className="label">Find more</h4>
                      <ul className="mt-1.5 space-y-1">
                        {searchLinks(comp.team, mapName, comp.event, comp.twitch).map((link) => (
                          <li key={link.url}>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[13px] text-fg-2 hover:text-fg"
                            >
                              <Icon name="external" size={13} className="text-fg-3" />
                              {link.label}
                            </a>
                          </li>
                        ))}
                        {comp.source_url && (
                          <li>
                            <a
                              href={comp.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[13px] text-fg-3 hover:text-fg"
                            >
                              <Icon name="external" size={13} />
                              Match record on vlr.gg
                            </a>
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Presets({
  presets,
  mapName,
  series,
  selected,
  onLoad,
}: {
  presets: Preset[];
  mapName: string;
  series: string | null;
  selected: string[];
  onLoad: (agents: string[]) => void;
}) {
  return (
    <div>
      <p className="text-[14px] leading-relaxed text-fg-2">
        Archetype comps generated from the ranked meta for {mapName}
        {series && <> ({series})</>}. Each takes the strongest agents that fit the archetype&apos;s roles.
      </p>
      {presets.length === 0 ? (
        <p className="mt-4 border border-dashed border-line px-4 py-10 text-center text-[14px] text-fg-3">
          No presets for {mapName}.
        </p>
      ) : (
        <ul className="mt-4 border-t border-line">
          {presets.map((preset) => {
            // Scored live so the number matches the sheet after loading
            const live = engine.scoreComp(
              preset.agents.map((n) => AGENTS_BY_NAME[n]).filter(Boolean),
              mapName
            );
            return (
            <li key={preset.name} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-3">
              <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                <TierBadge tier={live.grade} size="md" />
                <div className="min-w-0">
                  <p className="font-semibold">
                    {preset.name}
                    <span className="num ml-2 text-[12px] font-normal text-fg-3">{live.score}/100</span>
                  </p>
                  <p className="mt-0.5 text-[13px] leading-snug text-fg-3">{preset.description}</p>
                </div>
              </div>
              <Lineup agents={preset.agents} />
              <LoadButton loaded={sameComp(preset.agents, selected)} onClick={() => onLoad(preset.agents)} />
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
