import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = "refs/Exports/NZM/Content";
const check = process.argv.includes("--check");

export type Asset = { AssetPathName: string };
export type Localized = { SourceString: string };

export function table<T>(name: string): Record<string, T> {
  const file = path.join(root, "DataTables", name + ".json");
  const rows = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""))[0].Rows;
  assert(rows && Object.keys(rows).length, name);
  return rows;
}

export function effectDefaults(asset: Asset): Record<string, unknown> {
  assert(asset.AssetPathName.startsWith("/Game/Abilities/MGE/LieChangJingSu/"));
  const source = asset.AssetPathName.split(".")[0].slice("/Game/".length);
  const exports: { Name: string; Properties?: Record<string, unknown> }[] =
    JSON.parse(fs.readFileSync(path.join(root, source + ".json"), "utf8").replace(/^\uFEFF/, ""));
  const defaults = exports.find(entry => entry.Name.startsWith("Default__"))?.Properties;
  assert(defaults, source);
  return defaults;
}

export function shared<T>(values: T[]): T {
  assert(values.length, "配置为空");
  for (const value of values) assert.deepEqual(value, values[0], "同组配置已分化，需要分别处理");
  return values[0];
}

function output(file: string, contents: Buffer) {
  if (fs.existsSync(file) && fs.readFileSync(file).equals(contents)) return;
  assert(!check, `${file} 与正式服投影不符`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

export async function icon(asset: Asset, target: string, width?: number) {
  assert(asset.AssetPathName.startsWith("/Game/UI/UI_Textures/"));
  assert(/^\/icons\/[\w/-]+\.webp$/.test(target));
  const source = asset.AssetPathName.split(".")[0].slice("/Game/".length);
  const image = await sharp(path.join(root, source + ".png")).resize({ width, withoutEnlargement: true })
    .webp({ quality: 92 }).toBuffer();
  output("public" + target, image);
  return target;
}

export function save(file: string, data: object) {
  output(file, Buffer.from(JSON.stringify(data, null, 2) + "\n"));
  console.log(`${check ? "已核对" : "已生成"} ${file}`);
}
