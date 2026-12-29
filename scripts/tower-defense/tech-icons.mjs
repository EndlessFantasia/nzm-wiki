// Only the referenced PaperSprite regions are published. UVs from the corresponding
// pakchunk23 sprites, verified against the base pakchunk26 2048×2048 atlas.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const tree = JSON.parse(fs.readFileSync("data/tower-defense/technology.json", "utf8"));
const crops = {
  "05": [263, 263], "06": [523, 263], "07": [783, 263], "08": [3, 523],
  "09": [263, 523], "10": [523, 523], "11": [783, 523], "12": [3, 783],
  "13": [263, 783], "17": [3, 1303], "18": [3, 1563], "19": [263, 1043], "20": [523, 1043],
};
const root = "public/webp/icons/tower-tech";
const source = "refs/Exports/NZM/Content/UI/UI_Textures/Icons/TowerDefenseTechnology";
const atlas = process.argv[2];
if (!atlas) throw new Error("Usage: node scripts/tower-defense/tech-icons.mjs <atlas.png> [--write]");
const metadata = await sharp(atlas).metadata();
if (metadata.width !== 2048 || metadata.height !== 2048) throw new Error("Check PaperSprite UVs for this atlas");
const write = process.argv.includes("--write");
if (write) fs.mkdirSync(root, { recursive: true });
const ids = new Set(tree.nodes.map(n => n.icon));
for (const id of ids) {
  let image;
  if (id.startsWith("atlas-")) {
    const [left, top] = crops[id.slice(6)];
    image = sharp(atlas).extract({ left, top, width: 256, height: 256 });
  } else {
    image = sharp(path.join(source, `T_Icon_TD_Technology_${id}.png`));
  }
  const file = path.join(root, id + ".webp");
  const bytes = await image.webp({ lossless: true }).toBuffer();
  if (write) fs.writeFileSync(file, bytes);
  if (!bytes.equals(fs.readFileSync(file))) throw new Error("Stale technology icon " + id);
}
console.log(ids.size, "technology icons verified");
