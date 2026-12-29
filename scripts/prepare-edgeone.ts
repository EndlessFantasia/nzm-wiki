import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MiB = 1024 * 1024;
const reserve = 128 * MiB;
const media = new Set(["icons", "webp", "images", "videos"]);

// Allow room for the collector to stage a second copy on the build filesystem.
export function checkStagingSpace(available: number, output: number) {
  if (available < output + reserve) {
    throw new Error(`EdgeOne staging needs ${Math.ceil(output / MiB)} MiB + 128 MiB reserve, ` +
      `only ${Math.floor(available / MiB)} MiB available`);
  }
}

export function prepareEdgeOne(root: string) {
  const out = path.join(root, "out");
  for (const name of ["index.html", "weapons.html", "perks.html", "enemies.html", "characters.html", "drops.html", "site-version.json"]) {
    const stat = fs.lstatSync(path.join(out, name), { throwIfNoEntry: false });
    if (!stat?.isFile() || !stat.size) throw new Error(`Missing or empty export: ${name}`);
  }

  // These are the same disposable Next intermediates previously cleared by the console command.
  for (const dir of ["cache", "server/app"]) {
    fs.rmSync(path.join(root, ".next", dir), { recursive: true, force: true });
  }
  const { bsize, bavail } = fs.statfsSync(out);
  let files = 0, output = 0, linked = 0;
  // Walk the export, never public: draft assets deliberately pruned by build-static must stay absent.
  for (const entry of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const target = path.join(entry.parentPath, entry.name);
    const relative = path.relative(out, target);
    if (!entry.isFile()) throw new Error(`Unexpected export entry: ${relative}`);
    const stat = fs.statSync(target, { bigint: true });
    files++;
    output += Math.ceil(Number(stat.size) / bsize) * bsize;
    if (!media.has(relative.split(path.sep, 1)[0])) continue;

    const source = path.join(root, "public", relative);
    const original = fs.lstatSync(source, { bigint: true });
    if (!original.isFile()) throw new Error(`Unexpected public asset: ${relative}`);
    if (original.dev === stat.dev && original.ino === stat.ino) continue;
    if (original.size !== stat.size || !fs.readFileSync(source).equals(fs.readFileSync(target))) {
      throw new Error(`Export differs from public: ${relative}`);
    }
    // Swap only the generated copy. A failed link must leave the original export intact.
    const pending = target + ".edgeone-link";
    fs.linkSync(source, pending);
    try {
      fs.renameSync(pending, target);
    } catch (error) {
      fs.unlinkSync(pending);
      throw error;
    }
    linked++;
  }
  const available = fs.statfsSync(out).bavail * bsize;
  console.log(`[EdgeOne] ${files} files, ${linked} linked, out ${Math.ceil(output / MiB)} MiB, ` +
    `free ${Math.floor(bavail * bsize / MiB)} -> ${Math.floor(available / MiB)} MiB`);
  checkStagingSpace(available, output);
  return { files, linked };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  prepareEdgeOne(process.cwd());
}
