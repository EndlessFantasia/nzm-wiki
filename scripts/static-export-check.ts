import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import matter from "gray-matter";
import { getPageExtensions, isS4SeasonTalentDraft } from "./static-build-config";

// On Windows Next may leave route separators inside a segment filename.
// The browser always requests __next.<group>.<route>.__PAGE__.txt.
export function normalizeExportedSegments(out: string) {
  let normalized = 0;
  for (const entry of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".txt")) continue;
    const file = path.join(entry.parentPath, entry.name);
    const parts = path.relative(out, file).split(path.sep);
    const start = parts.findIndex(part => part.startsWith("__next."));
    if (start < 0 || start === parts.length - 1) continue;
    const route = path.join(out, ...parts.slice(0, start));
    if (!fs.existsSync(path.join(route, "__next._tree.txt"))) continue;
    const target = path.join(route, parts.slice(start).join("."));
    if (fs.existsSync(target)) throw new Error(`Duplicate Next segment: ${target}`);
    fs.renameSync(file, target);
    normalized++;
  }
  return normalized;
}

/** Check the actual build config and exported pages, rather than compiler success alone. */
export function assertStaticExport(root = process.cwd()): number {
  const manifestFile = path.join(root, process.env.NEXT_DIST_DIR || ".next", "required-server-files.json");
  const { config } = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as {
    config: { configFileName: string; pageExtensions: string[] };
  };
  const expectedExtensions = getPageExtensions(false, root);
  if (config.configFileName !== "next.config.ts" ||
    !isDeepStrictEqual([...config.pageExtensions].sort(), expectedExtensions.sort())) {
    throw new Error(`Static export used ${config.configFileName} with unexpected pageExtensions; ` +
      "next.config.ts must remain the only Next configuration. Check deployment config injection.");
  }

  const catalog = JSON.parse(fs.readFileSync(path.join(root, "data/overlimit/current.json"), "utf8")) as {
    withdrawn?: boolean; cards: { id: string }[];
  };
  const requiredPages = catalog.withdrawn === true ? [] : catalog.cards.map(card => `/overlimit/${card.id}`);
  if (fs.existsSync(path.join(root, "data/collections"))) {
    requiredPages.push("/characters", "/weapons/skins", "/traps/skins", "/drops");
  }
  if (fs.existsSync(path.join(root, "data/time-hunt/codex.json"))) requiredPages.push("/time-hunt");
  const speedrunFile = path.join(root, "data/guides/hunting-speedrun.json");
  if (fs.existsSync(speedrunFile)) {
    const speedrun = JSON.parse(fs.readFileSync(speedrunFile, "utf8")) as { cards: { slug: string }[] };
    requiredPages.push("/hunting-speedrun", "/posts/hunting-speedrun", ...speedrun.cards.map(card => `/cards/${card.slug}`));
  }
  if (fs.existsSync(path.join(root, "data/tower-defense/technology.json"))) {
    requiredPages.push("/tower-defense", "/tower-defense/tech", "/tower-defense/compare", "/traps");
    const directory = path.join(root, "data/traps");
    for (const name of fs.readdirSync(directory)) {
      if (name.endsWith(".mdx") && !matter.read(path.join(directory, name)).data.draft) {
        requiredPages.push(`/traps/${name.slice(0, -4)}`);
      }
    }
  }
  if (fs.existsSync(path.join(root, "data/enemies"))) {
    requiredPages.push("/enemies", "/bosses", "/enemies/lc/monsters", "/enemies/td", "/enemies/lc/shooting-range");
    const index = JSON.parse(fs.readFileSync(path.join(root, "out/search-index.json"), "utf8")) as { path: string }[];
    for (const item of index) {
      if (/^\/(?:bosses|enemies\/lc\/monsters|enemies\/td)\/[^/?#]+$/.test(item.path)) requiredPages.push(item.path);
    }
  }
  const lighthouseFile = path.join(root, "data/lighthouse/catalog.json");
  if (fs.existsSync(lighthouseFile)) {
    const lighthouse = JSON.parse(fs.readFileSync(lighthouseFile, "utf8")) as { cards: { id: string }[] };
    requiredPages.push("/lighthouse", ...lighthouse.cards.map(card => `/lighthouse/${card.id}`));
  }
  if (!isS4SeasonTalentDraft(root)) {
    requiredPages.push(...["black-hole", "dual-star", "matrix-symbiosis"].map(id => `/guides/season-talents/s4/${id}`));
  }
  const versionFile = path.join(root, "config/content-version.json");
  if (fs.existsSync(versionFile) && JSON.parse(fs.readFileSync(versionFile, "utf8")).version === "s4.5") {
    requiredPages.push("/s4-5", "/guides/season-talents/s4/rift-focus", "/weapons/四维势", "/weapons/td/四维势");
  }
  if (fs.existsSync(versionFile) && JSON.parse(fs.readFileSync(versionFile, "utf8")).preview?.version === "s4.5") {
    requiredPages.push("/preview", "/guides/season-talents/s4/rift-focus", "/perks/preview", "/weapons/四维势", "/weapons/td/四维势");
  }
  const missing = requiredPages.filter(route => {
    const outputPath = path.join(root, "out", route.slice(1));
    return ![`${outputPath}.html`, path.join(outputPath, "index.html")].some(file =>
      fs.existsSync(file) && fs.statSync(file).isFile());
  });
  if (missing.length > 0) {
    throw new Error(`Static export is missing ${missing.length} published pages: ${missing.slice(0, 5).join(", ")}`);
  }
  return requiredPages.length;
}
