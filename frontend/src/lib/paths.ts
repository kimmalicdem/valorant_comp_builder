/**
 * The site may be served from a sub-path (GitHub Pages: /<repo-name>).
 * next/link adds it automatically; raw <img> src values and URLs built by
 * hand need it added here.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Path for a file in public/, e.g. asset("/logo.png"). */
export function asset(path: string): string {
  return `${BASE_PATH}${path}`;
}

/** Path to the builder with a comp preloaded. */
export function builderHref(map: string, agents: string[] = []): string {
  const params = new URLSearchParams({ map });
  if (agents.length > 0) params.set("agents", agents.join(","));
  return `/builder/?${params}`;
}

/** Absolute, shareable URL for the builder loaded from a comp code. */
export function shareUrl(code: string): string {
  return `${window.location.origin}${BASE_PATH}/builder/?code=${encodeURIComponent(code)}`;
}
