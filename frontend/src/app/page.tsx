import { AGENTS, AGENTS_BY_NAME, engine, MAPS, MAPS_BY_NAME, META, SNAPSHOT, TEAM_COMPS } from "@/lib/data";
import { builderHref } from "@/lib/paths";
import { BREAKDOWN_MAX } from "@/lib/types";
import { Icon } from "@/components/icon";
import { ScoreBlock } from "@/components/builder/comp-sheet";
import { AgentIcon, ButtonLink, ROLE_SHORT, roleColor } from "@/components/ui";
import Link from "next/link";

/** The best-performing pro lineup on an active-pool map, scored by the engine at build time. */
function sampleComp() {
  const candidates = Object.entries(TEAM_COMPS.comps)
    .filter(([map]) => MAPS_BY_NAME[map]?.in_active_pool)
    .flatMap(([map, comps]) => comps.map((comp) => ({ map, comp })))
    .sort((a, b) => b.comp.winrate - a.comp.winrate || b.comp.wins - a.comp.wins);
  const pick = candidates[0];
  if (!pick) return null;
  const agents = pick.comp.agents.map((n) => AGENTS_BY_NAME[n]).filter(Boolean);
  return { ...pick, agents, score: engine.scoreComp(agents, pick.map) };
}

const SCORING_ROWS: { category: string; earns: string }[] = [
  { category: "Role Balance", earns: "Controller 8, Initiator 6, Sentinel 6, one or two Duelists 5 (none: 2)" },
  { category: "Map Fit", earns: "4 per agent whose map pool includes the map, or who is S/A tier on it" },
  { category: "Agent Synergy", earns: "Entry + flash 5, smokes + entry 5, recon + entry 4, anchor + flank 3, post-plant + zone 3" },
  { category: "Utility Coverage", earns: "Smokes 5, recon 4, flashes 3, post-plant utility 3" },
  { category: "Attack Strength", earns: "Entry threat 5, aggressive playstyle 3, flash support 2" },
  { category: "Defense Strength", earns: "Site anchor 4, zone control 3, flank control 3" },
];

