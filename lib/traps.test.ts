import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { getMDXDetail } from "./mdx";
import { getAllTraps, getTrapBySlug } from "./traps";
import { resolveTrap, trapSchema } from "./trap-schema";
import { formatStat, simulateTrap, TRAP_LEVELS, type TrapInput, type TrapLevel } from "./trap-combat";
import { canLearn, restoreTech, toggleTech, type TechConditions } from "./trap-tech";
import { trapTechTree as tree } from "./trap-tech-data";

const traps = getAllTraps();
const all = tree.nodes.map(node => node.id);
const full = { upgrades: tree.upgrades, selected: tree.nodes, conditions: {} };
const base = { ...full, selected: [] };

async function result(name: string, level: TrapLevel = 4, input: TrapInput = {}, conditions?: TechConditions) {
  const trap = (await traps).find(t => t.title === name)!;
  return simulateTrap(trap, level, conditions ? { ...full, conditions } : base, input)!;
}

test("四级数据、图标、正文和模式互不依赖游戏导出", async () => {
  const { serialize } = await import("next-mdx-remote/serialize");
  const { mdxOptions } = await import("./mdx-options");
  const catalog = await traps;
  const live = catalog.filter(t => t.profile);
  assert.deepEqual(live.map(t => t.profile!.tower).sort((a, b) => a - b), Array.from({ length: 29 }, (_, i) => i + 1));
  for (const trap of catalog) {
    assert.ok(existsSync(`public/webp/icons/traps/${trap.title}.webp`));
    const { content } = getMDXDetail("traps", trap.slug);
    await serialize(content, mdxOptions);
    if (!trap.profile) {
      assert.match(trap.tag!, /前瞻/);
      assert.equal(simulateTrap(trap, 4, full), null);
      continue;
    }
    assert.doesNotMatch(content, /<LevelTable|本页面数值并非解包/);
    assert.ok(trap.profile.hp, trap.title);
    assert.deepEqual((await getTrapBySlug(trap.slug)), trap);
    assert.doesNotMatch(content + trap.profile.note, /工作表|测评表|Excel|\.xlsx|按表/);
    assert.ok(existsSync(`public/icons/traps/${trap.title}.png`));
    for (const plan of [base, full]) {
      const levels = TRAP_LEVELS.map(level => simulateTrap(trap, level, plan)!);
      for (const row of levels) {
        assert.deepEqual(row.fields.map(f => f[0]), levels[0].fields.map(f => f[0]));
        assert.equal(new Set(row.fields.map(f => f[0])).size, row.fields.length, trap.title);
        assert.doesNotMatch(JSON.stringify(row), /Infinity|NaN|undefined/);
        assert(row.dps === null || Number.isFinite(row.dps) && row.dps > 0);
        if (row.dps !== null) {
          assert.ok(row.period && row.period > 0 && row.damage !== null, trap.title);
          assert.equal(row.dps, row.damage / row.period, trap.title);
        }
        assert.equal(row.cost.total - row.cost.current >= 0, true);
      }
    }
  }
  assert.equal((await getTrapBySlug(encodeURIComponent("天网")))?.title, "天网");
  assert.equal(await getTrapBySlug("无效"), null);
  assert.equal(await getTrapBySlug("..%2Fposts%2Fchange-log"), null);
  assert.throws(() => trapSchema.parse({ ...live[0], profile: undefined }));
  const preview = trapSchema.parse({ ...live[0], profile: undefined, tag: "S5前瞻", keywords: ["电球"] });
  assert.equal(simulateTrap(preview, 4, full), null);
  assert.deepEqual(preview.keywords, ["电球"]);
  assert.throws(() => trapSchema.parse({ ...live[0], profile: { ...live[0].profile, model: { kind: "shot", damage: [1, 2], interval: 0 } } }));
});

