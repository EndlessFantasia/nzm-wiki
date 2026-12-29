import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { appearanceKey, collect, explicitHealth, monsterHealth } from "./import-hunter-monsters";
import { DIFFICULTY_WAVES, QUEST_PRESETS, verifyQuestPresets } from "./enemy-quest-presets";
import { getAllBosses } from "../lib/bosses";
import { getHunterMonsters } from "../lib/hunter-monsters";
import bossSources from "../data/enemies/lc/boss/health-sources.json";
import evidence from "../data/enemies/lc/monsters/evidence.json";

const tipsPath = "refs/Exports/NZM/Content/DataTables/System/Dungeon/DungeonMonsterTipsTable.json";

test("关卡刷怪预设只补区域，权重为零或仅有同名文本不算出场证据", () => {
  const cave = QUEST_PRESETS.find(q => q.area === "洞穴")!;
  const preset = "NZM/Content/AIBehavior/DungeonAI/EnemyData/Common-RM/RMMiner.0";
  const item = { AISpawnPresetData: { ObjectPath: preset }, SpawnRatio: 0 };
  assert.throws(() => verifyQuestPresets(cave, { AIPropertiesArray: [item], comment: preset }), /positive/);
  verifyQuestPresets(cave, { AIPropertiesArray: [{ ...item, SpawnRatio: 1 }] });
  const monsters = getHunterMonsters();
  for (const quest of QUEST_PRESETS) {
    for (const id of quest.ids) {
      const position = monsters.find(m => m.monster_id === id)?.appearances.find(a => a.map === quest.map && a.area === quest.area);
      assert.ok(position);
      for (const difficulty of position.estimated ?? []) {
        assert.ok(DIFFICULTY_WAVES.some(wave => wave.map === quest.map && wave.area === quest.area &&
          wave.ids.includes(id) && wave.difficulties.some(d => d === difficulty)));
      }
    }
  }
  assert.equal(monsters.flatMap(m => m.appearances).filter(r => r.area === "区域待核实").length, 1);
});

test("难度条件和正权重预设要在同一分支，不能跨演员、难度或相邻数组取证", () => {
  const cave = DIFFICULTY_WAVES.find(w => w.area === "洞穴")!;
  const wave = { ...cave, ids: [18122031], difficulties: ["torment" as const] };
  const preset = "NZM/Content/AIBehavior/DungeonAI/EnemyData/Common-RM/RMMiner.0";
  const properties = { AIPropertiesArray: [{ AISpawnPresetData: { ObjectPath: preset }, SpawnRatio: 2 }] };
  const tag = { DungeonDifficultyLevels: ["EDungeonDifficultyLevel::Torture_I"] };
  assert.throws(() => verifyQuestPresets(wave, [tag, properties]), /positive/);
  assert.throws(() => verifyQuestPresets(wave, [{ ...properties, DungeonDifficultyLevels: ["EDungeonDifficultyLevel::Hell"] }]), /positive/);
  verifyQuestPresets(wave, [{ ...tag, MonsterSpawnConfig: properties }]);
  const mission = { ...wave, mission: { blueprint: "BP_Test", actor: "Torture" } };
  assert.throws(() => verifyQuestPresets(mission, [{ Name: "Other", ...properties }, { Name: "Torture" }]), /positive/);
  verifyQuestPresets(mission, [{ Name: "Torture", ...properties }]);
});

test("猎场入口提示的每个身份在同一地图都有档案，含类型 6 精英和首领阶段", {
  skip: !fs.existsSync(tipsPath),
}, async () => {
  const raw = JSON.parse(fs.readFileSync(tipsPath, "utf8"));
  const tips = (Array.isArray(raw) ? raw[0] : raw).Rows;
  const mapsById = new Map<number, Set<string>>();
  for (const monster of getHunterMonsters()) {
    mapsById.set(monster.monster_id, new Set(monster.appearances.map(row => row.map)));
  }
  for (const boss of await getAllBosses()) {
    const source = bossSources[boss.slug as keyof typeof bossSources];
    for (const id of new Set(source.stages)) {
      assert.ok(!mapsById.has(id), `重复收录首领阶段 ${id}`);
      mapsById.set(id, new Set([boss.map].flat()));
    }
  }
  for (const entrance of evidence.entrances) {
    const row = tips[entrance.tips_id];
    assert.ok(row, `${entrance.map} 缺少入口提示 ${entrance.tips_id}`);
    for (const field of ["boss_ids", "elite_ids", "monster_ids"]) {
      for (const id of row[field].split("|").filter(Boolean)) {
        assert.ok(mapsById.get(Number(id))?.has(entrance.map), `${entrance.map} ${field} 缺少 ${id}`);
      }
    }
  }
});

