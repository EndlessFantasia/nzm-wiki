import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import matter from "gray-matter";
import YAML from "yaml";
import { createNumModifierResolver, type NumModifierValueExpression } from "../../lib/num-modifier";
import { NUM_MODIFIER_SEMANTICS, NUM_MODIFIER_LOCK } from "../../lib/num-modifier-data";
import { parseModifierProviderRegistry, type ModifierProviderRegistry } from "../../lib/modifier-provider-registry";
import { getActivePreview } from "../../lib/content-preview";

type Row = Record<string, unknown>;
const arg = process.argv.indexOf("--content-root");
if (arg < 0 || !process.argv[arg + 1]) throw new Error("Explicit --content-root required");
if (!process.argv.includes("--write")) throw new Error("Reviewed S4.5 replay requires explicit --write; ordinary builds never rewrite MDX.");
assert.equal(getActivePreview()?.version, "s4.5", "This review only applies to S4.5");
const root = path.resolve(process.argv[arg + 1]);
const planned = new Map<string, string>();
const read = (relative: string) => JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
const rows = (relative: string): Record<string, Row> => read(relative)[0].Rows;
const modFile = "Attributes/AutoGenerate/numerical_modifier_config.json";
const modifiers = rows(modFile);
const mods = rows("DataTables/LuaDataTable/WeaponModItemData.json");
const passives = rows("DataTables/MGE/MGEPassive_BD.json");
const mges = rows("DataTables/MGE/GPModularGameplayEffectTable.json");
const descriptions = rows("DataTables/MGE/DT_GPMGESkillDesConfig_BD.json");
const buffs = rows("DataTables/Buff/BuffConfigDatatableNew.json");
const selected: Record<string, Row> = {};
const registry = parseModifierProviderRegistry(JSON.parse(fs.readFileSync("data/modifier-providers.json", "utf8")));
const oldRegistry = structuredClone(registry);
registry.providers = registry.providers.filter(row => !row.id.startsWith("perk:s4.5-preview:"));
registry.exclusions = registry.exclusions.filter(row => !row.id.startsWith("perk:s4.5-preview:"));
const review: Row[] = [];
const strong = (value: unknown) => `<strong>${value}</strong>`;
const number = (row: Row, key: string) => {
  assert.equal(typeof row[key], "number", key);
  return row[key] as number;
};
const cdo = (file: string): Row => read(file).find((row: { Name: string }) => row.Name.startsWith("Default__"))?.Properties ?? {};
const genericSnapshot = "kismet/test/20261030T080549Z-f4ac361088bc45e3b57a63937e72785d";
const weaponSnapshot = "kismet/test/20261030T080401Z-37ee9bb0b5354b01b02a83ca3a248b18";
const execution = (snapshot: string, asset: string) => {
  const file = `json/NZM/Content/${asset.replace(/\.json$/, ".uasset.json")}`;
  const bytes = fs.readFileSync(`${snapshot}/${file}`);
  const manifest = JSON.parse(fs.readFileSync(`${snapshot}/manifest.json`, "utf8"));
  assert.equal(manifest.dataset, "test");
  assert.equal(manifest.status, "exported");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  assert.equal(sha256, manifest.files.find((row: { path: string }) => row.path === file)?.sha256.toLowerCase());
  return { path: `${snapshot}/${file}`, sha256, objects: JSON.parse(bytes.toString("utf8")) as { Name: string; ScriptBytecode?: Row[] }[] };
};
const text = (value: unknown) => (value as { LocalizedString?: string; SourceString?: string })?.LocalizedString ?? (value as { SourceString?: string })?.SourceString ?? "";
const noDamage: Record<string, string> = {
  "20703040579": "回复弹药与汲取状态，不属于伤害乘区。",
  "20703040580": "技能能量及充能速度，不属于伤害乘区。",
  "20703040583": "弹药消耗与装填，不属于伤害乘区。",
  "20703040644": "武器技能充能速度，不属于伤害乘区。",
  "20703040647": "狂热射击的弹药与射速效果，不属于伤害乘区。",
  "20703040648": "获取光能量，不属于伤害乘区。",
  "20703040588": "光能量和技能回充，不属于伤害乘区。",
  "20703040593": "自然充能开关与命中回充只改变武器技能充能。",
};
const conditions: Record<string, string> = {
  "111051061": "每层，最多3层，持续3秒", "111051062": "常驻", "111051063": "命中印记15次后，持续8秒",
  "111051064": "过载期间每20次命中获得一层，最多5层，持续5秒", "111051065": "每层，最多5层，停火清空",
  "111051066": "同一目标连续命中3次后的每层，最多12层", "111051067": "目标每层锁定，最多10层",
  "111051068": "目标锁定至少6层时，武器技能伤害", "111051069": "疾步期间，持续6秒", "111051070": "疾步期间，持续6秒",
  "120100495": "每次雷击，动态系数上限3", "120100496": "强化状态下获得光能量后，持续5秒",
  "120100497": "猎场雷击命中目标", "120100498": "塔防雷击命中目标",
};

