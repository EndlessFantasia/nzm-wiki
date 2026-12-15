import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import sharp from "sharp";

async function main() {
const { values } = parseArgs({ options: {
  "content-root": { type: "string" }, atlas: { type: "string" }, manifest: { type: "string" }, write: { type: "boolean" },
} });
if (!values["content-root"] || !values.atlas || !values.manifest) throw new Error("Usage: tsx scripts/lighthouse/project-artwork.ts --content-root PATH --atlas PNG --manifest images.jsonl [--write]");
const root = path.resolve(values["content-root"]);
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const rows = (file: string) => read(path.join(root, file)).find((entry: { Rows?: unknown }) => entry.Rows).Rows;
const setPath = "DataTables/LuaDataTable/WeaponModSetTable.json";
const colorPath = "DataTables/UMGStyle/NZSlateColorStyleInfoDataTable.json";
const sets = rows(setPath), colors = rows(colorPath);
const texture = "UI/UI_Textures/Icons/Rogue/Bonds/TexGen/T_Bonds_0_0";
const atlas = fs.readFileSync(values.atlas);
const exports = fs.readFileSync(values.manifest, "utf8").trim().split(/\r?\n/).map(line => JSON.parse(line));
const source = exports.find(entry => entry.asset === `NZM/Content/${texture}.uasset` && entry.status === "published");
if (!source || source.pngSha256 !== digest(atlas)) throw new Error("Atlas PNG does not match the selected decoded export manifest");
const metadata = await sharp(atlas).metadata();
if (metadata.width !== source.width || metadata.height !== source.height) throw new Error("Atlas size does not match its exported mip");
const bindings: Record<string, { icon: string; active: string; inactive: string }> = {};
const evidence: unknown[] = [];
const images: { file: string; bytes: Buffer }[] = [];
const names = ["血怒", "疾风连", "灵能", "储钱罐"];
for (const [index, name] of names.entries()) {
  const id = String(1013 + index), set = sets[id];
  if (set.SetName.LocalizedString !== name) throw new Error(`Bond identity changed: ${id}`);
  const spritePath = set.SetSimpleIcon.AssetPathName.split(".")[0].replace(/^\/Game\//, "") + ".json";
  const spriteBytes = fs.readFileSync(path.join(root, spritePath));
  const sprite = read(path.join(root, spritePath)).find((entry: { Type: string }) => entry.Type === "PaperSprite").Properties;
  if (sprite.BakedSourceTexture.ObjectPath.split(".")[0] !== `NZM/Content/${texture}`) throw new Error(`Unexpected atlas: ${name}`);
  const crop = { left: sprite.BakedSourceUV.X, top: sprite.BakedSourceUV.Y,
    width: sprite.BakedSourceDimension.X, height: sprite.BakedSourceDimension.Y };
  if (![crop.left, crop.top, crop.width, crop.height].every(Number.isSafeInteger) ||
    crop.left < 0 || crop.top < 0 || crop.width <= 0 || crop.height <= 0 ||
    crop.left + crop.width > metadata.width! || crop.top + crop.height > metadata.height!) throw new Error(`Invalid atlas crop: ${name}`);
  const png = await sharp(atlas).extract(crop).png().toBuffer();
  const pixels = await sharp(png).ensureAlpha().raw().toBuffer();
  const alpha = pixels.filter((_, offset) => offset % 4 === 3);
  if (!alpha.some(value => value === 0) || !alpha.some(value => value > 0)) throw new Error(`Empty or opaque placeholder crop: ${name}`);
  const hex = (row: string) => {
    const color = colors[row]?.ColorStyle?.SpecifiedColor;
    if (!color || color.A !== 1 || !/^[0-9A-F]{6}$/i.test(color.Hex)) throw new Error(`Unreviewed bond color: ${row}`);
    return `#${color.Hex.toUpperCase()}`;
  };
  const file = path.basename(spritePath, ".json").replace(/^T_Bonds_0_0_/, "T_");
  const icon = `/icons/lighthouse/bonds/${file}.png`;
  bindings[name] = { icon, active: hex(set.SetColor), inactive: hex(set.InactivateSetColor) };
  images.push({ file: path.join("public", icon), bytes: png },
    { file: path.join("public/webp", icon.replace(/\.png$/, ".webp")), bytes: await sharp(png).webp({ lossless: true }).toBuffer() });
  evidence.push({ id, name, sprite: spritePath, spriteSha256: digest(spriteBytes), crop,
    setColor: set.SetColor, inactiveSetColor: set.InactivateSetColor,
    active: colors[set.SetColor].ColorStyle.SpecifiedColor, inactive: colors[set.InactivateSetColor].ColorStyle.SpecifiedColor,
    pngSha256: digest(png) });
}
if (values.write) {
  // Validate every selected crop before writing any published resource.
  for (const { file, bytes } of images) {
    if (fs.existsSync(file) && digest(fs.readFileSync(file)) !== digest(bytes)) throw new Error(`Refusing to overwrite changed artwork: ${file}`);
  }
  for (const { file, bytes } of images) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, bytes);
  }
  const output = {
    "data/lighthouse/bond-artwork.json": bindings,
    "data/lighthouse/artwork-evidence.json": { schemaVersion: 1, atlas: `NZM/Content/${texture}.uasset`, atlasPngSha256: digest(atlas),
      sourceContainer: source.sourceContainer, sourceReadOrder: source.sourceReadOrder, payloadSha256: source.payloadSha256,
      atlasSize: { width: metadata.width, height: metadata.height },
      files: [setPath, colorPath].map(file => ({ path: file, sha256: digest(fs.readFileSync(path.join(root, file))) })), bonds: evidence },
  };
  for (const [file, data] of Object.entries(output)) fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}
console.log(`Reviewed ${names.length} Lighthouse bond sprites and source colors${values.write ? "; written" : "; no writes"}.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
