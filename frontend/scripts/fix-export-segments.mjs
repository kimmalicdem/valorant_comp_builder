/**
 * Post-build fix for `next build` with `output: "export"` on Windows.
 *
 * Next 16 names per-segment prefetch files with path.relative(), which yields
 * backslashes on Windows, so files meant to be `builder/__next.builder.__PAGE__.txt`
 * land in `builder/__next.builder/__PAGE__.txt` and client prefetches 404.
 * This flattens any such folder back into dotted filenames. On Linux/macOS
 * (including the GitHub Pages workflow) there is nothing to fix and it exits.
 */
import { readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

const OUT = new URL("../out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("__next.")) await flatten(dir, entry.name);
    else await walk(full);
  }
}

async function flatten(parent, dirName) {
  const files = [];
  async function collect(dir, prefix) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}.${entry.name}` : entry.name;
      if (entry.isDirectory()) await collect(join(dir, entry.name), rel);
      else files.push({ from: join(dir, entry.name), to: join(parent, `${dirName}.${rel}`) });
    }
  }
  await collect(join(parent, dirName), "");
  for (const f of files) await rename(f.from, f.to);
  await rm(join(parent, dirName), { recursive: true, force: true });
  console.log(`fix-export-segments: flattened ${files.length} file(s) in ${join(parent, dirName)}`);
}

try {
  await stat(OUT);
} catch {
  process.exit(0); // no out/ (not a static export build)
}
await walk(OUT);
