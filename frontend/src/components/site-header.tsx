"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { asset } from "@/lib/paths";
import { useSavedComps } from "@/lib/saved-store";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/builder/", label: "Builder" },
  { href: "/meta/", label: "Meta" },
  { href: "/saved/", label: "Saved" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const saved = useSavedComps();
  const current = `/${pathname.split("/").filter(Boolean)[0] ?? ""}/`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink-950/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-stretch gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-3 self-center py-2"
          aria-label="Gyd's VLR Comp Builder, home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={asset("/gydrenzin-wordmark.png")}
            alt=""
            width={640}
            height={106}
            className="h-[14px] w-auto sm:h-4"
          />
          <span aria-hidden className="hidden h-4 w-px bg-line-strong sm:block" />
          <span className="hidden font-display text-[15px] font-semibold tracking-[0.03em] text-fg-2 uppercase sm:block">
            VLR Comp Builder
          </span>
        </Link>

        <nav aria-label="Main" className="ml-auto flex items-stretch">
          {NAV.map((item) => {
            const active = current === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-1.5 px-3 font-display text-[15px] font-semibold tracking-[0.03em] uppercase transition-colors sm:px-4",
                  active ? "text-fg" : "text-fg-3 hover:text-fg"
                )}
              >
                {item.label}
                {item.href === "/saved/" && saved.length > 0 && (
                  <span className="num text-[11px] text-fg-3" aria-label={`${saved.length} saved`}>
                    {saved.length}
                  </span>
                )}
                {active && (
                  <span aria-hidden className="absolute inset-x-3 -bottom-px h-[2px] bg-accent sm:inset-x-4" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
