/**
 * 从塔防导出表发现并导入敌人图鉴数据。
 *
 * 默认仅 dry-run：
 *   pnpm exec tsx scripts/import-td-enemies.ts
 *   pnpm exec tsx scripts/import-td-enemies.ts --write
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import matter from "gray-matter";
import sharp from "sharp";
import configData from "../data/enemies/td/import-config.json";

type EnemyType = "normal" | "elite" | "boss";
type Scalar = string | number;
type Frontmatter = Record<string, unknown>;
type RowMap<T> = Record<string, T>;

interface ImportFields {
  title: string;
  monster_id?: number;
  map?: string[];
  type: EnemyType;
  attack: Scalar;
  hp?: Scalar;
  base_hp?: number;
  hitback_hp?: Scalar;
  hardstraight_hp?: Scalar;
  weight: Scalar;
  speed?: Scalar;
  kill_money?: number;
  description: string;
}

interface ImportConfig {
  slugs: Record<string, string>;
  excludedTitles: Record<string, string>;
  overrides: Record<string, Partial<ImportFields>>;
}

type Text = { LocalizedString?: string; SourceString?: string };
type TDMap = { Description: Text; Shield: number; MapPriority: number; DiffDungeonId: string; ChallengeDungeonId: string; FreeChallengeDungeonId: string };
type Entrance = { map_name: Text; mode_type: Text; monster_tips_id: string };
type Tips = { boss_ids: string; elite_ids: string; monster_ids: string };
const localized = (text: Text) => text.LocalizedString ?? text.SourceString ?? "";

interface MonsterRow {
  bShouldCook?: boolean;
  UniqueMonsterID?: number;
  MonsterType?: number;
  Name?: string;
  NarrativeContent?: string;
  MonsterIcon?: { AssetPathName?: string };
  NPCBodyWeight?: number;
  MaxHealth?: number;
  SpellPower?: number;
  HitBackThreshold?: number;
}

interface AIParamRow {
  KillReward?: { RewardCoins?: number };
}

interface SourceCandidate {
  title: string;
  slug: string;
  fields: ImportFields;
  iconSource: string;
}

interface FileChange {
  title: string;
  filePath: string;
  kind: "add" | "update" | "unchanged";
  changedFields: string[];
  output?: string;
}

interface IconChange {
  title: string;
  pngPath: string;
  webpPath: string;
  pngChanged: boolean;
  webpChanged: boolean;
  png: Buffer;
  webp: Buffer;
}

export interface ImportPlan {
  candidates: SourceCandidate[];
  files: FileChange[];
  icons: IconChange[];
  excluded: Array<{ title: string; reason: string }>;
  blockers: string[];
}

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, "refs", "Exports", "NZM", "Content");
const TABLE_DIR = path.join(CONTENT_DIR, "DataTables");
const ENEMY_DIR = path.join(ROOT, "data", "enemies", "td");
const PNG_DIR = path.join(ROOT, "public", "icons", "enemies", "td");
const WEBP_DIR = path.join(ROOT, "public", "webp", "icons", "enemies", "td");
const CONFIG = configData as ImportConfig;

const IMPORT_FIELD_ORDER = [
  "title",
  "nickname",
  "monster_id",
  "map",
  "type",
  "attack",
  "hp",
  "base_hp",
  "hitback_hp",
  "hardstraight_hp",
  "weight",
  "speed",
  "kill_money",
  "attack_range",
  "search_range",
  "description",
] as const;

function readRows<T>(relativePath: string): RowMap<T> {
  const filePath = path.join(TABLE_DIR, relativePath);
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Array<{
    Rows?: RowMap<T>;
  }>;
  const rows = parsed[0]?.Rows;
  if (!rows) throw new Error(`Data table rows not found: ${relativePath}`);
  return rows;
}

export function mapMonsterType(value: number | undefined): EnemyType | null {
  if (value === 3 || value === 4) return "normal";
  if (value === 5) return "elite";
  if (value === 7) return "boss";
  return null;
}

export function normalizeNarrative(value: string | undefined): string {
  if (!value || value === "None") return "";
  return value
    .replace(/(?:<br\s*\/?>\s*)+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function iconSourceFromAsset(assetPath: string | undefined): string | null {
  if (!assetPath || assetPath === "None") return null;
  const packagePath = assetPath.split(".")[0];
  if (!packagePath.startsWith("/Game/")) return null;
  const source = path.join(
    CONTENT_DIR,
    `${packagePath.slice("/Game/".length)}.png`,
  );
  return fs.existsSync(source) ? source : null;
}

function compareValues(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function orderedFrontmatter(data: Frontmatter): Frontmatter {
  const ordered: Frontmatter = {};
  for (const key of IMPORT_FIELD_ORDER) {
    if (key in data) ordered[key] = data[key];
  }
  for (const [key, value] of Object.entries(data)) {
    if (!(key in ordered)) ordered[key] = value;
  }
  return ordered;
}

export function mergeFrontmatter(
  existing: Frontmatter | null,
  fields: ImportFields,
): Frontmatter {
  const merged: Frontmatter = existing ? { ...existing } : {};

  if (!existing && fields.type !== "boss") merged.nickname = "";
  // 仅覆盖来源实际提供的字段，保留人工记录的射程、速度和机制信息。
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) merged[key] = value;
  }
  if (fields.kill_money === undefined) delete merged.kill_money;
  if (fields.hp !== undefined) delete merged.base_hp;
  else if (fields.base_hp !== undefined) delete merged.hp;

  return orderedFrontmatter(merged);
}

function changedFieldNames(before: Frontmatter, after: Frontmatter): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => !compareValues(before[key], after[key]));
}

function buildFields(
  title: string,
  slug: string,
  monster: MonsterRow,
  aiParam: AIParamRow | undefined,
  blockers: string[],
): ImportFields | null {
  const type = mapMonsterType(monster.MonsterType);
  if (!type) {
    blockers.push(`${title}: unsupported MonsterType ${monster.MonsterType ?? "missing"}`);
    return null;
  }

  const required = {
    SpellPower: monster.SpellPower,
    MaxHealth: monster.MaxHealth,
    NPCBodyWeight: monster.NPCBodyWeight,
  };
  for (const [field, value] of Object.entries(required)) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      blockers.push(`${title}: invalid ${field}`);
      return null;
    }
  }

  const override = CONFIG.overrides[slug] ?? {};
  const rawDescription = normalizeNarrative(monster.NarrativeContent);
  if (/XXX/i.test(rawDescription) && override.description === undefined) {
    blockers.push(`${title}: NarrativeContent contains placeholder text`);
    return null;
  }

  const rewardCoins = aiParam?.KillReward?.RewardCoins;
  const base: ImportFields = {
    title,
    type,
    attack: monster.SpellPower as number,
    // 已有首领的人工血量在 overrides 中保留。缺少换算依据时只列基础配置。
    ...(type !== "boss" ? { hp: monster.MaxHealth } : override.hp === undefined ? { base_hp: monster.MaxHealth } : {}),
    weight: monster.NPCBodyWeight as number,
    ...(type === "boss" ? {} : { kill_money: rewardCoins }),
    description: rawDescription,
  };

  return { ...base, ...override };
}

// 选图入口给出的是敌人提示名单。靶场预设还包含未选用的变体，不能充当地图归属。
export function getTowerRoster(maps: TDMap[], entrances: RowMap<Entrance>, tips: RowMap<Tips>) {
  const roster = new Map<number, Set<string>>();
  for (const map of [...maps].sort((a, b) => a.MapPriority - b.MapPriority)) {
    const name = localized(map.Description);
    if (map.Shield || name.includes("训练")) continue;
    const ids = [...map.DiffDungeonId.split("|"), map.ChallengeDungeonId, map.FreeChallengeDungeonId].filter(Boolean);
    for (const id of ids) {
      const entrance = entrances[id];
      if (!entrance || localized(entrance.mode_type) !== "塔防" || localized(entrance.map_name) !== name) {
        throw new Error(`${name}: invalid tower entrance ${id}`);
      }
      const row = tips[entrance.monster_tips_id];
      if (!row) throw new Error(`${name}: missing monster tips for ${id}`);
      for (const list of [row.boss_ids, row.elite_ids, row.monster_ids]) {
        for (const key of list.split("|").filter(Boolean)) {
          const monsterId = Number(key);
          if (!Number.isSafeInteger(monsterId) || monsterId <= 0) throw new Error(`Invalid monster id ${key}`);
          if (!roster.has(monsterId)) roster.set(monsterId, new Set());
          roster.get(monsterId)!.add(name);
        }
      }
    }
  }
  return roster;
}

function bufferChanged(filePath: string, next: Buffer): boolean {
  return !fs.existsSync(filePath) || !fs.readFileSync(filePath).equals(next);
}

export async function createImportPlan(): Promise<ImportPlan> {
  const blockers: string[] = [];
  const excluded: ImportPlan["excluded"] = [];
  const roster = getTowerRoster(
    Object.values(readRows<TDMap>("LuaDataTable/TDMapListTable.json")),
    readRows<Entrance>("System/Dungeon/NewEntranceInfoTable.json"),
    readRows<Tips>("System/Dungeon/DungeonMonsterTipsTable.json"),
  );
  const monsters = readRows<MonsterRow>("MonsterUniqueIDTable.json");
  const aiParams = readRows<AIParamRow>("TowerDefense/TowerDefenseAIParamTable.json");
  const candidates: SourceCandidate[] = [];
  const slugs = new Set<string>();
  for (const [sourceId, maps] of roster) {
    const monster = monsters[sourceId];
    const title = monster?.Name;
    if (!monster?.bShouldCook || !title || title === "None") {
      blockers.push(`${sourceId}: missing packaged monster identity`);
      continue;
    }
    const reason = CONFIG.excludedTitles[title];
    if (reason) {
      excluded.push({ title, reason });
      continue;
    }
    const slug = CONFIG.slugs[sourceId] ?? title;
    if (slugs.has(slug) || /[/\\]/.test(slug)) throw new Error(`Unsafe or duplicate TD slug ${slug}`);
    slugs.add(slug);
    const iconSource = iconSourceFromAsset(monster.MonsterIcon?.AssetPathName);
    if (!iconSource) {
      blockers.push(`${title} (${sourceId}): missing source icon`);
      continue;
    }
    const fields = buildFields(title, slug, monster, aiParams[sourceId], blockers);
    if (fields) candidates.push({ title, slug, fields: { ...fields, monster_id: sourceId, map: [...maps] }, iconSource });
  }
  const files: FileChange[] = [];
  const icons: IconChange[] = [];

  for (const candidate of candidates) {
    const filePath = path.join(ENEMY_DIR, `${candidate.slug}.mdx`);
    const parsed = fs.existsSync(filePath) ? matter(fs.readFileSync(filePath, "utf8")) : null;
    if (parsed?.data.monster_id && parsed.data.monster_id !== candidate.fields.monster_id) {
      throw new Error(`${candidate.slug}: monster identity changed`);
    }
    const nextData = mergeFrontmatter(parsed?.data ?? null, candidate.fields);
    const changedFields = parsed
      ? changedFieldNames(parsed.data, nextData)
      : Object.keys(nextData);
    const kind: FileChange["kind"] = !parsed
      ? "add"
      : changedFields.length > 0
        ? "update"
        : "unchanged";
    const output =
      kind === "unchanged"
        ? undefined
        : `${matter.stringify(parsed?.content ?? "", nextData).trimEnd()}\n`;
    files.push({
      title: candidate.title,
      filePath,
      kind,
      changedFields,
      output,
    });

    const png = fs.readFileSync(candidate.iconSource);
    const webp = await sharp(png)
      .webp({ quality: 80, alphaQuality: 100 })
      .toBuffer();
    const pngPath = path.join(PNG_DIR, candidate.fields.type, `${candidate.slug}.png`);
    const webpPath = path.join(
      WEBP_DIR,
      candidate.fields.type,
      `${candidate.slug}.webp`,
    );
    icons.push({
      title: candidate.title,
      pngPath,
      webpPath,
      pngChanged: bufferChanged(pngPath, png),
      webpChanged: bufferChanged(webpPath, webp),
      png,
      webp,
    });
  }

  return { candidates, files, icons, excluded, blockers };
}

function relative(filePath: string): string {
  return path.relative(ROOT, filePath);
}

function printPlan(plan: ImportPlan, write: boolean) {
  const added = plan.files.filter((file) => file.kind === "add");
  const updated = plan.files.filter((file) => file.kind === "update");
  const unchanged = plan.files.filter((file) => file.kind === "unchanged");
  const iconUpdates = plan.icons.filter(
    (icon) => icon.pngChanged || icon.webpChanged,
  );

  console.log(`${write ? "Writing" : "Dry run"} ${plan.candidates.length} TD enemies.`);
  console.log(
    `MDX: ${added.length} add, ${updated.length} update, ${unchanged.length} unchanged.`,
  );
  for (const file of [...added, ...updated]) {
    console.log(
      `- ${file.kind}: ${relative(file.filePath)} [${file.changedFields.join(", ")}]`,
    );
  }
  console.log(`Icons: ${iconUpdates.length} changed.`);
  for (const icon of iconUpdates) {
    const formats = [
      icon.pngChanged ? "png" : "",
      icon.webpChanged ? "webp" : "",
    ].filter(Boolean);
    console.log(`- ${icon.title}: ${formats.join(", ")}`);
  }
  console.log(`Excluded: ${plan.excluded.length}.`);
  for (const item of plan.excluded) {
    console.log(`- ${item.title}: ${item.reason}`);
  }
  console.log(`Blockers: ${plan.blockers.length}.`);
  for (const blocker of plan.blockers) console.log(`- ${blocker}`);
}

async function writePlan(plan: ImportPlan) {
  for (const file of plan.files) {
    if (file.output === undefined) continue;
    fs.writeFileSync(file.filePath, file.output, "utf8");
  }
  for (const icon of plan.icons) {
    if (icon.pngChanged) {
      fs.mkdirSync(path.dirname(icon.pngPath), { recursive: true });
      fs.writeFileSync(icon.pngPath, icon.png);
    }
    if (icon.webpChanged) {
      fs.mkdirSync(path.dirname(icon.webpPath), { recursive: true });
      fs.writeFileSync(icon.webpPath, icon.webp);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const unknown = args.filter((arg) => arg !== "--write");
  if (unknown.length > 0) {
    throw new Error(`Unknown argument: ${unknown.join(", ")}`);
  }

  const plan = await createImportPlan();
  printPlan(plan, write);
  if (plan.blockers.length > 0) {
    process.exitCode = 1;
    return;
  }
  if (write) {
    await writePlan(plan);
    console.log("TD enemy import completed.");
  } else {
    console.log("Run with --write to apply this import.");
  }
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryPath === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