test("三路前置按已激活节点数判断，重放存档不会让分支互相越级", () => {
  assert.equal(tree.nodes.length, 45);
  assert.equal(new Set(all).size, 45);
  assert.equal(tree.nodes.reduce((s, n) => s + n.cost, 0), 13500);
  assert.equal(restoreTech(tree, [...all].reverse()).size, 45);
  for (const node of tree.nodes) {
    assert.ok(existsSync("public" + node.icon));
    assert.ok(node.description.length > 3);
    assert.equal(node.previous, node.step === 1 ? 0 : node.id - 1);
    assert.equal(node.id, 20000 + node.branch * 100 + node.step);
  }
  const partial = restoreTech(tree, [20101, 20102, 20103, 20104, 20202, 20401]);
  assert.deepEqual([...partial], [20101, 20102]);
  const third = tree.nodes[2];
  assert.equal(canLearn(third, partial), false);
  const advanced = restoreTech(tree, [20101, 20102, 20103, 20104, 20201]);
  assert.equal(advanced.size, 5);
  assert.equal(toggleTech(tree, advanced, tree.nodes[15]).size, 2);
  assert.equal(restoreTech(tree, [20101, 20103, 20201, 20203, 20301, 20303]).size, 3);
  assert.equal(restoreTech(tree, null).size, 0);
});

test("正式页面只声明身份和说明，拒绝覆盖价格、模型和来源", async () => {
  const page = (await traps).find(t => t.title === "死亡光线")!;
  const { tower, role, basis, note } = page.profile!;
  const { slug, title, description } = page;
  const content = { slug, title, description, profile: { tower, role, basis, note } };
  const trap = resolveTrap(content);
  assert.equal(trap.price, 1500);
  assert.equal(trap.position, "天花板");
  assert.deepEqual(trap.profile?.power, [79, 98, 124, 144]);
  for (const patch of [{ price: 1 }, { position: "地面" }, { area: "2x2" }, { range: 2 }]) {
    assert.throws(() => resolveTrap({ ...content, ...patch }));
  }
  for (const patch of [{ tower: 15 }, { tower: 30 }, { source: "A1" }, { model: page.profile!.model }, { hp: 1 }]) {
    assert.throws(() => resolveTrap({ ...content, profile: { ...content.profile, ...patch } }));
  }
  assert.deepEqual((await Promise.all(["地刺", "毒刺", "泡泡陷阱"].map(getTrapBySlug))).map(t => t!.price), [600, 600, 500]);
});

test("各级技能按单次结算、命中数和耗时复算，异常输入恢复到配置周期", async () => {
  const expected: Record<string, number[]> = {
    破坏者: [307.69, 600, 700, 900], 地刺: [112.5, 137.5, 162.5, 200],
    防空导弹: [200, 285.71, 400, 600], 战防炮: [175, 210, 252, 308],
    激光发射器: [206.25, 243.75, 300, 350], 泡泡陷阱: [84.91, 102.27, 121.62, 150],
    聚能炮: [127.27, 145.45, 168.18, 190.91], 毒刺: [211.25, 243.75, 292.5, 357.5],
    净水大炮: [224, 320, 384, 448], 岗哨机枪: [115, 140, 170, 210],
    歼灭者: [300, 576, 720, 864],
  };
  for (const [name, rates] of Object.entries(expected)) {
    for (const level of TRAP_LEVELS) assert.equal(formatStat((await result(name, level)).dps!), String(rates[level - 1]), name);
  }
  for (const interval of [0, 0.001, -1, Infinity, NaN]) assert.equal((await result("歼灭者", 1, { interval })).dps, 300);
  assert.equal((await result("歼灭者", 1, { interval: 4, hits: 2 })).dps, 200);
  assert.equal((await result("歼灭者", 4, { hits: 1 })).dps, 288);
  assert.equal((await result("歼灭者", 4, { timing: "end" })).period, 4.1);
  assert.equal((await result("地刺", 4, { timing: "start" })).period, 3);
  assert.equal((await result("地刺", 4, { timing: "notify" })).period, 3 + 0.28791264);
  assert.equal((await result("地刺", 4, { timing: "notify", interval: 4.2 })).period, 4.2);
  assert.equal((await result("战防炮", 4, { hits: 0 })).dps, 220);
  assert.match((await result("战防炮")).warning!, /401.*402/);
  assert.equal((await result("战防炮", 3)).warning, null);
  assert.equal((await result("激光箭")).damage, 750);
  assert.equal((await result("激光箭", 4, { hits: 4 })).damage, 3000);
  assert.equal((await result("激光箭", 4, { hits: 5 })).damage, 750);
});

