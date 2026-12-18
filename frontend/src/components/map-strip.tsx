"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MapInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Horizontal map picker. Active-pool maps first; the rest follow a divider
 * (they have no ranked stats). Arrow keys move between maps.
 */
export function MapStrip({
  maps,
  selected,
  onSelect,
}: {
  maps: MapInfo[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  const active = maps.filter((m) => m.in_active_pool);
  const rest = maps.filter((m) => !m.in_active_pool);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Which edges hide more maps: drives the edge fades
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const update = () =>
      setMore({
        left: el.scrollLeft > 4,
        right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
      });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [maps.length]);

  // Bring the selected map into view horizontally (e.g. loaded from a link),
  // without scrolling the page
  useEffect(() => {
    const el = scrollerRef.current;
    const tile = el?.querySelector<HTMLElement>(`[data-map="${CSS.escape(selected)}"]`);
    if (!el || !tile) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const min = tile.offsetLeft + tile.offsetWidth + pad - el.clientWidth;
    const max = tile.offsetLeft - pad;
    if (el.scrollLeft > max) el.scrollLeft = max;
    else if (el.scrollLeft < min) el.scrollLeft = min;
  }, [selected]);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const order = [...active, ...rest].map((m) => m.name);
    const i = order.indexOf(selected);
    const next = order[(i + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length];
    e.preventDefault();
    onSelect(next);
    requestAnimationFrame(() =>
      e.currentTarget
        .querySelector<HTMLButtonElement>(`[data-map="${CSS.escape(next)}"]`)
        ?.focus()
    );
  }

  return (
    <div
      ref={scrollerRef}
      role="radiogroup"
      aria-label="Map"
      onKeyDown={onKeyDown}
      className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-3 sm:-mx-6 sm:px-6"
      style={{
        maskImage: `linear-gradient(90deg, ${more.left ? "transparent, #000 56px" : "#000, #000"}, ${
          more.right ? "#000 calc(100% - 56px), transparent" : "#000, #000"
        })`,
      }}
    >
      {active.map((map) => (
        <MapTile key={map.name} map={map} selected={map.name === selected} onSelect={onSelect} />
      ))}
      {rest.length > 0 && (
        <div className="flex shrink-0 items-center gap-2 pl-2">
          <span className="h-full w-px bg-line" aria-hidden />
          <span className="w-14 font-display text-[12px] leading-tight font-semibold tracking-[0.04em] text-fg-3 uppercase">
            Out of pool
          </span>
        </div>
      )}
      {rest.map((map) => (
        <MapTile key={map.name} map={map} selected={map.name === selected} onSelect={onSelect} />
      ))}
    </div>
  );
}

function MapTile({
  map,
  selected,
  onSelect,
}: {
  map: MapInfo;
  selected: boolean;
  onSelect: (name: string) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      data-map={map.name}
      onClick={() => onSelect(map.name)}
      className={cn(
        "group frame relative h-[72px] w-[128px] shrink-0 overflow-hidden bg-ink-850 text-left sm:h-20 sm:w-[144px]",
        selected ? "[--frame-line:var(--color-accent)]" : "[--frame-line:var(--color-line)]"
      )}
      style={{ "--cut": "8px" } as CSSProperties}
    >
      {map.list_view_icon || map.splash ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={map.list_view_icon ?? map.splash ?? ""}
          alt=""
          loading="lazy"
          decoding="async"
          crossOrigin="anonymous"
          className={cn(
            "absolute inset-0 size-full object-cover transition-[filter] duration-200",
            selected
              ? "brightness-75"
              : "brightness-[0.45] saturate-[0.5] group-hover:brightness-[0.65] group-hover:saturate-100"
          )}
        />
      ) : null}
      <span className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/20 to-transparent" aria-hidden />
      <span
        className={cn(
          "absolute bottom-2 left-2.5 font-display text-[17px] leading-none font-bold tracking-[0.02em] uppercase",
          selected ? "text-fg" : "text-fg-2 group-hover:text-fg"
        )}
      >
        {map.name}
      </span>
      {selected && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" />}
    </button>
  );
}
