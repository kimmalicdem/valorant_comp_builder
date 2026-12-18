"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { toPng } from "html-to-image";
import { encodeComp } from "@/lib/comp-code";
import { asset } from "@/lib/paths";
import type { Agent, MapInfo, ScoreResult } from "@/lib/types";
import { BREAKDOWN_MAX } from "@/lib/types";
import { Icon } from "@/components/icon";
import { Button, ROLE_SHORT, roleColor } from "@/components/ui";

/**
 * "Export PNG": mounts an off-screen 1200x675 card (16:9, previews well in
 * Discord), waits for its images, renders it with html-to-image, unmounts.
 */
export function ExportImage({
  map,
  agents,
  score,
  disabled,
}: {
  map: MapInfo;
  agents: Agent[];
  score: ScoreResult | null;
  disabled: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [rendering, setRendering] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!rendering || !score) return;
    let cancelled = false;
    (async () => {
      try {
        const node = cardRef.current;
        if (!node) throw new Error("card not mounted");
        await Promise.all(
          [...node.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined))
        );
        await document.fonts.ready;
        const dataUrl = await toPng(node, { pixelRatio: 2, cacheBust: true });
        if (cancelled) return;
        const link = document.createElement("a");
        link.download = `comp-${map.name.toLowerCase()}-${score.score}.png`;
        link.href = dataUrl;
        link.click();
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rendering, map.name, score]);

  const code = encodeComp(map.name, agents.map((a) => a.name));

  return (
    <>
      <Button
        size="sm"
        disabled={disabled || rendering}
        onClick={() => {
          setFailed(false);
          setRendering(true);
        }}
        title={failed ? "Export failed. Try again." : "Download the lineup as a PNG"}
      >
        <Icon name={failed ? "warning" : "download"} size={15} />
        {rendering ? "Rendering…" : failed ? "Retry PNG" : "Export PNG"}
      </Button>

      {rendering && score && (
        <div aria-hidden className="pointer-events-none fixed top-0 -left-[3000px]">
          <div
            ref={cardRef}
            className="relative flex h-[675px] w-[1200px] flex-col justify-between overflow-hidden bg-ink-950 p-14 text-fg"
          >
            {map.splash && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={map.splash}
                alt=""
                crossOrigin="anonymous"
                className="absolute inset-y-0 right-0 h-full w-[62%] object-cover opacity-35 [mask-image:linear-gradient(90deg,transparent,#000_45%)]"
              />
            )}

            <div className="relative flex items-start justify-between">
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset("/gydrenzin-wordmark.png")} alt="" className="h-6 w-auto" />
                <p className="mt-3 font-display text-[22px] font-semibold tracking-[0.04em] text-fg-2 uppercase">
                  VLR Comp Builder
                </p>
              </div>
              <div className="text-right">
                <p className="font-display text-[64px] leading-none font-bold uppercase">{map.name}</p>
                {map.sites && <p className="num mt-2 text-[16px] text-fg-2">{map.sites}</p>}
              </div>
            </div>

            <ol className="relative flex gap-5">
              {agents.map((agent, i) => (
                <li key={agent.name} className="flex w-[148px] flex-col">
                  <span className="num text-[14px] text-fg-3">{String(i + 1).padStart(2, "0")}</span>
                  <span
                    className="relative mt-2 block size-[148px] overflow-hidden bg-ink-800 chamfer"
                    style={{ "--cut": "14px" } as CSSProperties}
                  >
                    {agent.display_icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={agent.display_icon} alt="" crossOrigin="anonymous" className="size-full object-cover" />
                    )}
                    <span className="absolute inset-x-0 bottom-0 h-[5px]" style={{ background: roleColor(agent.role) }} />
                  </span>
                  <span className="mt-3 font-display text-[28px] leading-none font-bold uppercase">{agent.name}</span>
                  <span className="num mt-1.5 text-[14px]" style={{ color: roleColor(agent.role) }}>
                    {ROLE_SHORT[agent.role]}
                  </span>
                </li>
              ))}
            </ol>

            <div className="relative flex items-end justify-between gap-10">
              <div className="flex items-center gap-5">
                <span
                  className={`flex size-[88px] items-center justify-center font-display text-[60px] leading-none font-bold chamfer ${
                    score.grade === "S" ? "bg-accent text-white" : "bg-ink-800 text-fg"
                  }`}
                >
                  {score.grade}
                </span>
                <div>
                  <p className="flex items-baseline gap-1.5">
                    <span className="num text-[64px] leading-none font-medium">{score.score}</span>
                    <span className="num text-[20px] text-fg-3">/100</span>
                  </p>
                  <p className="mt-1 text-[18px] font-medium text-fg-2">{score.label}</p>
                </div>
              </div>

              <dl className="grid flex-1 grid-cols-3 gap-x-6 gap-y-3">
                {Object.entries(BREAKDOWN_MAX).map(([category, max]) => {
                  const value = score.breakdown[category] ?? 0;
                  return (
                    <div key={category}>
                      <div className="flex justify-between text-[14px]">
                        <dt className="text-fg-2">{category}</dt>
                        <dd className="num">
                          {value}
                          <span className="text-fg-3">/{max}</span>
                        </dd>
                      </div>
                      <div className="mt-1 h-[5px] bg-ink-700">
                        <div
                          className={value / max < 0.4 ? "h-full bg-accent" : "h-full bg-fg-2"}
                          style={{ width: `${Math.max(0, (value / max) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </dl>
            </div>

            {code && (
              <p className="num absolute right-14 bottom-5 text-[13px] text-fg-3">{code}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