test("同名区域按地图隔离，避免跨图覆盖血量", () => {
  assert.notEqual(appearanceKey("大都会", "区域待核实"), appearanceKey("冰点源起", "区域待核实"));
});

test("巴黎2区折磨坚守波次用同一关的属性倍率，已发布计划优先且不跨难度推算", {
  skip: !fs.existsSync("refs/Exports/NZM/Content/DataTables/HunterBaseMonsterTable.json"),
}, () => {
  const result = collect();
  const nurse = result.entries.find(entry => entry.data.monster_id === 18107041);
  assert.ok(nurse);
  const paris = (id: number) => result.entries.find(e => e.data.monster_id === id)?.data.appearances
    .find(row => row.map === "黑暗复活节" && row.area === "巴黎2区");
  assert.deepEqual(paris(18107041)?.health, { heroic: 750, inferno: 1190, torment: 1500 });
  assert.equal(paris(18103041)?.health.torment, 18000);
  assert.equal(paris(18104031)?.health.torment, 722);
  assert.equal(paris(11201051)?.health.torment, 38250);
  assert.equal(paris(11201051)?.estimated, undefined);
  for (const m of result.evidence.monsters) for (const r of m.records.filter(r => r.estimated)) {
    assert.ok(!result.sources.plans.some(p => p.UniqueMonsterID === m.monster_id && p.MonsterPlanID === r.plan_id));
    assert.ok(DIFFICULTY_WAVES.some(w => w.map === r.map && w.area === r.area && w.ids.includes(m.monster_id)
      && w.difficulties.some(d => d === r.difficulty)));
  }
  // 补充出生来源不能覆盖超限专属的区域倍率。
  assert.equal(nurse.data.appearances.find(row => row.map === "大都会" && row.area === "下水道")?.health.overlimit, 893);
  assert.equal(nurse.data.appearances.find(row => row.map === "大都会" && row.area === "工厂")?.health.overlimit, 1190);
});

test("缺少专属行且有刷怪依据才按 1 推算，明确配置为 1 时不标记", () => {
  assert.equal(explicitHealth(0.7, [], 750), undefined);
  assert.equal(monsterHealth(12, [], 1500), undefined);
  assert.deepEqual(monsterHealth(12, [], 1500, "已核实波次"), {
    health: 18000, max_health: 1500, plan_health: 1, estimated: true, spawn_source: "已核实波次",
  });
  const plan = { MonsterPlanID: 41674, UniqueMonsterID: 14507031, Health: 1 };
  assert.deepEqual(monsterHealth(1, [plan], 860, "已核实波次"), { health: 860, max_health: 860, plan_health: 1 });
  assert.throws(() => monsterHealth(1, [{ ...plan, Health: 0 }], 860, "已核实波次"), /Invalid/);
  assert.throws(() => monsterHealth(1, [plan, plan], 860, "已核实波次"), /Ambiguous/);
  assert.throws(() => monsterHealth(NaN, [], 860, "已核实波次"), /Invalid/);
});

test("女性丧尸沿用首领的乘算顺序与 Math.round 口径", () => {
  const plan = { MonsterPlanID: 40171, UniqueMonsterID: 18162031, Health: 0.75 };
  // JS 中此乘积为 451.49999999999994，保持现有首领计算口径。
  assert.equal(explicitHealth(0.7, [plan], 860), 451);
  assert.equal(explicitHealth(0.7, [{ ...plan, Health: 1 }], 860), 602);
});

test("歧义与无效倍率阻止发布", () => {
  const plan = { MonsterPlanID: 40171, UniqueMonsterID: 18162031, Health: 0.75 };
  assert.throws(() => explicitHealth(0.7, [plan, plan], 860), /Ambiguous/);
  assert.throws(() => explicitHealth(0.7, [plan], NaN), /Invalid/);
  assert.throws(() => explicitHealth(0.7, [{ ...plan, Health: 0 }], 860), /Invalid/);
});
