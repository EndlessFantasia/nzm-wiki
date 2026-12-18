import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { isDeepStrictEqual, parseArgs } from "node:util";
import sharp from "sharp";
import { createNumModifierResolver } from "../../lib/num-modifier";
import { NUM_MODIFIER_LOCK } from "../../lib/num-modifier-data";
import { parseOverlimitCatalog } from "../../lib/overlimit-catalog";
import { reviewLighthouse } from "./review";
import { OVERLIMIT_BOND_ICON_PATHS } from "../../constants/overlimit-bond-icons";

type Row = Record<string, unknown>;
const object = (value: unknown) => value as Row;
const json = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const sha = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const encode = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const localized = (value: unknown) => String(object(value).LocalizedString);
const table = "DataTables/HuntingGroundRoguelike/LightTowerRoguelikeWeaponModTable.json";

async function main() {
  const { values } = parseArgs({ options: { "content-root": { type: "string" }, against: { type: "string" },
    bytecode: { type: "string" }, supplement: { type: "string", multiple: true }, write: { type: "boolean" }, "updated-at": { type: "string" } } });
  if (!values["content-root"] || !values.against || !values.bytecode || !values["updated-at"]) {
    throw new Error("Usage: tsx scripts/lighthouse/project.ts --content-root PATH --against PATH --bytecode SNAPSHOT --updated-at YYYY-MM-DD [--write]");
  }
  const root = path.resolve(values["content-root"]), against = path.resolve(values.against);
  const files = new Map<string, string>();
  files.set("scripts/lighthouse/review.ts", sha(path.resolve("scripts/lighthouse/review.ts")));
  const pin = (file: string) => { files.set(path.relative(process.cwd(), file).replaceAll("\\", "/"), sha(file)); return json(file); };
  const read = (relative: string) => pin(path.join(root, relative));
  const rows = (relative: string, base = root): Record<string, Row> => {
    const data: Row[] = base === root ? read(relative) : json(path.join(base, relative));
    return object(data.find(item => item.Rows)?.Rows) as Record<string, Row>;
  };
  const source = rows(table), sets = rows("DataTables/LuaDataTable/WeaponModSetTable.json");
  const numerical = rows("Attributes/AutoGenerate/numerical_modifier_config.json");
  const buffs = rows("DataTables/Buff/BuffConfigDatatableNew.json");
  const damageRows: Record<string, Row> = {};
  const facts: Record<string, unknown[]> = {};
  const baseline = parseOverlimitCatalog(pin(path.resolve("data/overlimit/current.json")));
  const evidence = pin(path.resolve("data/overlimit/current-evidence.json"));
  const selected: Record<string, Row> = {};
  const selections: Record<string, { row: string; field: string }[]> = {};
  let owner = "review";
  function select(row: string, field = "base") {
    if (!numerical[row]) throw new Error(`Missing Lighthouse Numerical: ${row}`);
    selected[row] = numerical[row];
    (selections[owner] ??= []).push({ row: `lc:${row}`, field });
  }
  // The same audited effects may be reused only after comparing their consumed facts.
  for (const card of evidence.cards) {
    owner = card.id;
    for (const fact of card.selected) {
      const row = fact.expression.row.slice(3);
      if (!isDeepStrictEqual(fact.raw, numerical[row])) throw new Error(`Re-review changed card Numerical: ${card.id}/${row}`);
      select(row, fact.expression.field);
    }
  }
  for (const [key, stage] of Object.entries(evidence.rules.bondStages as Record<string, { applications?: { expression: { row: string; field: string } }[] }>)) {
    owner = key;
    for (const application of stage.applications ?? []) {
      const row = application.expression.row.slice(3);
      if (!isDeepStrictEqual(NUM_MODIFIER_LOCK.rows.lc[row]?.raw, numerical[row])) throw new Error(`Re-review changed bond Numerical: ${key}/${row}`);
      select(row, application.expression.field);
    }
  }
  const sourceLock = pin(path.resolve("scripts/overlimit/current-card-source-lock.json"));
  for (const [id, dependencies] of Object.entries(sourceLock.cards as Record<string, { path: string }[]>)) {
    for (const dependency of dependencies.filter(file => file.path.endsWith(".json") && !file.path.startsWith("DataTables/"))) {
      const defaults = (exports: Row[]) => exports.filter(item => String(item.Name).startsWith("Default__")).map(item => {
        const properties = { ...object(item.Properties) };
        // A newly serialized empty runtime handle has no configured gameplay value.
        if (isDeepStrictEqual(properties.ModifierHandle, {})) delete properties.ModifierHandle;
        return properties;
      });
      if (!isDeepStrictEqual(defaults(read(dependency.path)), defaults(json(path.join(against, dependency.path))))) {
        throw new Error(`Re-review changed card defaults: ${id}/${dependency.path}`);
      }
    }
  }
  for (const relative of ["DataTables/MGE/MGEPassive_BD.json", "DataTables/MGE/GPModularGameplayEffectTable.json", "DataTables/MGE/MGEConfig_Season.json", "DataTables/Buff/BuffConfigDatatableNew.json"]) {
    const before = rows(relative, against), after = rows(relative);
    for (const card of evidence.cards) for (const reference of card.chain as string[]) {
      if (!reference.startsWith(relative + "#")) continue;
      const key = reference.split("#")[1];
      const clean = (raw: Row) => {
        const value = { ...raw };
        if (Array.isArray(value.StackMGCIDs) && value.StackMGCIDs.length === 0) delete value.StackMGCIDs;
        delete value.ChineseName; // Debug label, not a consumed effect field.
        return value;
      };
      if (!isDeepStrictEqual(clean(before[key]), clean(after[key]))) throw new Error(`Re-review changed consumed fact: ${card.id}/${reference}`);
    }
  }
  const allRows = Object.fromEntries(Object.entries(numerical).map(([key, raw]) => [key, { row_name: key, raw }]));
  const resolver = createNumModifierResolver({ ...NUM_MODIFIER_LOCK, rows: { lc: allRows } });
  const bytecode = new Map<string, Row[]>();
  const snapshots = [values.bytecode, ...(values.supplement ?? [])].map(value => {
    const snapshot = path.resolve(value), manifest = pin(path.join(snapshot, "manifest.json"));
    if (manifest.dataset !== "live" || manifest.status !== "exported") throw new Error("A completed live Kismet snapshot is required");
    return { snapshot, manifest };
  });
  function script(id: string): Row[] {
    if (!bytecode.has(id)) {
      const relative = `json/NZM/Content/Abilities/Build/${id.startsWith("1378") ? "RoguePerk/S4" : "CBT3/Perk04"}/MGE_${id}.uasset.json`;
      const matches = snapshots.flatMap(({ snapshot, manifest }) => {
        const file = path.join(snapshot, relative);
        const recorded = manifest.files.find((entry: { path: string }) => path.resolve(snapshot, entry.path) === file);
        return recorded ? [{ file, recorded }] : [];
      });
      if (matches.length !== 1) throw new Error(`Missing or ambiguous Kismet evidence: ${id}`);
      const { file, recorded } = matches[0];
      if (recorded.sha256.toLowerCase() !== sha(file)) throw new Error(`Kismet evidence hash mismatch: ${id}`);
      bytecode.set(id, pin(file));
    }
    return bytecode.get(id)!;
  }
  const constants: Record<string, unknown[]> = {};
  function constant(id: string, call: string, expected: number) {
    let found = false;
    function visit(value: unknown) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") {
        const node = object(value);
        if (JSON.stringify(node.Function ?? "").includes(`:${call}'`) && Array.isArray(node.Parameters) &&
          node.Parameters.some(parameter => object(parameter).Value === expected)) found = true;
        Object.values(node).forEach(visit);
      }
    }
    for (const item of script(id)) visit(item.ScriptBytecode);
    if (!found) throw new Error(`Reviewed constant drift: ${id}/${call}/${expected}`);
    (constants[id] ??= []).push({ call, value: expected });
    return expected;
  }
  const defaults = new Map<string, Row>();
  function cdo(id: string, field: string) {
    if (!defaults.has(id)) {
      const relative = `Abilities/Build/${id.startsWith("1378") ? "RoguePerk/S4" : "CBT3/Perk04"}/MGE_${id}.json`;
      const exports: Row[] = read(relative);
      defaults.set(id, object(exports.find(item => String(item.Name).startsWith("Default__"))?.Properties));
    }
    const value = defaults.get(id)![field];
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Missing CDO number: ${id}/${field}`);
    return value;
  }
  // Each review is evaluated separately so every reference retains its actual owning identity.
  const descriptions: Record<string, string> = {}, bondDescriptions: Record<string, string> = {};
  function record(fact: unknown) { (facts[owner] ??= []).push(fact); }
  function call(id: string, offset: number, name: string, parameter: number, expected: number) {
    const item = script(id).find(item => item.Name === `ExecuteUbergraph_MGE_${id}`);
    const statement = (item?.ScriptBytecode as Row[] | undefined)?.find(node => node.StatementIndex === offset);
    const matches: Row[] = [];
    function visit(value: unknown) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") {
        const node = object(value);
        if (object(node.Function ?? {}).ObjectName === `Function'${name.includes(":") ? name : ""}'` ||
          String(object(node.Function ?? {}).ObjectName ?? "").endsWith(`:${name}'`)) matches.push(node);
        Object.values(node).forEach(visit);
      }
    }
    visit(statement);
    if (matches.length !== 1 || object((matches[0].Parameters as unknown[])[parameter]).Value !== expected) {
      throw new Error(`Reviewed call drift: ${id}@${offset}/${name}[${parameter}]=${expected}`);
    }
    record({ asset: `MGE_${id}`, function: item!.Name, offset, call: name, parameter, value: expected });
    return expected;
  }
  function value(table: string, row: string, field: string) {
    const raw = rows(table)[row], result = raw?.[field];
    if (typeof result !== "number" || !Number.isFinite(result)) throw new Error(`Missing reviewed value: ${table}#${row}.${field}`);
    record({ table, row, field, value: result });
    return result;
  }
  function property(asset: string, name: string, field: string): unknown {
    const exports: Row[] = read(asset);
    let result: unknown = exports.find(item => item.Name === name)?.Properties;
    for (const segment of field.split(".")) result = object(result ?? {})[segment];
    if (result === undefined) throw new Error(`Missing reviewed property: ${asset}#${name}.${field}`);
    record({ asset, name, field, value: result });
    return result;
  }
  const reader = {
    percent: (row: string, field: "base" | "coefficient" = "base") => {
      select(row, field);
      if (numerical[row].GPModifierOp !== "B1") throw new Error(`Unreviewed operation: ${row}`);
      return resolver.resolveValue({ row: `lc:${row}`, field }, "percent").text;
    }, cdo, constant, call, value, property,
    damage: (row: string) => {
      const result = value("DataTables/numerical_config_composite.json", row, "HpCalScale");
      damageRows[row] = rows("DataTables/numerical_config_composite.json")[row];
      return String(Math.round(result * 100 * 10000) / 10000);
    },
    buff: (name: string, field: string) => {
      const value = buffs[name]?.[field];
      if (typeof value !== "number") throw new Error(`Missing Buff number: ${name}/${field}`);
      return value;
    },
  };
  const reviewed = reviewLighthouse(reader);
  // Direct execution and inheritance facts needed by the reviewed summaries.
  owner = "1317136001";
  call("1317136002", 1750, "SimulatedShoot", 1, 0);
  call("1317136002", 2036, "SimulatedShoot", 1, 0);
  owner = "1317137001";
  const bladeParent = "Weapon/Data/Hidden/Hidden_20019000001_null_KUWU/BP_KUWU_Projectile.json";
  const bladeChild: Row[] = read("Abilities/Build/RoguePerk/S4/MGE_Projectile_1317137001.json");
  if (!String(object(bladeChild.find(item => item.Type === "BlueprintGeneratedClass")?.Super).ObjectPath).startsWith("NZM/Content/" + bladeParent.slice(0, -5) + ".") ||
    bladeChild.some(item => item.Type === "InheritableComponentHandler" && item.Properties)) throw new Error("Re-review blade inheritance overrides");
  const bladeDamage = property(bladeParent, "Default__BP_KUWU_Projectile_C", "NamedThrowableSettlementConfig");
  if (!Array.isArray(bladeDamage) || object(object(bladeDamage[0]).Value).NumericalID !== 121900101) throw new Error("Re-review inherited blade damage");
  owner = "1317138001"; call("1317138001", 1180, "DoNZAOEAction", 4, 112044002);
  owner = "1317145001"; call("1317145001", 195, "DoNZAOEAction", 4, 112044003);
  owner = "1317146001";
  const missileDamage = property("Abilities/Build/CBT3/Perk04/MGE_1317146001.json", "Default__MGE_1317146001_C", "NumericalID");
  const missileCode = script(owner).find(item => item.Name === "ExecuteUbergraph_MGE_1317146001")?.ScriptBytecode as Row[];
  if (missileDamage !== 112044004 || ![15, 41].every(offset => missileCode.some(node =>
    node.StatementIndex === offset && node.Function === "LaunchProjectile_ISM"))) throw new Error("Re-review missile damage");
  record({ function: "ExecuteUbergraph_MGE_1317146001", basis: "GetStackCount@218, LessEqual_IntInt@246 and jump@294 to the two LaunchProjectile_ISM calls at 41 and 15. The MGE default supplies NumericalID 112044004." });
  owner = "1378030520_1"; call("1378030520", 540, "DoNZAOEAction", 4, 112044101);
  for (const [id, describe] of Object.entries(reviewed.cards)) {
    owner = id;
    script(id); // Pin the reviewed execution snapshot even for qualitative-only entries.
    descriptions[id] = describe();
  }
  owner = "1317147001";
  for (const row of ["130047002_1_0", "130047003_1_0", "130047004_1_0"]) {
    if (reader.percent(row) !== reader.percent("130047001_1_0")) throw new Error("Re-review elemental stack values");
  }
  for (const [id, describe] of Object.entries(reviewed.bonds)) {
    owner = id;
    if (!evidence.rules.bondStages[id]) script(id.split("_")[0]);
    bondDescriptions[id] = describe();
  }
  owner = "1317148001";
  if (reader.percent("130048001_1_0") !== reader.percent("130048001_1_1")) throw new Error("Re-review shooting/explosion pair: 1317148001");
  owner = "1378030570_1";
  const comboBuff = property("Abilities/Build/RoguePerk/S4/MGE_1378030570.json", "Default__MGE_1378030570_C", "ComboBuff");
  if (comboBuff !== "Buff_Rogue_1378030551" || buffs[comboBuff]?.CanAddToDead !== true) {
    throw new Error("Re-review 疾风连 ComboBuff and CanAddToDead");
  }
  record({ table: "DataTables/Buff/BuffConfigDatatableNew.json", row: comboBuff, field: "CanAddToDead", value: true });
  if (numerical["112041210_1_0"]?.AttributeName !== "Numerical.ExecutionCtx.HpCalScaleAdd" || numerical["112041210_1_1"]) {
    throw new Error("Re-review combo settlement: 1378030570");
  }
  select("112041210_1_0", "coefficient");
  const cardById = new Map(baseline.cards.map(card => [card.id, card]));
  const baselineSource = rows("DataTables/HuntingGroundRoguelike/HuntingGroundRoguelikeWeaponModTable.json", against);
  // Maintainer-requested display policy for the eight cards and four new bonds.
  // Numerical selections and provider classification remain independent of this prose.
  const gameDescriptionCardIds = new Set(["1317134001", "1317136001", "1317137001", "1317138001", "1317139001", "1317145001", "1317146001", "1317147001"]);
  const gameDescriptionSetIds = new Set(["1013", "1014", "1015", "1016"]);
  const passiveRows = rows("DataTables/MGE/MGEPassive_BD.json");
  const descriptionRows = rows("DataTables/MGE/DT_GPMGESkillDesConfig_BD.json");
  const displayDescriptions: { cards: Record<string, { source: string; text: string }>; bonds: Record<string, { source: string; text: string }> } = { cards: {}, bonds: {} };
  function gameDescription(value: unknown, reference: string) {
    const text = localized(value).trim();
    if (!text || text === "undefined" || /\{(?:GPModifier|GPNumericalID):/.test(text)) throw new Error(`Missing or unresolved game description: ${reference}`);
    return { source: reference, text };
  }
  const activeSets = new Set<string>();
  const newIds: string[] = [];
  const partial: Record<string, string> = {
    "1317134001": "生命上限 B5 的精确倍率尚未确认；扣血条件、周期和数值已核验。",
    "1317139001": "调用最多连接10个目标，专属配置传递75%；Native感染系统是否另行应用配置表4目标限制未展开。",
    "1317147001": "至少两种元素达到上限后，对四种元素调用ModifyBuffStack(type=0,value=150)；Native类型语义与最终上限未确认。",
  };
  const copies = new Map<string, string>();
  const image = (reference: unknown, directory: string) => {
    const asset = String(object(reference).AssetPathName).split(".")[0].replace(/^\/Game\//, "");
    const output = `/icons/lighthouse/${directory}/${path.basename(asset)}.png`;
    const sourceImage = path.join(root, asset + ".png");
    // Reuse the published artwork for the selected icon path. refs may contain older texture exports.
    const published = path.join("public", output);
    const input = fs.existsSync(published) ? published : sourceImage;
    if (!fs.existsSync(input) && directory === "bonds") return "";
    if (!fs.existsSync(input)) throw new Error(`Missing selected Lighthouse image: ${asset}`);
    files.set(path.relative(process.cwd(), input).replaceAll("\\", "/"), sha(input));
    if (input !== published || !fs.existsSync(path.join("public/webp", output.replace(/\.png$/, ".webp")))) copies.set(output, input);
    return output;
  };
  // Nine S4.5 shared cards have mode-specific wording. Pin both texts and still check passive identity.
  const wording = Object.keys(source).filter(id => source[id].IsShow === true && baselineSource[id] &&
    localized(baselineSource[id].OverrideDesc) !== localized(source[id].OverrideDesc)).sort()
    .map(id => [id, localized(baselineSource[id].OverrideDesc), localized(source[id].OverrideDesc)]);
  if (createHash("sha256").update(JSON.stringify(wording)).digest("hex") !== "e60bf9744c96a29f295a25bfd0a04534c035e349ee497ef7466fef46f1afd75f") {
    throw new Error("Re-review shared Lighthouse descriptions");
  }
  const cards = Object.entries(source).filter(([, row]) => row.IsShow === true).map(([id, row]) => {
    const old = cardById.get(id);
    if (old) {
      for (const field of ["Name", "PassiveSkillId", "IconPath", "Quality", "bSlot4", "IsShow"]) {
        const before = baselineSource[id]?.[field], after = row[field];
        const clean = (value: unknown) => value && typeof value === "object" && "LocalizedString" in value ? localized(value) : value;
        if (!isDeepStrictEqual(clean(before), clean(after))) throw new Error(`Re-review changed Lighthouse card: ${id}/${field}`);
      }
    } else if (!descriptions[id]) throw new Error(`Unreviewed Lighthouse card: ${id}`);
    const tags = (object(row.ModSetIdList).Values as number[]).map(setId => {
      const key = String(setId), set = sets[key];
      if (set?.IsShow !== true) throw new Error(`Inactive Lighthouse bond: ${key}`);
      activeSets.add(key);
      const name = localized(set.SetName);
      return { id: key, name, icon: OVERLIMIT_BOND_ICON_PATHS[name] ?? image(set.SetSimpleIcon, "bonds"), tone: String(set.SetColor) };
    });
    if (!old) newIds.push(id);
    const existing = { ...old };
    delete existing.weight;
    if (!old) Object.assign(existing, { weaponType: [], weaponItems: [], weaponNames: [], applicabilityKnown: false });
    if (gameDescriptionCardIds.has(id)) displayDescriptions.cards[id] = gameDescription(row.OverrideDesc, `${table}#${id}.OverrideDesc`);
    return { ...existing, id, name: localized(row.Name), description: displayDescriptions.cards[id]?.text ?? descriptions[id] ?? old!.description,
      ...(partial[id] ? { verification: { status: "partial", note: partial[id] } } : {}),
      icon: image(row.IconPath, "cards"), quality: Number(row.Quality), ...(row.bSlot4 === true ? { slot: 4 } : {}), tags };
  });
  const bonds = [...activeSets].sort().map(id => {
    const set = sets[id], name = localized(set.SetName), old = baseline.bonds?.find(bond => bond.name === name);
    return { name, effects: (set.Effects as Row[]).map(effect => {
      const key = String(object(effect.PassiveSkillRowName).Id);
      const previous = old?.effects.find(stage => stage.count === effect.RequiredCount);
      if (!previous && !bondDescriptions[key]) throw new Error(`Unreviewed Lighthouse bond: ${key}`);
      if (gameDescriptionSetIds.has(id)) {
        const passive = passiveRows[key];
        if (!passive) throw new Error(`Missing Lighthouse passive: ${key}`);
        const matches = Object.entries(descriptionRows).filter(([, row]) => row.MGEId === Number(object(passive.MGE).Id) && row.TextID === passive.MGEDescriptionId);
        if (matches.length !== 1) throw new Error(`Missing or ambiguous Lighthouse description: ${key}`);
        const [descriptionKey, row] = matches[0];
        displayDescriptions.bonds[key] = gameDescription(row.MGEDescription, `DataTables/MGE/DT_GPMGESkillDesConfig_BD.json#${descriptionKey}.MGEDescription`);
      }
      return { count: Number(effect.RequiredCount), description: displayDescriptions.bonds[key]?.text ?? bondDescriptions[key] ?? previous!.description,
        mergeType: String(effect.MergeType), overrides: effect.OverrideEffectLevels };
    }) };
  });
  const catalog = { schemaVersion: 1, mode: "lighthouse", season: { id: "s4.5", label: "S4.5", status: "current", updatedAt: values["updated-at"] }, cards, bonds, newCardIds: newIds };
  const projection = { "data/lighthouse/catalog.json": catalog,
    "data/lighthouse/numerical.json": { schema_version: 1, season: "s4.5", source: { path: `${values["content-root"]}/Attributes/AutoGenerate/numerical_modifier_config.json`, sha256: sha(path.join(root, "Attributes/AutoGenerate/numerical_modifier_config.json")) }, rows: selected },
    "data/lighthouse/evidence.json": { schemaVersion: 1, sourceTable: table, files: [...files].map(([file, sha256]) => ({ path: file, sha256 })), selections, constants, facts, damageRows,
      displayPolicy: "Maintainer explicitly requested original game descriptions for these eight cards and four new bonds, without verification notices. Display prose does not override Numerical selections or provider relationships.",
      displayDescriptions,
      bondStages: [...activeSets].sort().flatMap(id => (sets[id].Effects as Row[]).map(effect => ({ name: localized(sets[id].SetName), count: Number(effect.RequiredCount), passive: String(object(effect.PassiveSkillRowName).Id) }))),
      baseline: "Shared audited card facts and selected Numerical compared against the supplied formal Content; no runtime formal-catalog fallback.",
      limitations: [
        "Only client-visible card/bond identity and reviewed effects are published; server draw weights, upgrade odds and reroll rules are not inferred.",
        "Health B5 formulas, healing-rate/interval execution units, skill-charge units, the infection system's 4-target table cap versus 10-target call, dynamic buff-stack operation and the Alliance Chitose tactical item damage remain unverified.",
        "以伤换伤: description says +50% received damage, Numerical130042001 is DamageBearRatio B1 -0.5; no description value is published.",
        "血怒: impact executes Numerical112044101_1.HpCalScale=0.75, not unused Modifier112041160; damage is selected from the executing Numerical row.",
        "折射跳弹: MGE1317136002 uses one of two mutually exclusive SimulatedShoot calls and explicitly passes the current owning weapon. Parameter1=0 is pinned as a positional argument, not asserted to be a NumericalID without the native signature. No independent Numerical row or final damage ratio is invented.",
        "破绽飞刃: child has no inheritance overrides; parent NamedThrowableSettlementConfig.Damage selects121900101 and NZProjectileBouncingEnemy.BounceNum=3. Native projectile execution is not expanded.",
        "连锁索命: MGE1317139001 loop0..min(length,9) and AddInfectedCharacter(duration12,max10); DT_InfectionConfig.Buff_Rogue_1317139001 has DamageShareRatio0.75 and MaxInfectionTargetNum4. Final effective target cap is not asserted.",
        "元素噬魂: per-element maximum events set flags; at least two flags invoke four ModifyBuffStack(type0,value150) calls. Do not claim a final300/600-layer cap without native operation semantics.",
        "灵能4: UseTime1/2 increment by1 on each corresponding weapon skill start; on successful skill end, once CheckSkillCanCharge passes (or after polling), charge=ChargeEnergy50*count then counter resets. No unconditional refund-on-start or time-based formula is published; max-charge B1 rows add200 raw units per weapon, conversion to extra charges is unverified.",
        "血怒6: 112041183 configures HealingRate B1+5 and HealingRecoveryInterval O0.1; health checks apply/reset it. No per-second healing amount is inferred without the native interval/rate formula.",
        "壁垒 and 叠叠乐 retain previously audited mechanisms; changed shared description alone does not prove changed execution.",
        "壁垒2: omitted the inherited prose MaxHealth+20%; Numerical112031019_1_0 uses B2 without a reviewed formula. Healing+20% binds B1 row112031019_1_1.",
      ] } };
  if (values.write) {
    for (const [file, value] of Object.entries(projection)) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, encode(value)); }
    for (const [destination, input] of copies) {
      const png = path.join("public", destination), webp = path.join("public/webp", destination.replace(/\.png$/, ".webp"));
      for (const file of [png, webp]) fs.mkdirSync(path.dirname(file), { recursive: true });
      const bytes = fs.readFileSync(input);
      if (fs.existsSync(png) && sha(png) !== createHash("sha256").update(bytes).digest("hex")) throw new Error(`Refusing to overwrite changed image: ${png}`);
      if (!fs.existsSync(png)) fs.writeFileSync(png, bytes);
      if (!fs.existsSync(webp)) await sharp(bytes).webp({ quality: 88 }).toFile(webp);
    }
  }
  console.log(`Lighthouse: ${cards.length} cards (${newIds.length} exclusive), ${bonds.length} bonds, ${Object.keys(selected).length} selected Numerical rows; ${values.write ? "written" : "reviewed, no writes"}.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
