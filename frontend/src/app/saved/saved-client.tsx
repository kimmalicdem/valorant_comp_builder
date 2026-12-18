"use client";

import { useRef, useState } from "react";
import { AGENTS_BY_NAME } from "@/lib/data";
import { builderHref } from "@/lib/paths";
import { deleteComp, exportComps, importComps, type SavedComp, useSavedComps } from "@/lib/saved-store";
import { Icon } from "@/components/icon";
import { AgentIcon, Button, ButtonLink, TierBadge } from "@/components/ui";

export function SavedClient() {
  const comps = useSavedComps();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  function download() {
    const blob = new Blob([exportComps()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vlr-saved-comps-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    try {
      const added = importComps(await file.text());
      setMessage({
        tone: "ok",
        text: added === 0 ? "Nothing new in that file: every comp is already here." : `Imported ${added} comp${added === 1 ? "" : "s"}.`,
      });
    } catch {
      setMessage({ tone: "error", text: "That file isn't a saved-comps export." });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 pt-6 pb-4">
        <div>
          <h1 className="font-display text-[40px] leading-none font-bold tracking-[0.01em] uppercase sm:text-[52px]">
            Saved comps <span className="num text-[0.5em] font-normal text-fg-3">{comps.length}</span>
          </h1>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-fg-2">
            Stored in this browser only. Export a backup file to move them to another device or browser.
          </p>
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={15} />
            Import
          </Button>
          <Button size="sm" onClick={download} disabled={comps.length === 0}>
            <Icon name="download" size={15} />
            Export
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => onImport(e.target.files?.[0])}
          />
        </div>
      </header>

      {message && (
        <p
          role="status"
          className={`mb-4 flex items-center gap-2 border-l-2 px-3 py-2 text-[14px] ${
            message.tone === "ok" ? "border-sentinel text-fg-2" : "border-accent text-accent-strong"
          }`}
        >
          <Icon name={message.tone === "ok" ? "check" : "warning"} size={16} />
          {message.text}
        </p>
      )}

      {comps.length === 0 ? (
        <div className="border border-dashed border-line px-6 py-14 text-center">
          <p className="text-[15px] text-fg-2">No saved comps in this browser yet.</p>
          <p className="mt-1 text-[14px] text-fg-3">
            Fill all five slots in the builder, then choose <span className="text-fg-2">Save comp</span> on the sheet.
          </p>
          <ButtonLink href="/builder/" variant="primary" className="mt-5">
            Open the builder
            <Icon name="arrowRight" size={16} />
          </ButtonLink>
        </div>
      ) : (
        <ul className="border-t border-line">
          {comps.map((comp) => (
            <SavedRow key={comp.id} comp={comp} />
          ))}
        </ul>
      )}
    </div>
  );
}

function SavedRow({ comp }: { comp: SavedComp }) {
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const date = new Date(comp.saved_at);

  return (
    <li className="grid gap-x-5 gap-y-3 border-b border-line py-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <TierBadge tier={comp.grade} size="md" />
        <div className="min-w-0">
          <h2 className="truncate text-[16px] font-semibold">{comp.name}</h2>
          <p className="num mt-0.5 text-[12px] text-fg-3">
            <span className="text-fg-2">{comp.map}</span>
            {comp.score != null && <> · {comp.score}/100</>} ·{" "}
            <time dateTime={comp.saved_at}>
              {date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
            </time>
          </p>
          {comp.notes && <p className="mt-1 text-[14px] leading-snug text-fg-2">{comp.notes}</p>}
        </div>
      </div>

      <span className="flex gap-1" aria-label={comp.agents.join(", ")}>
        {comp.agents.map((name) => (
          <span key={name} title={name}>
            <AgentIcon agent={AGENTS_BY_NAME[name]} size={36} />
          </span>
        ))}
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <ButtonLink href={builderHref(comp.map, comp.agents)} size="sm">
          Open
        </ButtonLink>
        {comp.code && (
          <Button
            size="sm"
            title={comp.code}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(comp.code!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                /* clipboard blocked: the code is in the tooltip */
              }
            }}
          >
            <Icon name={copied ? "check" : "copy"} size={15} />
            {copied ? "Copied" : "Code"}
          </Button>
        )}
        {confirming ? (
          <>
            <Button size="sm" className="text-accent-strong" onClick={() => deleteComp(comp.id)}>
              <Icon name="trash" size={15} />
              Delete
            </Button>
            <Button size="sm" variant="ghost" className="px-1 text-[13px]" onClick={() => setConfirming(false)}>
              Keep
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            className="px-1"
            aria-label={`Delete ${comp.name}`}
            title="Delete"
            onClick={() => setConfirming(true)}
          >
            <Icon name="trash" size={16} />
          </Button>
        )}
      </div>
    </li>
  );
}
