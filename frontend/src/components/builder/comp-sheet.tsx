"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { AGENTS_BY_NAME } from "@/lib/data";
import { decodeComp, encodeComp } from "@/lib/comp-code";
import { shareUrl } from "@/lib/paths";
import { saveComp } from "@/lib/saved-store";
import type { Agent, MapInfo, ScoreResult, Suggestion } from "@/lib/types";
import { BREAKDOWN_MAX, ROLE_ORDER } from "@/lib/types";
import { Icon } from "@/components/icon";
import { AgentIcon, Button, RichText, ROLE_SHORT, roleColor, TierBadge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ExportImage } from "./export-image";

export function CompSheet({
  map,
  agents,
  score,
  suggestions,
  onRemove,
  onClear,
  onAdd,
  onLoadCode,
}: {
  map: MapInfo;
  agents: Agent[];
  score: ScoreResult | null;
  suggestions: Suggestion[];
  onRemove: (name: string) => void;
  onClear: () => void;
  onAdd: (name: string) => void;
  onLoadCode: (map: string, agents: string[]) => boolean;
}) {
  return (
    <div className="frame cut-lg bg-ink-900">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-[17px] font-bold tracking-[0.03em] uppercase">
          Lineup <span className="text-fg-3">· {map.name}</span>
        </h2>
        <div className="flex items-center gap-3">
          <span className="num text-[13px] text-fg-2" aria-label={`${agents.length} of 5 agents picked`}>
            {agents.length}/5
          </span>
          {agents.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="flex items-center gap-1 text-[13px] text-fg-3 transition-colors hover:text-fg"
            >
              <Icon name="reset" size={14} />
              Clear
            </button>
          )}
        </div>
      </div>

      <Slots agents={agents} onRemove={onRemove} />
      <RoleReadout agents={agents} />

      <div className="border-t border-line px-4 py-4">
        {score ? (
          <ScoreBlock score={score} partial={agents.length < 5} />
        ) : (
          <div className="py-2 text-[14px] leading-relaxed text-fg-2">
            <p>Pick up to five agents. The sheet scores the comp after every pick.</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-fg-3">
              <span className="kbd">/</span> search
              <span className="kbd ml-2">Enter</span> add first match
              <span className="kbd ml-2">⌫</span> remove last pick
            </p>
          </div>
        )}
      </div>

      {suggestions.length > 0 && (
        <NextPicks suggestions={suggestions} onAdd={onAdd} />
      )}

      <Actions map={map} agents={agents} score={score} onLoadCode={onLoadCode} />
    </div>
  );
}

/* ── Slots ────────────────────────────────────────────────────────────── */

