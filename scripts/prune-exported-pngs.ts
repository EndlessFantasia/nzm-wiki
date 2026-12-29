import fs from "node:fs";
import path from "node:path";

// Only request URLs matter here. Next also serializes the original PNG names in
// component data, where getAssetPath() will turn them into WebP URLs at runtime.
function collectPngUrls(text: string, file: string, basePath: string, keep: Set<string>) {
  if (!text.includes(".png")) return;
  const page = new URL(`${basePath}/${file}`, "https://nzm-wiki.com");
  const urls = /(?:\b(src|href|poster|content|(?:image)?srcset)\s*=\s*|\burl\(\s*)(?:"([^"]*)"|'([^']*)'|([^\s)>]+))/gi;
  for (const match of text.replaceAll("&quot;", '"').matchAll(urls)) {
    const value = match[2] ?? match[3] ?? match[4];
    if (!value.includes(".png")) continue;
    const candidates = match[1]?.toLowerCase().endsWith("srcset") ? value.split(/,\s*/) : [value];
    for (const candidate of candidates) {
      const url = new URL(candidate.replace(/\s+[\d.]+[wx]$/, "").replaceAll("&amp;", "&"), page);
      if (!url.pathname.endsWith(".png")) continue;
      const pathname = decodeURIComponent(url.pathname);
      keep.add(pathname.startsWith(basePath + "/") ? pathname.slice(basePath.length + 1) : pathname.slice(1));
    }
  }
}

/** Remove only exported copies of public assets with a published WebP mirror. */
export function pruneExportedPngs(root = process.cwd(), basePath = process.env.NEXT_PUBLIC_BASE_PATH || "") {
  const out = path.join(root, "out");
  if (!fs.lstatSync(out).isDirectory()) throw new Error("Expected a real static export directory");
  const keep = new Set<string>();
  const candidates: string[] = [];
  const mirrors = new Set<string>();
  for (const entry of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Unexpected symlink in static export: ${file}`);
    if (!entry.isFile()) continue;
    const name = path.relative(out, file).split(path.sep).join("/");
    if (name.endsWith(".html") || name.endsWith(".css")) {
      collectPngUrls(fs.readFileSync(file, "utf8"), name, basePath, keep);
    } else if (name.startsWith("webp/") && name.endsWith(".webp")) {
      mirrors.add(name);
    } else if (/^(?:icons|images|halfmaps|spritesheets)\/.+\.png$/.test(name)) {
      candidates.push(name);
    }
  }

  let removed = 0, bytes = 0;
  for (const name of candidates) {
    const mirror = `webp/${name.slice(0, -4)}.webp`;
    if (keep.has(name) || !mirrors.has(mirror)) continue;
    if (!fs.lstatSync(path.join(root, "public", name), { throwIfNoEntry: false })?.isFile()) continue;
    const image = fs.readFileSync(path.join(out, mirror));
    if (image.length < 20 || image.toString("ascii", 0, 4) !== "RIFF" ||
        image.toString("ascii", 8, 12) !== "WEBP" || image.readUInt32LE(4) + 8 !== image.length) continue;
    const file = path.join(out, name);
    bytes += fs.statSync(file).size;
    fs.unlinkSync(file);
    removed++;
  }
  return { removed, bytes };
}
