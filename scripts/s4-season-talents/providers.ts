import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import tree from "../../data/season-talents/s4/rift-focus.json";
import passiveData from "../../data/season-talents/s4/passives.json";
import { getPerkModifierResolver } from "../../lib/num-modifier-data";
import { parseModifierProviderRegistry } from "../../lib/modifier-provider-registry";
import type { ModifierRecipient } from "../../lib/num-modifier-semantics";

const arg = process.argv.indexOf("--content-root");
assert.ok(arg >= 0 && process.argv[arg + 1], "Explicit --content-root required");
const root = path.resolve(process.argv[arg + 1]);
const table = (file: string): Record<string, Record<string, unknown>> => JSON.parse(fs.readFileSync(path.join(root,`${file}.json`),"utf8"))[0].Rows;
const basics = table("DataTables/SeasonTalent/SeasonTalentBasicTable");
const passives = table("DataTables/SeasonTalent/SeasonTalentPassiveConfigTable");
const buffs = table("DataTables/Buff/BuffConfigDatatableNew");
const registry = parseModifierProviderRegistry(JSON.parse(fs.readFileSync("data/modifier-providers.json","utf8")));
const season = "s4.5";
const belongs = (entry: { source: { type: string; season?: string } }) => entry.source.type === "season-talent" && entry.source.season === season;
registry.providers = registry.providers.filter(row => !belongs(row));
registry.exclusions = registry.exclusions.filter(row => !belongs(row));
const resolver = getPerkModifierResolver(season);
const snapshotArg = process.argv.indexOf("--bytecode");
assert.ok(snapshotArg >= 0 && process.argv[snapshotArg + 1], "Explicit live --bytecode snapshot required");
const snapshots = [process.argv[snapshotArg + 1]];
const proof = (relative: string, token: string) => {
  for (const snapshot of snapshots) {
    const file = `json/NZM/Content/Abilities/Skills/Season/S5/${relative}.uasset.json`;
    const source = `${snapshot}/${file}`;
    if (!fs.existsSync(source)) continue;
    const bytes = fs.readFileSync(source);
    const manifest = JSON.parse(fs.readFileSync(`${snapshot}/manifest.json`,"utf8"));
    assert.equal(manifest.dataset,"live");
    assert.equal(manifest.status,"exported");
    assert.equal(createHash("sha256").update(bytes).digest("hex"),manifest.files.find((row: { path: string })=>row.path===file)?.sha256.toLowerCase());
    const objects = JSON.parse(bytes.toString("utf8")) as { Name: string; ScriptBytecode?: { StatementIndex: number }[] }[];
    for (const object of objects) {
      const statement = object.ScriptBytecode?.find(row=>JSON.stringify(row).includes(token));
      if (statement) return `${source}:${object.Name}@${statement.StatementIndex}；${token}`;
    }
  }
  throw new Error(`Missing selected execution evidence: ${relative}/${token}`);
};
const effects: Record<number, { modifiers: number[]; recipient: ModifierRecipient; basis: string[] }> = {
  1319055004: { modifiers: [111031069], recipient: "damage-event", basis: [proof("JJZT/MGE/MGE_1319055004","CreateAsyncAddScopedModifier")] },
  1319055002: { modifiers: [111031085], recipient: "self", basis: [proof("JJZT/MGE/MGE_1319055002","AddBuffByName"),"BuffConfigDatatableNew:SeasonTalent_S5_JJZT001.GPModifyIDs=[111031085]"] },
  1319055006: { modifiers: [111031070], recipient: "self", basis: [proof("JJZT/MGE/MGE_1319055006","ApplyModifiers")] },
  1379040030: { modifiers: [111053010], recipient: "damage-event", basis: [proof("Normal/MGE/MGE_1379040030","111053010")] },
  1379040040: { modifiers: [111053004], recipient: "self", basis: [proof("Normal/MGE/MGE_1379040040","SeasonTalent_S5_Normal_00602")] },
  1379040120: { modifiers: [111053005], recipient: "damage-event", basis: [proof("Normal/MGE/MGE_1379040120","111053005")] },
  1379040140: { modifiers: [111053011], recipient: "damage-event", basis: [proof("Normal/MGE/MGE_1379040140","ApplyModifiers"),proof("Normal/MGE/MGE_1379040140","AddScopedModifierForActivatedSkill")] },
  1379040180: { modifiers: [111053009], recipient: "damage-event", basis: [proof("Normal/MGE/MGE_1379040180","111053009")] },
  1379040310: { modifiers: [111053013], recipient: "damage-event", basis: [proof("Normal/MGE/MGE_1379040310","111053013")] },
};
assert.deepEqual(buffs.SeasonTalent_S5_JJZT001.GPModifyIDs,[111031085]);
assert.deepEqual(buffs.SeasonTalent_S5_Normal_00602.GPModifyIDs,[111053004]);
const options = passiveData.trees["rift-focus"];
for (const entry of [...tree.nodes.map(node=>({node,passive:false})),...[...options.light,...options.dark].map(node=>({node,passive:true}))]) {
  const row = Object.values(entry.passive ? passives : basics).find(row=>row.SeasonID===4 && String(row.TalentID)===entry.node.id && Number(entry.passive?row.PassiveSkillType:row.TalentType)===4)!;
  assert.ok(row, entry.node.id);
  const skill = Number(entry.passive ? row.PassiveSkillsID : row.SeasonSkill || row.TalentSkillsID || row.AttributeSkillsID);
  const level = "maxLevel" in entry.node ? entry.node.maxLevel : 1;
  const identity = { id: `season:${season}:rift-focus:${entry.passive?"passive:":""}${entry.node.id}`, label: `S4.5 裂空焦点·${entry.node.name}`,
    source: { type: "season-talent" as const, season, tree: "rift-focus", ...(entry.passive ? {passiveId:entry.node.id} : {nodeId:entry.node.id}) } };
  const basis = [`${path.relative(process.cwd(), root).replaceAll("\\", "/")}/DataTables/SeasonTalent/${entry.passive?"SeasonTalentPassiveConfigTable":"SeasonTalentBasicTable"}.json:SeasonID4/Type4/TalentID${entry.node.id} → Skill${skill}；最高等级${level}`,"data/season-talents/s4/rift-focus-evidence.json"];
  const effect = effects[skill];
  if (effect) {
    const applications = effect.modifiers.flatMap(id=>{
      const rows = resolver.getRowsById("lc",id);
      const selectedLevel = rows.every(row=>row.level===rows[0].level) ? rows[0].level : level;
      return rows.filter(row=>row.level===selectedLevel).map(row=>({expression:{row:row.key,field:row.baseValue!==0?"base" as const:"coefficient" as const},context:{recipient:effect.recipient}}));
    });
    assert.ok(applications.length, String(skill));
    registry.providers.push({...identity,applications,evidence:{kind:"reviewed-chain",passiveSkillId:String(skill),basis:[...basis,...effect.basis]}});
  } else if (skill===1379040300) {
    registry.providers.push({...identity,reviewedFacetIds:["game-mode"],evidence:{kind:"reviewed-override",passiveSkillId:String(skill),basis:[...basis,proof("Normal/MGE/MGE_1379040300","AddExtraAttackLevel"),"临时猎场攻击力等级，不伪造固定增伤表达式。"]}});
  } else {
    const independent = [6005501,1379040020,1379040130,1379040150].includes(skill);
    registry.exclusions.push({...identity,reasonCode:independent?"independent-damage-event":"not-damage-multiplier",reason:independent?"独立伤害结算，不作为增伤属性登记。":"印记、弹药、能量、充能速度、持续时间或拾取规则，不属于伤害乘区。",evidence:{passiveSkillId:String(skill),basis}});
  }
}
parseModifierProviderRegistry(registry);
fs.writeFileSync("data/modifier-providers.json",JSON.stringify(registry,null,2)+"\n");
console.log("Projected 40 Rift Focus identities using selected S4.5 evidence.");