function Slots({ agents, onRemove }: { agents: Agent[]; onRemove: (name: string) => void }) {
  return (
    <ol className="grid grid-cols-5 gap-1.5 px-4 pt-4" aria-label="Picked agents">
      {Array.from({ length: 5 }, (_, i) => {
        const agent = agents[i];
        return (
          <li key={agent?.name ?? `empty-${i}`} className="min-w-0">
            {agent ? (
              <button
                type="button"
                onClick={() => onRemove(agent.name)}
                title={`Remove ${agent.name}`}
                className="group relative flex w-full flex-col items-center"
              >
                <span className="relative">
                  <AgentIcon agent={agent} size={56} />
                  <span className="absolute inset-0 flex items-center justify-center bg-ink-950/70 text-fg opacity-0 transition-opacity chamfer cut-sm group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Icon name="close" size={22} />
                  </span>
                </span>
                <span className="mt-1.5 w-full truncate text-center text-[13px] leading-tight font-semibold">
                  {agent.name}
                </span>
                <span className="num text-[10px] tracking-wide" style={{ color: roleColor(agent.role) }}>
                  {ROLE_SHORT[agent.role] ?? agent.role}
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center">
                <span
                  className="flex size-14 items-center justify-center border border-dashed border-line-strong"
                  aria-label={`Slot ${i + 1}, empty`}
                >
                  <span className="num text-[12px] text-fg-3">{String(i + 1).padStart(2, "0")}</span>
                </span>
                <span className="mt-1.5 text-[13px] leading-tight text-fg-3">Empty</span>
                <span className="text-[10px]">&nbsp;</span>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** DUE 1 · INI 0 · CTL 1 · SEN 1: missing roles flagged once the comp has 3+ picks. */
function RoleReadout({ agents }: { agents: Agent[] }) {
  const flagMissing = agents.length >= 3;
  return (
    <dl className="mx-4 mt-3 mb-4 grid grid-cols-4 border border-line">
      {ROLE_ORDER.map((role) => {
        const n = agents.filter((a) => a.role === role).length;
        const missing = flagMissing && n === 0;
        return (
          <div key={role} className="flex items-center justify-between gap-1 px-2 py-1.5 [&+&]:border-l [&+&]:border-line">
            <dt className="num text-[11px]" style={{ color: roleColor(role) }} title={`${role}s`}>
              {ROLE_SHORT[role]}
            </dt>
            <dd className={cn("num text-[13px]", missing ? "text-accent-strong" : n ? "text-fg" : "text-fg-3")}>
              {n}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/* ── Score ────────────────────────────────────────────────────────────── */

export function ScoreBlock({ score, partial }: { score: ScoreResult; partial: boolean }) {
  const penaltySum = score.penalties.reduce((s, p) => s + p.points, 0);
  return (
    <div aria-live="polite">
      <div className="flex items-center gap-4">
        <span
          className={cn(
            "frame cut-sm flex size-16 shrink-0 items-center justify-center font-display text-[40px] leading-none font-bold",
            score.grade === "S"
              ? "bg-accent text-white [--frame-line:var(--color-accent)]"
              : score.grade === "A"
                ? "text-accent-strong [--frame-line:var(--color-accent)]"
                : score.grade === "B"
                  ? "text-fg [--frame-line:var(--color-fg-3)]"
                  : "text-fg-2 [--frame-line:var(--color-line-strong)]"
          )}
          aria-label={`Grade ${score.grade}`}
        >
          {score.grade}
        </span>
        <div className="min-w-0">
          <p className="flex items-baseline gap-1">
            <span className="num text-[44px] leading-none font-medium">{score.score}</span>
            <span className="num text-[14px] text-fg-3">/100</span>
          </p>
          <p className="mt-1 text-[14px] font-medium text-fg-2">
            {score.label}
            {partial && <span className="text-fg-3"> · partial lineup</span>}
          </p>
        </div>
      </div>

      <dl className="mt-4 space-y-2.5">
        {Object.entries(BREAKDOWN_MAX).map(([category, max]) => {
          const value = score.breakdown[category] ?? 0;
          const ratio = max > 0 ? value / max : 0;
          const weak = ratio < 0.4;
          return (
            <div key={category}>
              <div className="flex items-baseline justify-between text-[13px]">
                <dt className="text-fg-2">{category}</dt>
                <dd className="num text-[12px]">
                  <span className={weak ? "text-accent-strong" : "text-fg"}>{value}</span>
                  <span className="text-fg-3">/{max}</span>
                </dd>
              </div>
              <div
                className="gauge mt-1"
                style={{ "--ticks": max / 5 } as CSSProperties}
                role="meter"
                aria-label={category}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={value}
              >
                <span
                  className={cn(
                    "absolute inset-0 transition-[clip-path] duration-300 ease-out",
                    weak ? "bg-accent" : "bg-fg-2"
                  )}
                  style={{
                    clipPath: `inset(0 ${100 - Math.max(0, ratio) * 100}% 0 0)`,
                    maskImage: `repeating-linear-gradient(90deg, #000 0, #000 calc(100% / ${max / 5} - 2px), transparent calc(100% / ${max / 5} - 2px), transparent calc(100% / ${max / 5}))`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </dl>

      {score.penalties.length > 0 && (
        <div className="mt-4 border-t border-dashed border-line pt-3">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="text-fg-2">Penalties</span>
            <span className="num text-[12px] text-accent-strong">{score.breakdown.Penalties}</span>
          </div>
          <ul className="mt-1.5 space-y-1">
            {score.penalties.map((p) => (
              <li key={p.reason} className="flex justify-between text-[13px] text-fg-3">
                <span>{p.reason}</span>
                <span className="num text-[12px]">{p.points}</span>
              </li>
            ))}
          </ul>
          {penaltySum < -20 && (
            <p className="mt-1.5 text-[12px] text-fg-3">
              Penalties are capped at <span className="num">-20</span>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Next picks ───────────────────────────────────────────────────────── */

function NextPicks({ suggestions, onAdd }: { suggestions: Suggestion[]; onAdd: (name: string) => void }) {
  return (
    <section className="border-t border-line px-4 py-4" aria-label="Suggested next picks">
      <h3 className="label">Next pick</h3>
      <ul className="mt-2 divide-y divide-line">
        {suggestions.map((s) => (
          <li key={s.name} className="flex gap-3 py-3 first:pt-1 last:pb-0">
            <AgentIcon agent={AGENTS_BY_NAME[s.name]} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{s.name}</span>
                <span className="num text-[11px]" style={{ color: roleColor(s.role) }}>
                  {ROLE_SHORT[s.role]}
                </span>
                {s.tier && <TierBadge tier={s.tier} />}
              </div>
              <ul className="mt-1 space-y-0.5 text-[13px] leading-snug text-fg-2">
                {s.pros.slice(0, 2).map((pro, i) => (
                  <li key={i} className="flex gap-1.5">
                    <span aria-hidden className="text-fg-3">+</span>
                    <span>
                      <RichText text={pro} />
                    </span>
                  </li>
                ))}
                {s.cons.slice(0, 1).map((con, i) => (
                  <li key={`c${i}`} className="flex gap-1.5 text-fg-3">
                    <span aria-hidden>−</span>
                    <span>
                      <RichText text={con} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <Button size="sm" className="self-start" onClick={() => onAdd(s.name)} aria-label={`Add ${s.name}`}>
              <Icon name="add" size={15} />
              Add
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Share / save / export / load ─────────────────────────────────────── */

function Actions({
  map,
  agents,
  score,
  onLoadCode,
}: {
  map: MapInfo;
  agents: Agent[];
  score: ScoreResult | null;
  onLoadCode: (map: string, agents: string[]) => boolean;
}) {
  const names = agents.map((a) => a.name);
  const code = agents.length === 5 ? encodeComp(map.name, names) : null;
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [input, setInput] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);

  async function copy(text: string, kind: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  }

  function save() {
    const entry = saveComp({
      name: name.trim() || `${map.name} comp`,
      map: map.name,
      agents: names,
      code,
      score: score?.score ?? null,
      grade: score?.grade ?? null,
      notes: notes.trim(),
    });
    setSavedName(entry.name);
    setSaving(false);
    setName("");
    setNotes("");
  }

  function load() {
    const decoded = decodeComp(input);
    if (!decoded) {
      setCodeError("Not a comp code. Expected VAL-2-MAP-A1-A2-A3-A4-A5.");
      return;
    }
    if (!onLoadCode(decoded.map, decoded.agents)) {
      setCodeError("That code uses a map or agent this build doesn't know.");
      return;
    }
    setCodeError(null);
    setInput("");
  }

  const ready = agents.length === 5;

  return (
    <div className="space-y-4 border-t border-line px-4 py-4">
      <div>
        <div className="flex items-center justify-between">
          <h3 className="label">Comp code</h3>
          {!ready && <span className="text-[12px] text-fg-3">Available at 5/5</span>}
        </div>
        <div className="mt-2 flex items-stretch gap-1.5">
          <output
            className={cn(
              "num flex h-8 min-w-0 flex-1 items-center truncate border border-line bg-ink-950 px-2.5 text-[12px]",
              code ? "text-fg" : "text-fg-3"
            )}
            aria-label="Comp code"
          >
            {code ?? "VAL-2-··-··-··-··-··-··"}
          </output>
          <Button size="sm" disabled={!code} onClick={() => code && copy(code, "code")} aria-label="Copy comp code">
            <Icon name={copied === "code" ? "check" : "copy"} size={15} />
            {copied === "code" ? "Copied" : "Code"}
          </Button>
          <Button size="sm" disabled={!code} onClick={() => code && copy(shareUrl(code), "link")} aria-label="Copy share link">
            <Icon name={copied === "link" ? "check" : "link"} size={15} />
            {copied === "link" ? "Copied" : "Link"}
          </Button>
        </div>
      </div>

      {saving ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <h3 className="label">Save to this browser</h3>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder={`${map.name} comp`}
            aria-label="Comp name"
            className="h-9 w-full border border-line bg-ink-950 px-2.5 text-[14px] outline-none placeholder:text-fg-3 focus:border-fg-3"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={280}
            placeholder="Notes (optional)"
            aria-label="Notes"
            className="h-9 w-full border border-line bg-ink-950 px-2.5 text-[14px] outline-none placeholder:text-fg-3 focus:border-fg-3"
          />
          <div className="flex gap-1.5">
            <Button type="submit" variant="primary" size="sm" className="flex-1">
              <Icon name="save" size={15} />
              Save comp
            </Button>
            <Button size="sm" onClick={() => setSaving(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              variant="primary"
              size="sm"
              disabled={!ready}
              onClick={() => {
                setSavedName(null);
                setSaving(true);
              }}
            >
              <Icon name="save" size={15} />
              Save comp
            </Button>
            <ExportImage map={map} agents={agents} score={score} disabled={!ready || !score} />
          </div>
          {savedName && (
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-fg-2" role="status">
              <Icon name="check" size={15} className="text-sentinel" />
              Saved “{savedName}”.
              <Link href="/saved/" className="underline decoration-line-strong underline-offset-2 hover:text-fg">
                View saved
              </Link>
            </p>
          )}
        </div>
      )}

      <div>
        <h3 className="label">Load a code</h3>
        <div className="mt-2 flex gap-1.5">
          <input
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setCodeError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && input.trim()) load();
            }}
            placeholder="VAL-2-AC-JT-OM-SV-KJ-KO"
            spellCheck={false}
            aria-label="Comp code to load"
            aria-invalid={!!codeError}
            className="num h-8 min-w-0 flex-1 border border-line bg-ink-950 px-2.5 text-[12px] uppercase outline-none placeholder:normal-case placeholder:text-fg-3 focus:border-fg-3"
          />
          <Button size="sm" onClick={load} disabled={!input.trim()}>
            Load
          </Button>
        </div>
        {codeError && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-accent-strong" role="alert">
            <Icon name="warning" size={15} className="mt-px shrink-0" />
            {codeError}
          </p>
        )}
      </div>
    </div>
  );
}