for (const relative of fs.readdirSync("data/perk-preview", { recursive: true }).filter(file => String(file).endsWith(".mdx"))) {
  const file = path.join("data/perk-preview", String(relative));
  const parsed = matter.read(file);
  const data = parsed.data;
  const id = String(data.id);
  const mod = Object.values(mods).find(row => String(row.MODItemID) === id)!;
  assert.ok(mod, id);
  const passiveKey = String(mod.PassiveSkill_ID).replace(":", "_");
  const passive = passives[passiveKey];
  const mgeId = (passive.MGE as { Id: string }).Id;
  const descriptionRows = Object.entries(descriptions).filter(([, row]) => String(row.MGEId) === mgeId && Number(row.TextID) === Number(passive.MGEDescriptionId));
  assert.equal(descriptionRows.length, 1, id);
  const rawDescription = text(descriptionRows[0][1].MGEDescription);
  const asset = (mges[mgeId].MGEClass as { AssetPathName: string }).AssetPathName.split(".")[0].replace(/^\/Game\//, "") + ".json";
  const defaults = cdo(asset);
  const basis = [`ItemID=${id} → WeaponModItemData.PassiveSkill_ID=${mod.PassiveSkill_ID} → MGEPassive_BD:${passiveKey}.MGE.Id=${mgeId} → ${asset}`, `DT_GPMGESkillDesConfig_BD:${descriptionRows[0][0]}，描述只确认机制与条件；属性值绑定Numerical。`];
  const changed = data.preview_change === "changed";
  if (id === "20703040537") basis.push("SKT_Coldfield@1786 添加 Weapon_20003000017_1。MGE_1003017001_JHBS@507/2013 检查此 Buff，@652/2071 分别应用直击120300176和爆炸120300175。");
  if (id === "20703040551") basis.push("MGE_1312071002_SSLS@1922 调用 MGEActionChargeForSkill，充能参数45。");
  // Placeholder implementations remain editable drafts; they do not enter the
  // frozen catalog, search, weapon links or multiplier index.
  if (!changed && (/临时描述|描述描述|临时文本|占位/.test(rawDescription) || !rawDescription.trim())) {
    data.draft = true;
    data.description = "";
    data.description_override = true;
    registry.exclusions.push({ id: `perk:s4.5-preview:${id}`, label: `${data.title}（草稿）`,
      source: { type: "perk", itemId: id, slot: Number(data.slot) as 1|2|3|4, slug: path.basename(file,".mdx"), overlimitCard: false, season: "s4.5-preview" },
      reasonCode: "unverified-evidence", reason: rawDescription.includes("临时描述")
        ? `${data.title}只有临时机制文案；${asset}未提供对应新效果的完整参数和执行链，保留草稿，不发布文案中的数值。`
        : `${data.title}的描述行${descriptionRows[0][0]}仍为占位文本，不能据名称或相邻插件推定效果，保留草稿。`,
      evidence: { passiveSkillId: String(mod.PassiveSkill_ID), descriptionRowKey: descriptionRows[0][0], basis } });
    review.push({ itemId: id, status: "draft", reason: "名称或临时描述不足以确认完整效果，未发布。", basis });
  } else {
    delete data.draft;
    data.description_override = true;
    const bindings: Record<string, NumModifierValueExpression> = changed ? data.num_modifier_values ?? {} : {};
    let description = changed ? String(data.description) : rawDescription;
    if (!changed) {
      if (id === "20703040592" || id === "20703040593") {
        const bytes = fs.readFileSync(path.join(root, asset), "utf8").replaceAll("\r\n", "\n");
        basis.push(`${asset}；导出 JSON 的 LF 版本 SHA256=${createHash("sha256").update(bytes).digest("hex")}`);
        const mark = String(defaults.MarkBuff);
        const threshold = number(buffs[mark], "StackLimitCount");
        if (id === "20703040592") {
          const duration = number(defaults, "RapidFeverDuration");
          const cooldown = number(defaults, "CustomCD");
          const damageBuff = String(defaults.AddDamageBuff);
          assert.equal(number(buffs[damageBuff], "Duration"), duration);
          conditions["111051072"] = `对锁定目标，持续${duration}秒`;
          description = `对同一目标连续命中${strong(threshold)}次时进入锁定，获得${strong(duration)}秒急速狂热，对该目标的武器伤害增加${strong("{GPModifier:111051072:BaseValue:0:13}")}，冷却时间${strong(cooldown)}秒。急速狂热期间，当前武器射击不消耗弹药，射速大幅提高。`;
          basis.push(`BuffConfigDatatableNew:${mark}.StackLimitCount=${threshold}，${damageBuff}.Duration=${duration}；CDO.RapidFeverDuration=${duration}、CustomCD=${cooldown}。锁定目标的 NumericalEffectAppliedEvent 使用 111051072_1_0。`);
        } else {
          const normal = number(defaults, "AddChargeRatio");
          const fullStack = number(defaults, "AddChargeRatio_FullStack");
          const percent = (value: number) => strong(value.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 2 }));
          description = `取消自然充能，每命中一个目标回复${percent(normal)}武器技能充能。连续命中${strong(threshold)}次后，每命中一个目标回复${percent(fullStack)}武器技能充能。`;
          const switches = ["Modifier_Slot1", "Modifier_Slot2"].map(field => {
            const key = `${number(defaults, field)}_1_0`;
            assert.equal(modifiers[key].GPModifierOp, "O");
            assert.equal(modifiers[key].BaseValue, 0);
            return key;
          });
          basis.push(`BuffConfigDatatableNew:${mark}.StackLimitCount=${threshold}；${switches.join("、")} 将自然充能速率覆写为 0。命中回充由 CDO.AddChargeRatio=${normal}、AddChargeRatio_FullStack=${fullStack} 承载。`);
        }
      } else {
        const snapshot = execution(id === "20703040780" || id === "20703040781" ? weaponSnapshot : genericSnapshot, asset);
        basis.push(`${snapshot.path}；SHA256=${snapshot.sha256}`);
        if (id === "20703040582") {
          const statements = snapshot.objects.find(row => row.Name === `ExecuteUbergraph_MGE_${mgeId}`)?.ScriptBytecode ?? [];
          assert.ok(JSON.stringify(statements.find(row => row.StatementIndex === 371)).includes("AddDuration"));
          description = description.replace("100%", `${number(defaults,"AddDuration") * 100}%`);
          basis.push("ExecuteUbergraph_MGE_1316223001@371: AddDuration+1，传入裂空印记生命周期倍率；CDO.AddDuration=0.2，采用延长20%，拒绝描述100%。");
        }
      }
      if (id === "20703040579") description = `武器命中裂空印记时，从备弹回复${strong(number(defaults,"AddBulletNum_Hit"))}发至弹匣，冷却时间${strong(number(defaults,"CustomCD_Hit"))}秒。连续命中印记${strong(number(defaults,"TriggerNum_JiQv"))}次进入汲取状态，期间每${strong(number(buffs[String(defaults.Buff_HitCombo)],"StackLimitCount"))}次命中印记额外返还${strong(number(defaults,"AddBulletNum_HitByJiQv"))}发。状态持续${strong(number(buffs[String(defaults.Buff_JiQv)],"Duration"))}秒，冷却时间${strong(number(defaults,"CustomCD_AddBuff"))}秒。`;
      if (id === "20703040585") description = description.replace("武器伤害", "武器射击伤害");
      if (id === "20703040780") {
        description = description.replace("330%", "{{num:lightning-max|percent}}");
        bindings["lightning-max"] = { row: "lc:120100495_1_0", field: "coefficient", scale: number(defaults,"最高伤害提升") };
        basis.push("ExecuteUbergraph_MGE_1312081001_SWSNEW@238限制动态系数≤3，@284传给120100495；CoefValue=1.1，因此上限330%，不是直接将CDO的3当作300%。");
      }
      if (id === "20703040781") {
        data.skill_variants = [{ weapon_slug: "四维势", base_skill: "active-1", variant: "s4.5-preview:5004900:1312081002", operation: "modify" }];
        const strikeAsset = "Abilities/WeaponSkill/Gold/SWSNEWActiveSkill/BP_SWSNEWActiveSkill_Strengthening.json";
        const strike = cdo(strikeAsset);
        const aoe = rows("DataTables/NZAOEGlobalConfigTable.json")[number(strike, "AOEId_MGE1312081002")];
        const radius = number(aoe, "AOERadius") / 100;
        assert.equal(radius, 7, "Recheck the selected AOE action on a radius change");
        description = description.replace(/半径\d+米/, `半径${radius}米`);
        // Negative speed deltas retain their sign; avoid 'reduce -40%'.
        description = description.replace("并降低", "，移动速度变化").replace("(塔防模式降低", "（塔防模式变化").replace(")移动速度", "）");
        data.independent_damage_sources = [
          { weapon_slug: "四维势", damage_source_id: "light-dark-strike", trigger: "强化期间命中触发雷击，对主目标结算", interval: "累计13次命中；光能强化期间降至7次" },
          { weapon_slug: "四维势", damage_source_id: "light-dark-splash", trigger: `雷击对主目标周围${radius}米内其他目标结算`, interval: "与主目标雷击同时触发" },
        ];
        basis.push("预载 BP_SWSNEWActiveSkill_Strengthening@1120 调用 DoNZAOEAction_HandleVer，AOEId_MGE1312081002 → NZAOEGlobalConfigTable:1001049002.AOERadius=700cm。独立伤害取四维势 V2 的 120199495、120199496。");
      }
      description = description.replace(/\{GPModifier:(\d+):(BaseValue|CoefValue):(\d+):\d+(?::(\d+))?\}/g,
        (_, modifierId: string, field: string, index: string, level = "1") => {
          const key = `${modifierId}_${level}_${index}`;
          assert.ok(modifiers[key], key);
          const alias = `modifier-${modifierId}-${index}-${field === "BaseValue" ? "base" : "coefficient"}`;
          bindings[alias] = { row: `lc:${key}`, field: field === "BaseValue" ? "base" : "coefficient" };
          return `{{num:${alias}|percent}}`;
        });
      description = description.replace(/<(?:qiangdiao|T002|span typeface="Bold")>/g, "<strong>").replaceAll("</>", "</strong>").replaceAll("</qiangdiao>", "</strong>").replaceAll(/[\u200B\uFEFF]/g, "");
      description = description.replace(/，冷却(?!时间)/g, "，冷却时间");
      if (!/[。！]$/.test(description)) description += "。";
    }
    data.description = description;
    data.num_modifier_values = bindings;
    for (const binding of Object.values(bindings)) {
      const key = binding.row.slice(3);
      selected[key] = modifiers[key];
      // Multi-row modifiers can affect hit and explosion independently.
      for (const [otherKey,row] of Object.entries(modifiers).filter(([, row]) => row.ID === modifiers[key].ID && row.Level === modifiers[key].Level)) selected[otherKey] = row;
    }
    const resolver = createNumModifierResolver({ ...NUM_MODIFIER_LOCK, rows: { lc: Object.fromEntries(Object.entries(selected).map(([key,raw]) => [key,{ row_name: key, raw }])) } }, NUM_MODIFIER_SEMANTICS);
    if (!changed) {
      const grouped = new Map<string, { stages: { condition: string; value: { ref: string; format: string } }[] }>();
      for (const [alias, expression] of Object.entries(bindings)) {
        const effect = resolver.resolveEffect(expression);
        if (effect.facets.length !== 1 || effect.facets[0].consumer === "index") continue;
        const modifierId = String(modifiers[expression.row.slice(3)].ID);
        const key = effect.facets[0].id;
        const group = grouped.get(key) ?? { stages: [] };
        group.stages.push({ condition: alias === "lightning-max" ? "连续雷击的伤害提升上限" : conditions[modifierId] ?? "见插件说明", value: { ref: alias, format: "signed-percent" } });
        grouped.set(key, group);
      }
      const effects = [...grouped.values()];
      if (effects.length) data.effect_values = effects;
      else delete data.effect_values;
    }
    const identity = { id: `perk:s4.5-preview:${id}`, label: `${data.title}（S4.5前瞻）`, source: { type: "perk" as const, itemId: id, slot: Number(data.slot) as 1|2|3|4, slug: path.basename(file,".mdx"), overlimitCard: false, season: "s4.5-preview" } };
    const applications: NonNullable<ModifierProviderRegistry["providers"][number]["applications"]> = [];
    for (const [key,row] of Object.entries(selected)) {
      if (!Object.values(bindings).some(binding => modifiers[binding.row.slice(3)].ID === row.ID)) continue;
      const expression: NumModifierValueExpression = { row: `lc:${key}`, field: Number(row.BaseValue) !== 0 ? "base" : "coefficient" };
      if (!resolver.resolveEffect(expression).facets.some(facet => facet.consumer === "damage")) continue;
      applications.push({ expression, context: { recipient: ["20703040589", "20703040592", "20703040780"].includes(id) ? "damage-event" : "self" } });
    }
    if (applications.length) registry.providers.push({ ...identity, applications, evidence: { kind: "reviewed-chain", passiveSkillId: String(mod.PassiveSkill_ID), descriptionRowKey: descriptionRows[0][0], basis } });
    else {
      assert.ok(noDamage[id], `Review missing for ${id}`);
      registry.exclusions.push({ ...identity, reasonCode: "not-damage-multiplier", reason: noDamage[id], evidence: { passiveSkillId: String(mod.PassiveSkill_ID), basis } });
    }
    review.push({ itemId: id, status: "published", basis });
  }
  planned.set(file, `---\n${YAML.stringify(data,{lineWidth:0})}---\n${parsed.content}`);
}
// The talent tree also resolves its own preview season explicitly; keep its
// selected rows beside the existing preview evidence rather than today's lock.
for (const [key,row] of Object.entries(modifiers).filter(([,row]) => [120100490,120100491,120100492,111031069,111031070,111031071,111031085,111053004,111053005,111053009,111053010,111053011,111053012,111053013].includes(Number(row.ID)))) selected[key] = row;
const evidence = JSON.parse(fs.readFileSync("data/perk-preview-modifiers.json","utf8"));
evidence.rows = selected;
evidence.source.sha256 = createHash("sha256").update(fs.readFileSync(path.join(root, modFile))).digest("hex");
planned.set("data/perk-preview-modifiers.json",JSON.stringify(evidence,null,2)+"\n");
function retainRegistryOrder<T extends { id: string }>(previous: T[], reviewed: T[]): T[] {
  const remaining = new Map(reviewed.map(row => [row.id, row]));
  const ordered = previous.flatMap(({ id }) => {
    const row = remaining.get(id);
    if (!row) return [];
    remaining.delete(id);
    return [row];
  });
  return [...ordered, ...remaining.values()];
}
registry.providers = retainRegistryOrder(oldRegistry.providers, registry.providers);
registry.exclusions = retainRegistryOrder(oldRegistry.exclusions, registry.exclusions);
parseModifierProviderRegistry(registry);
// Existing current providers remain byte-for-byte in semantic content.
assert.deepEqual(registry.providers.filter(row => !row.id.startsWith("perk:s4.5-preview:")), oldRegistry.providers.filter(row => !row.id.startsWith("perk:s4.5-preview:")));
planned.set("data/modifier-providers.json",JSON.stringify(registry,null,2)+"\n");
planned.set("scripts/perks/s45-review.json",JSON.stringify({ version: "s4.5-preview", entries: review },null,2)+"\n");
for (const [file,content] of planned) fs.writeFileSync(file,content);
console.log(`Reviewed ${review.filter(row=>row.status==="published").length} published perks; ${review.filter(row=>row.status==="draft").length} drafts withheld.`);
