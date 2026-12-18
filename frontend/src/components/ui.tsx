import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Agent } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ── Role coding ──────────────────────────────────────────────────────── */

export const ROLE_COLOR: Record<string, string> = {
  Duelist: "var(--color-duelist)",
  Initiator: "var(--color-initiator)",
  Controller: "var(--color-controller)",
  Sentinel: "var(--color-sentinel)",
};

export const ROLE_SHORT: Record<string, string> = {
  Duelist: "DUE",
  Initiator: "INI",
  Controller: "CTL",
  Sentinel: "SEN",
};

export function roleColor(role: string): string {
  return ROLE_COLOR[role] ?? "var(--color-fg-3)";
}

/* ── Tier / grade badge: emphasis encodes rank, not hue ───────────────── */

const TIER_STYLE: Record<string, string> = {
  S: "bg-accent text-white",
  A: "text-accent-strong shadow-[inset_0_0_0_1px_var(--color-accent)]",
  B: "text-fg shadow-[inset_0_0_0_1px_var(--color-fg-3)]",
  C: "text-fg-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]",
  D: "text-fg-3 shadow-[inset_0_0_0_1px_var(--color-line)]",
  NR: "text-fg-3",
};

const TIER_TITLE: Record<string, string> = {
  S: "S tier",
  A: "A tier",
  B: "B tier",
  C: "C tier",
  D: "D grade",
  NR: "Not rated: no stats on this map",
};

export function TierBadge({
  tier,
  size = "sm",
  className,
}: {
  tier: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const key = tier ?? "NR";
  return (
    <span
      title={TIER_TITLE[key]}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[2px] font-display font-bold leading-none",
        size === "sm" ? "h-[18px] min-w-[18px] px-1 text-[12px]" : "h-7 min-w-7 px-1.5 text-[17px]",
        TIER_STYLE[key] ?? TIER_STYLE.NR,
        className
      )}
    >
      {key === "NR" ? "–" : key}
      <span className="sr-only"> tier</span>
    </span>
  );
}

/* ── Agent portrait ───────────────────────────────────────────────────── */

export function AgentIcon({
  agent,
  size = 40,
  className,
  roleBar = true,
}: {
  agent: Agent | undefined;
  size?: number;
  className?: string;
  roleBar?: boolean;
}) {
  const style = { width: size, height: size } as CSSProperties;
  return (
    <span
      className={cn("relative inline-block shrink-0 overflow-hidden bg-ink-700 chamfer cut-sm", className)}
      style={style}
    >
      {agent?.display_icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={agent.display_icon}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          crossOrigin="anonymous"
          className="size-full object-cover"
        />
      ) : (
        <span className="flex size-full items-center justify-center font-display text-sm font-bold text-fg-2">
          {agent?.name.slice(0, 2).toUpperCase() ?? "?"}
        </span>
      )}
      {roleBar && agent && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[3px]"
          style={{ background: roleColor(agent.role) }}
        />
      )}
    </span>
  );
}

/* ── Buttons ──────────────────────────────────────────────────────────── */

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const BUTTON_BASE =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-display font-semibold uppercase tracking-[0.04em] transition-colors disabled:pointer-events-none disabled:opacity-40";

const BUTTON_VARIANT: Record<Variant, string> = {
  primary: "chamfer cut-sm bg-accent text-white hover:bg-accent-strong",
  secondary: "frame cut-sm bg-ink-850 text-fg hover:bg-ink-700 [--frame-line:var(--color-line-strong)]",
  ghost: "text-fg-2 hover:text-fg",
};

const BUTTON_SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-[15px]",
  lg: "h-12 px-6 text-[17px]",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string) {
  return cn(BUTTON_BASE, BUTTON_VARIANT[variant], variant !== "ghost" && BUTTON_SIZE[size], className);
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ComponentPropsWithoutRef<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentPropsWithoutRef<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

/* ── Segmented control (filters, sort, view toggles) ──────────────────── */

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: ReactNode; title?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex items-stretch border border-line bg-ink-900", className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex h-8 items-center gap-1.5 px-2.5 text-[13px] font-medium transition-colors [&+&]:border-l [&+&]:border-line",
              active ? "bg-ink-700 text-fg" : "text-fg-2 hover:bg-ink-850 hover:text-fg"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Renders the engine's markdown-ish **bold** and *emphasis* markers. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("**") ? (
          <strong key={i} className="font-semibold text-fg">
            {part.slice(2, -2)}
          </strong>
        ) : part.startsWith("*") ? (
          <em key={i} className="not-italic text-fg">
            {part.slice(1, -1)}
          </em>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}