test("天启与死亡光线保留基础结算，实测间隔和倍率齐全时才计算单束 DPS", async () => {
  for (const name of ["天启", "死亡光线"]) {
    for (const level of TRAP_LEVELS) {
      for (const input of [{}, { multiplier: 2 }, { interval: 0.5 }, { interval: 0, multiplier: 2 }, { interval: 1, multiplier: NaN }]) {
        const ray = await result(name, level, input);
        assert.equal(ray.defaultInterval, null);
        assert.equal(ray.period, null);
        assert.equal(ray.damage, null);
        assert.equal(ray.dps, null);
        assert.deepEqual(ray.summary, ["单束 DPS", "—"]);
        assert.equal(Object.fromEntries(ray.fields)["首跳时机"], "—");
      }
    }
  }
  const tianqi = Object.fromEntries((await result("天启")).fields);
  assert.equal(tianqi["单束基础伤害"], 69);
  assert.equal(tianqi["启动等待"], "1.2 秒");
  assert.equal(tianqi["单束间隔"], "—");
  const ray = Object.fromEntries((await result("死亡光线")).fields);
  assert.equal(ray["单束基础伤害"], 144);
  assert.equal(ray["启动等待"], "3 秒");
  assert.equal(ray["配置持续时间"], "7.1 秒");
  assert.equal(ray["有效照射时长"], "—");
  assert.equal(ray["单束 DPS"], "—");
  const enhanced = await result("死亡光线", 4, {}, {});
  assert.equal(enhanced.duration, 0.3);
  assert.equal(Object.fromEntries(enhanced.extra)["配置持续时间"], "9.23 秒");
  assert.equal(enhanced.dps, null);
  assert.ok(enhanced.applied.some(n => n.targets?.includes(29) && n.effect === "duration"));
  const measured = { interval: 0.4, multiplier: 2 };
  assert.equal((await result("天启", 4, measured)).dps, 69 * 2 / 0.4);
  assert.equal((await result("死亡光线", 4, measured, {})).dps, 144 * 1.17 * 2 / 0.4);
});

test("天网联动和往返扫描各自按对应窗口计时", async () => {
  const net = await result("天网", 4, { group: 4 });
  assert.equal(net.dps, 72 / 0.65);
  assert.deepEqual(net.extra.map(s => s[1]), ["144", "587.08"]);
  assert.equal((await result("天网", 4, { group: 2 })).extra[1][1], "279.14");
  assert.equal((await result("天网", 4, { group: 4, multiplier: 2 })).extra[0][1], "144");
  assert.equal((await result("天网", 4, {}, {})).extra.at(-1)?.[1], "2.6 秒");
  const total = await result("高能激光");
  const go = await result("高能激光", 4, { scan: "forward" });
  const back = await result("高能激光", 4, { scan: "back" });
  assert.equal(go.damage, 3 * 400 * 10);
  assert.equal(back.damage, 3 * 400 * 11);
  assert.equal(total.damage, go.damage! + back.damage!);
  assert.equal(total.period, go.period! + back.period!);
  assert.equal((await result("高能激光", 4, { beams: 1, hits: 6, interval: 10 })).dps, 240);
});

test("动作通知、作用范围与眩晕取自实际技能分支", async () => {
  const decoy = (await getTrapBySlug("诱捕"))!.profile!.source;
  assert.equal(decoy.areaId, 1771203102);
  assert.equal(decoy.blastRadius, 512);
  const spike = (await getTrapBySlug("毒刺"))!.profile!.source;
  assert.deepEqual(spike.skillHalfSize, [128, 128, 128]);
  assert.deepEqual(spike.buffs, ["TrapStinger", "TrapStinger_Talent"]);
  const water = await result("净水大炮", 4, { timing: "notify" });
  assert.equal(water.period, 2.5 + 0.32643095);
  for (const name of ["小型弹板", "巨型弹板"]) {
    assert.equal((await result(name)).fields.find(([label]) => label === "触发眩晕时")?.[1], "0.5 秒");
  }
});

test("持续效果只计一个刷新周期，未知直伤段数默认一次", async () => {
  assert.equal((await result("火墙")).damage, 350 * 5 + 140 * 4);
  assert.equal((await result("火墙", 4, { hits: 1 })).damage, 350 + 140 * 2);
  assert.equal((await result("火焰炮台")).period, 7.5);
  assert.equal((await result("火焰炮台")).damage, 175 + 70 * 4);
  assert.equal((await result("火焰炮台", 4, { hits: 6, ticks: 7 })).damage, 175 * 6 + 70 * 7);
  assert.equal((await result("毒刺", 4, { poisoned: true })).damage, 880);
  assert.equal((await result("毒刺", 4, { poisoned: true, layers: 3 })).damage, 880);
  assert.equal((await result("毒刺", 4, { interval: 6 })).damage, 550 + 220 * 5);
  assert.equal((await result("毒刺", 4, { poisoned: true, interval: 3.6 })).dps, 220);
  assert.equal(formatStat((await result("毒刺", 4, { poisoned: true, layers: 3 }, {})).damage!), "3352.8");
});

