"use client";

import { useSyncExternalStore } from "react";

/**
 * Saved comps live in this browser's localStorage: the static site has no
 * server or accounts. Export / import moves them between browsers.
 */
export type SavedComp = {
  id: string;
  name: string;
  map: string;
  agents: string[];
  code: string | null;
  score: number | null;
  grade: string | null;
  notes: string;
  saved_at: string;
};

const KEY = "vlr-comp-builder:saved:v1";
const EMPTY: SavedComp[] = [];

let cache: SavedComp[] | null = null;
const listeners = new Set<() => void>();

function isSavedComp(value: unknown): value is SavedComp {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.map === "string" &&
    Array.isArray(v.agents) &&
    v.agents.every((a) => typeof a === "string") &&
    typeof v.saved_at === "string"
  );
}

function normalize(value: SavedComp): SavedComp {
  return {
    id: value.id,
    name: value.name.slice(0, 80),
    map: value.map,
    agents: value.agents.slice(0, 5),
    code: typeof value.code === "string" ? value.code : null,
    score: typeof value.score === "number" ? value.score : null,
    grade: typeof value.grade === "string" ? value.grade : null,
    notes: typeof value.notes === "string" ? value.notes.slice(0, 280) : "",
    saved_at: value.saved_at,
  };
}

function read(): SavedComp[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter(isSavedComp).map(normalize) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: SavedComp[]): void {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked (private mode): keep the in-memory copy
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Newest first. Empty during prerender and the first hydration pass. */
export function useSavedComps(): SavedComp[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveComp(comp: Omit<SavedComp, "id" | "saved_at">): SavedComp {
  const entry = normalize({ ...comp, id: newId(), saved_at: new Date().toISOString() });
  write([entry, ...read()]);
  return entry;
}

export function deleteComp(id: string): void {
  write(read().filter((c) => c.id !== id));
}

export function exportComps(): string {
  return JSON.stringify({ format: "vlr-comp-builder/saved", version: 1, comps: read() }, null, 2);
}

/** Merges comps from an export file; skips ids already present. Returns how many were added. */
export function importComps(text: string): number {
  const parsed: unknown = JSON.parse(text);
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { comps?: unknown }).comps)
      ? (parsed as { comps: unknown[] }).comps
      : null;
  if (!list) throw new Error("Not a saved-comps export file");
  const current = read();
  const known = new Set(current.map((c) => c.id));
  const incoming = list.filter(isSavedComp).map(normalize).filter((c) => !known.has(c.id));
  if (incoming.length > 0) {
    write(
      [...current, ...incoming].sort((a, b) => b.saved_at.localeCompare(a.saved_at))
    );
  }
  return incoming.length;
}
