import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { SeasonTalentTreeData, SeasonTalentPassiveData } from "../../lib/season-talent-builder";

type Row = Record<string, unknown>;
const snapshot = "kismet/test/20261030T075739Z-79d4d4c394c84428a496d9277f88dce5";

/** Review the selected tree after the shared S4 extractor has joined its identities.
 * Descriptions retain complete game conditions; attribute values come from Numerical.
 * This maintenance-only module never participates in page rendering.
 */
export function reviewRiftFocus(root: string, tree: SeasonTalentTreeData, passives: SeasonTalentPassiveData[]) {
  const provenance = new Map<string, string>();
  const read = <T>(relative: string): T => {
    const bytes = fs.readFileSync(path.join(root, relative));
    provenance.set(relative, createHash("sha256").update(bytes).digest("hex"));
    return JSON.parse(bytes.toString("utf8")) as T;
  };
  const rows = (file: string) => read<{ Rows: Record<string, Row> }[]>(`${file}.json`)[0].Rows;
  const numerical = rows("Attributes/AutoGenerate/numerical_modifier_config");
  const base = rows("DataTables/numerical_config_composite");
  const skills = rows("DataTables/GPActiveSkillDataTable");
  const buffs = rows("DataTables/Buff/BuffConfigDatatableNew");
  const identities = rows("DataTables/MGE/MGEPassive_Season");
  const parameters = rows("DataTables/MGE/DT_MGEParamConfig_Main");
  const basis: Record<string, string[]> = {};
  const highlighted = (value: number, percent = false) => `<qiangdiao>${Number((value * (percent ? 100 : 1)).toFixed(6))}${percent ? "%" : ""}</>`;
  const modifier = (id: number, level: number, field: "BaseValue" | "CoefValue" = "BaseValue") => {
    const key = `${id}_${level}_0`;
    const row = numerical[key];
    assert.ok(row, `Missing selected talent modifier ${key}`);
    assert.equal(row.GPModifierOp, "B1", key);
    return highlighted(Number(row[field]), true);
  };
  const cdo = (file: string) => read<{ Name: string; Properties?: Row }[]>(`${file}.json`).find(row => row.Name.startsWith("Default__"))?.Properties ?? {};
  const normalRoot = "Abilities/Skills/Season/S5/Normal/MGE/";
  const jjztRoot = "Abilities/Skills/Season/S5/JJZT/";
  const parameter = (id: number, level: number, name: string) => {
    const identity = identities[`${id}_${level}`];
    assert.ok(identity, `${id}/${level}`);
    const configId = (identity.MGEConfig as { Id: string }).Id;
    const config = parameters[configId];
    const override = (config?.Parameters as { Name: string; Value: string }[] | undefined)?.find(row => row.Name === name);
    const value = override ? Number(override.Value) : Number(cdo(`${normalRoot}MGE_${id}`)[name]);
    assert.ok(Number.isFinite(value), `Missing ${id}/${level}/${name}`);
    return value;
  };
  const proof = (file: string, functionName: string, offset: number, tokens: string[]) => {
    const relative = `json/NZM/Content/Abilities/Skills/Season/S5/${file}.uasset.json`;
    const bytes = fs.readFileSync(`${snapshot}/${relative}`);
    const manifest = JSON.parse(fs.readFileSync(`${snapshot}/manifest.json`, "utf8")) as { dataset: string; status: string; files: { path: string; sha256: string }[] };
    assert.equal(manifest.dataset, "test");
    assert.equal(manifest.status, "exported");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.files.find(row => row.path === relative)?.sha256.toLowerCase());
    const objects = JSON.parse(bytes.toString("utf8")) as { Name: string; ScriptBytecode?: { StatementIndex: number }[] }[];
    const statement = objects.find(row => row.Name === functionName)?.ScriptBytecode?.find(row => row.StatementIndex === offset);
    assert.ok(statement, `${file}:${functionName}@${offset}`);
    for (const token of tokens) assert.ok(JSON.stringify(statement).includes(token), `${file}@${offset}/${token}`);
    return `${snapshot}/${relative}:${functionName}@${offset}`;
  };

  assert.equal(cdo(`${jjztRoot}BP_TabooEyes_S5`).NumericalID, 160406001);
  const rootNode = tree.nodes.find(node => node.isRoot)!;
  rootNode.descriptions = [`召唤装置，根据准星方向发射高能射线，对命中的敌人造成基于玩家攻击力${highlighted(Number(base["160406001_1"].HpCalScale), true)}的伤害，冷却时间${highlighted(Number(skills["6005501"].CooldownDuration))}秒。`];
  basis[rootNode.id] = [`GPActiveSkillDataTable:6005501 → DA_S5_TabooEyes → SKT_S5_TabooEyes → BP_TabooEyes_S5.NumericalID=160406001 → numerical_config_composite:160406001_1.HpCalScale`];
  for (const node of tree.nodes.filter(node => !node.isRoot)) {
    assert.equal(node.descriptions.length, node.maxLevel, node.id);
    const id = Number(node.id);
    if (id === 4040202) {
      // The visible export does not yet expose the inherited mark lifetime.
      node.descriptions = ["高能射线给目标挂载裂空印记，攻击印记可造成弱点伤害。"];
    } else if (id === 4040301 || id === 4040501 || id === 4040503) {
      const mge = id === 4040301 ? 1319055004 : id === 4040501 ? 1319055006 : 1319055007;
      const modifierId = Number(cdo(`${jjztRoot}MGE/MGE_${mge}`).ModifierID);
      const prefix = id === 4040301 ? "武器弱点伤害倍率提高" : id === 4040501 ? "过载状态下武器伤害增加" : "赛季技能充能速度提高";
      const operation = numerical[`${modifierId}_1_0`].GPModifierOp;
      node.descriptions = node.descriptions.map((_, index) => {
        const row = numerical[`${modifierId}_${index + 1}_0`];
        assert.equal(row.GPModifierOp, operation);
        if (modifierId === 111031071 && operation === "B2") {
          return `提高赛季技能充能速度，配置参数为${highlighted(Number(row.BaseValue))}，实际增幅待确认。`;
        }
        return `${prefix}${modifier(modifierId, index + 1)}。`;
      });
      basis[node.id] = [`MGEPassive_Season:${mge}_等级 → MGE_${mge}.ModifierID=${modifierId} → numerical_modifier_config:${modifierId}_等级_0.BaseValue/${operation}`];
    } else if (id === 4040303) {
      basis[node.id] = [proof("JJZT/MGE/MGE_1319055005", "ExecuteUbergraph_MGE_1319055005", 646, ["SelectFloat", "0.2", "0.4"]), proof("JJZT/MGE/MGE_1319055005", "ExecuteUbergraph_MGE_1319055005", 693, ["SelectFloat", "0.6"]), proof("JJZT/MGE/MGE_1319055005", "ExecuteUbergraph_MGE_1319055005", 906, ["MGEAddWeaponAmmo", "EX_True"])];
    } else if (id === 4040402) {
      const defaults = cdo(`${jjztRoot}MGE/MGE_1319055002`);
      const buff = buffs[String(defaults.BuffName)];
      assert.deepEqual(buff.GPModifyIDs, [111031085]);
      node.descriptions = [`累计命中裂空印记${highlighted(Number(defaults.HitThreshold))}次，获得一层过载，最多${highlighted(Number(buff.StackLimitCount))}层。每层提供${modifier(111031085, 1)}弱点伤害倍率加成，持续${highlighted(Number(buff.Duration))}秒。`];
      basis[node.id] = ["MGE_1319055002.HitThreshold / BuffName → BuffConfigDatatableNew:SeasonTalent_S5_JJZT001.StackLimitCount / Duration / GPModifyIDs → 111031085_1_0.BaseValue/B1"];
    } else if (id === 4040602) {
      const seconds = Number(cdo(`${jjztRoot}BP_TabooEyes_WoundActor_S5`).AddTimePerBuffStack);
      node.descriptions = [`每获得一层过载，裂空印记存在时间延长${highlighted(seconds)}秒。`];
      basis[node.id] = [proof("JJZT/BP_TabooEyes_WoundActor_S5", "ExecuteUbergraph_BP_TabooEyes_WoundActor_S5", 580, ["Multiply_IntFloat", "AddTimePerBuffStack"])];
    }
  }
  // Level overrides take precedence over CDO defaults. Retain the complete MGE
  // conditions while asserting each level against its actual config identity.
  const levelFields: [number, number, string, number, string][] = [
    [4040205,1379040050,"CooldownDuration",1,"秒"], [4040206,1379040060,"CooldownDuration",1,"秒"],
    [4040207,1379040070,"CooldownDuration",1,"秒"], [4040208,1379040080,"CooldownDuration",1,"秒"],
    [4040305,1379040090,"PickRange",0.01,"米"], [4040306,1379040100,"Probability",100,"%"],
    [4040307,1379040110,"Probability",100,"%"], [4040308,1379040250,"Probability",100,"%"],
    [4040405,1379040260,"GetLightBuffInterval",1,"秒"], [4040406,1379040270,"GetLightBuffInterval",1,"秒"],
    [4040407,1379040280,"Probability",100,"%"], [4040408,1379040290,"Probability",100,"%"],
    [4040505,1379040160,"CooldownDuration",1,"秒"], [4040506,1379040170,"CooldownDuration",1,"秒"],
    [4040605,1379040200,"AddSkillEnergyRatio",100,"%"], [4040606,1379040210,"AddDurationRatio",100,"%"],
    [4040607,1379040220,"ChargeSpeedRatio",100,"%"], [4040608,1379040320,"CustomCD",1,"秒"],
  ];
  for (const [nodeId, mge, field, scale, unit] of levelFields) {
    const node = tree.nodes.find(node => node.id === String(nodeId))!;
    node.descriptions.forEach((description, index) => {
      const value = Number((parameter(mge, index + 1, field) * scale).toFixed(6));
      assert.ok(description.replaceAll(/<[^>]*>/g, "").includes(`${value}${unit}`), `${nodeId}/${index + 1}/${field} conflicts with structured config`);
    });
    basis[node.id] = [`MGEPassive_Season:${mge}_等级.MGEConfig.Id → DT_MGEParamConfig_Main.Parameters.${field}（各等级显式覆盖优先于 CDO）`];
  }
  for (const [nodeId, modifierId] of [[4040507,111053009],[4040508,111053012]]) {
    const node = tree.nodes.find(node => node.id === String(nodeId))!;
    const label = nodeId === 4040507 ? "武器技能伤害" : "武器技能充能速度";
    node.descriptions = node.descriptions.map((_, index) => `暗能爆发期间，${label}增加${modifier(modifierId, index + 1)}。`);
    basis[node.id] = [`MGE_1379040${nodeId === 4040507 ? "180" : "190"} → ${modifierId}_等级_0.BaseValue/B1`];
  }
  basis["4040508"].push(proof("Normal/MGE/MGE_1379040190", "ExecuteUbergraph_MGE_1379040190", 126, ["ApplyModifiers", "111053012"]));
  // Complete passive descriptions are shared by MGE identity, not by name or
  // adjacent TalentID. Check overrides that differ from blueprint defaults.
  for (const [mge, field, expected] of [[1379040010,"Probability",1],[1379040120,"CustomCD",1],[1379040230,"AddGold_Pick",30],[1379040230,"AddGold_TriggerLightSkill",80],[1379040240,"GetSpecialAmmoRatio",0.4],[1379040310,"Probability",0.3]] as const) {
    assert.equal(parameter(mge, 1, field), expected, `${mge}/${field}`);
  }
  assert.equal(passives.length, 12);
  fs.writeFileSync("data/season-talents/s4/rift-focus-evidence.json", JSON.stringify({
    version: "s4.5-preview", source: "S4.5，来源见各文件 SHA-256", basis,
    conflicts: numerical["111031069_1_0"].BaseValue === 0.03
      ? ["破隙增幅描述1.5/2/2.5%，Numerical为3/4/5%，采用Numerical。", "裂解过载描述每层7%，Numerical为10%，采用Numerical。"] : [],
    limitations: ["炽痕烙印的基础时间仅有描述更新，不发布未核实的时长。", "Phase7不在SeasonTalentStructure4Table的现有可加点布局中，未接入。", "40点沿用S4模拟器预算。"],
    provenance: [...provenance].map(([path, sha256]) => ({ path, sha256 })),
  }, null, 2) + "\n");
}