test("连锁、补雷、维修与复制武器按各自的条件估算", async () => {
  assert.equal(formatStat((await result("暴风之眼", 4, { links: 4 })).damage!), "1540");
  assert.equal((await result("暴风之眼")).fields[3][1], "1925");
  assert.equal((await result("浮游雷", 4, { sustained: true })).dps, 795 / 3.6);
  assert.equal((await result("浮游雷", 4, { interval: 1, sustained: true })).dps, 795 / (12 / 5));
  assert.equal((await result("浮游雷", 4, { serial: true })).dps, 795 / 12);
  assert.equal((await result("修理站", 4, { interval: 2 })).extra[0][1], "10");
  for (const name of ["诱捕", "减速", "修理站", "智能枪塔"]) assert.equal((await result(name)).dps, null);
  assert.equal((await result("智能枪塔", 4, { shot: 100, rpm: 600, magazine: 3.5 })).dps, null);
  assert.equal((await result("智能枪塔", 4, { shot: 100, rpm: 600, magazine: 50 })).dps, 750);
  assert.equal((await result("智能枪塔", 4, { shot: 100, rpm: 600, magazine: 50, reload: 0 })).dps, 1500);
});

test("满科技按位置、名单和触发条件应用，造价和维修独立处理", async () => {
  for (const [name, expected] of Object.entries({ 破坏者: "1053", 战防炮: "360.36", 防空导弹: "822",
    激光发射器: "409.5", 激光箭: "238.13", 火墙: "337.84" })) {
    assert.equal(formatStat((await result(name, 4, {}, {})).dps!), expected, name);
  }
  const spikes = tree.nodes.find(n => n.id === 20212)!;
  assert.deepEqual([...spikes.targets!].sort((a,b) => a-b), [2, 13, 18, 19, 24, 25, 27]);
  assert.equal(formatStat((await result("破坏者", 4, {}, { debuffed: true })).attack), "0.32");
  assert.equal(formatStat((await result("破坏者", 4, {}, { debuffed: true, reverse: true })).attack), "0.17");
  assert.equal(formatStat((await result("地刺", 4, {}, { debuffed: true, reverse: true })).attack), "0.42");
  assert.equal(formatStat((await result("地刺", 4, {}, { reverse: true })).attack), "0.27");
  assert.equal((await result("修理站", 4, {}, {})).healing, 26);
  assert.ok(!(await result("高能激光", 4, {}, {})).applied.some(n => n.effect === "repair"));
  assert.equal(formatStat((await result("自修复磁暴塔", 4, {}, {})).health!), "1856");
  assert.equal(formatStat((await result("自修复磁暴塔", 4, {}, {})).healing!), "111.36");
  assert.equal((await result("地刺", 4)).cost.total, 21600);
  assert.equal((await result("地刺", 4, {}, {})).cost.total, 21450);
  assert.equal((await result("地刺", 4, {}, { firstUpgrades: true })).cost.total, 19450);
});

test("持续时间加成不自动给伤害加段，可按实测段数和周期核算", async () => {
  const measured = { hits: 6, interval: 4.6 };
  const laser = await result("激光发射器", 4, measured, {});
  assert.equal(laser.extended, true);
  assert.equal(laser.duration, 0.3);
  assert.equal(formatStat(laser.dps!), "427.3");
  assert.equal((await result("激光发射器", 4, measured)).damage, 1400);
  assert.equal(formatStat((await result("火墙", 4, { hits: 6 }, {})).damage!), formatStat((350 * 6 + 140 * 4) * 1.17));
  assert.equal((await result("天网", 4, {}, {})).extended, false);
  assert.equal((await result("天启", 4, {}, {})).duration, 0);
  assert.equal(formatStat((await result("防空导弹", 4, { hits: 6 }, {})).dps!), "822");
});
