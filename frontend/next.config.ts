import type { NextConfig } from "next";

/**
 * Fully static build for GitHub Pages: `next build` writes plain HTML/CSS/JS
 * to out/. No server, no API: data comes from src/data/snapshot.json and the
 * comp engine runs in the browser.
 *
 * NEXT_PUBLIC_BASE_PATH is the sub-path the site is served from. The Pages
 * workflow sets it to "/<repo-name>"; leave it unset for local dev.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  // /builder -> /builder/index.html, which GitHub Pages serves without redirects
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