export default function Home() {
  const sample = sampleComp();
  const activeMaps = MAPS.filter((m) => m.in_active_pool).map((m) => m.name);
  const proCount = Object.values(TEAM_COMPS.comps).reduce((n, list) => n + list.length, 0);
  const proMaps = Object.values(TEAM_COMPS.comps).filter((list) => list.length > 0).length;
  const provisional = AGENTS.filter((a) => a.auto || !a.curated).map((a) => a.name);
  const game = SNAPSHOT.game;

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
      {/* Hero: the claim, and the product doing it */}
      <section className="grid gap-10 pt-12 pb-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-16 lg:pt-20 lg:pb-24">
        <div>
          <h1 className="font-display text-[56px] leading-[0.92] font-bold tracking-[0.005em] uppercase sm:text-[84px]">
            Draft five.
            <br />
            <span className="text-fg-3">See why it works.</span>
          </h1>
          <p className="mt-6 max-w-[36rem] text-[17px] leading-relaxed text-fg-2">
            Pick a map and five agents. The comp sheet scores the lineup on role balance, map fit, synergy,
            utility, attack and defense, names what is missing, and suggests the next pick.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/builder/" variant="primary" size="lg">
              Open the builder
              <Icon name="arrowRight" size={18} />
            </ButtonLink>
            <ButtonLink href="/meta/" size="lg">
              Meta tiers
            </ButtonLink>
          </div>
          <p className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-fg-3">
            Keyboard-first:
            <span className="kbd">/</span> search
            <span className="kbd ml-1.5">Enter</span> add
            <span className="kbd ml-1.5">⌫</span> undo
          </p>
        </div>

        {sample && (
          <figure className="frame cut-lg bg-ink-900">
            <div className="relative h-24 overflow-hidden border-b border-line">
              {MAPS_BY_NAME[sample.map]?.list_view_icon && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={MAPS_BY_NAME[sample.map].list_view_icon!}
                  alt=""
                  crossOrigin="anonymous"
                  className="absolute inset-0 size-full object-cover opacity-45"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-ink-900 via-ink-900/70 to-transparent" />
              <figcaption className="relative flex h-full flex-col justify-center px-5">
                <span className="font-display text-[30px] leading-none font-bold uppercase">{sample.map}</span>
                <span className="num mt-1.5 text-[12px] text-fg-2">
                  {sample.comp.team} · {sample.comp.wins}–{sample.comp.losses} · {sample.comp.event}
                </span>
              </figcaption>
            </div>
            <ol className="grid grid-cols-5 gap-2 px-5 pt-5">
              {sample.agents.map((agent) => (
                <li key={agent.name} className="flex min-w-0 flex-col items-center">
                  <AgentIcon agent={agent} size={56} />
                  <span className="mt-1.5 w-full truncate text-center text-[13px] font-semibold">{agent.name}</span>
                  <span className="num text-[10px]" style={{ color: roleColor(agent.role) }}>
                    {ROLE_SHORT[agent.role]}
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-4 border-t border-line px-5 py-5">
              <ScoreBlock score={sample.score} partial={false} />
            </div>
            <div className="border-t border-line px-5 py-3">
              <Link
                href={builderHref(sample.map, sample.comp.agents)}
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-fg-2 hover:text-fg"
              >
                Open this lineup in the builder
                <Icon name="arrowRight" size={15} />
              </Link>
            </div>
          </figure>
        )}
      </section>

      {/* Reference: how the number is made, and what data is in this build */}
      <div className="grid gap-12 border-t border-line py-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
        <section aria-labelledby="scoring">
          <h2 id="scoring" className="font-display text-[32px] leading-none font-bold uppercase">
            How the score adds up
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-fg-2">
            Six categories, 100 points. Soft penalties for gaps subtract up to 20. Grades: S from 85, A from 70,
            B from 55, C from 40, D below.
          </p>
          <table className="mt-6 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong">
                <th scope="col" className="label py-2 pr-4 font-semibold">Category</th>
                <th scope="col" className="label py-2 pr-4 text-right font-semibold">Max</th>
                <th scope="col" className="label py-2 font-semibold">Earned by</th>
              </tr>
            </thead>
            <tbody>
              {SCORING_ROWS.map((row) => (
                <tr key={row.category} className="border-b border-line align-baseline">
                  <th scope="row" className="py-3 pr-4 text-[15px] font-semibold whitespace-nowrap">{row.category}</th>
                  <td className="num py-3 pr-4 text-right text-[14px]">{BREAKDOWN_MAX[row.category]}</td>
                  <td className="py-3 text-[14px] leading-snug text-fg-2">{row.earns}</td>
                </tr>
              ))}
              <tr className="border-b border-line align-baseline">
                <th scope="row" className="py-3 pr-4 text-[15px] font-semibold text-accent-strong">Penalties</th>
                <td className="num py-3 pr-4 text-right text-[14px] text-accent-strong">−20</td>
                <td className="py-3 text-[14px] leading-snug text-fg-2">
                  No Controller −10, no Initiator −6, no Sentinel −6, three Duelists −4 (four+ −8), no smokes −6,
                  no recon −4, no flashes −3, no entry −3
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section aria-labelledby="data">
          <h2 id="data" className="font-display text-[32px] leading-none font-bold uppercase">
            In this build
          </h2>
          <dl className="mt-6 border-t border-line text-[14px]">
            {[
              {
                term: "Ranked stats",
                detail: (
                  <>
                    {META.series}, updated <span className="num text-[13px]">{META.last_updated}</span>
                  </>
                ),
              },
              {
                term: "Pro lineups",
                detail: (
                  <>
                    {TEAM_COMPS.event_window}, patch <span className="num text-[13px]">{TEAM_COMPS.patch}</span>:{" "}
                    {proCount} lineups across {proMaps} maps
                  </>
                ),
              },
              {
                term: "Game",
                detail: (
                  <>
                    {game.act ?? "Current act"}
                    {game.patch && (
                      <>
                        , patch <span className="num text-[13px]">{game.patch}</span>
                      </>
                    )}
                  </>
                ),
              },
              { term: "Map pool", detail: activeMaps.join(", ") },
              {
                term: "Roster",
                detail: (
                  <>
                    {AGENTS.length} agents
                    {provisional.length > 0 && (
                      <>
                        . {provisional.join(", ")} {provisional.length === 1 ? "is" : "are"} new and scored on a
                        profile generated from the ability kit
                      </>
                    )}
                  </>
                ),
              },
              {
                term: "Snapshot",
                detail: (
                  <>
                    Built <span className="num text-[13px]">{SNAPSHOT.generated}</span>. Stats, pro lineups, the
                    map pool and new agents refresh automatically every day. Everything runs in your browser; saved
                    comps stay on this device.
                  </>
                ),
              },
            ].map((row) => (
              <div key={row.term} className="grid grid-cols-[112px_1fr] gap-3 border-b border-line py-3">
                <dt className="font-semibold text-fg">{row.term}</dt>
                <dd className="leading-snug text-fg-2">{row.detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
