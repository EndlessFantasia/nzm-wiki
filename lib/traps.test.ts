import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { getMDXDetail } from "./mdx";
import { getAllTraps, getTrapBySlug } from "./traps";
import { trapSchema } from "./trap-schema";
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
  assert.deepEqual(live.map(t => t.profile!.tower).sort((a, b) => a - b), Array.from({ length: 28 }, (_, i) => i + 1));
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
    for (const plan of [base, full]) {
      const levels = TRAP_LEVELS.map(level => simulateTrap(trap, level, plan)!);
      for (const row of levels) {
        assert.deepEqual(row.fields.map(f => f[0]), levels[0].fields.map(f => f[0]));
        assert.doesNotMatch(JSON.stringify(row), /Infinity|NaN|undefined/);
        assert(row.dps === null || Number.isFinite(row.dps) && row.dps > 0);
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

test("测评表标准口径复算，未记录的歼灭者一级间隔保持空缺", async () => {
  const expected: Record<string, number[]> = {
    破坏者: [266.67, 480, 560, 720], 地刺: [102.27, 125, 147.73, 181.82],
    防空导弹: [200, 285.71, 400, 600], 战防炮: [175, 210, 253, 308],
    激光发射器: [187.5, 225, 275, 325], 泡泡陷阱: [64.29, 75, 90, 112.5],
    聚能炮: [116.67, 133.33, 154.17, 175], 毒刺: [162.5, 187.5, 225, 275],
    净水大炮: [224, 320, 384, 448], 岗哨机枪: [150, 180, 225, 275],
  };
  for (const [name, rates] of Object.entries(expected)) {
    for (const level of TRAP_LEVELS) assert.equal(formatStat((await result(name, level)).dps!), String(rates[level - 1]), name);
  }
  assert.equal((await result("歼灭者", 1)).dps, null);
  assert.equal((await result("歼灭者", 1, { interval: 0 })).dps, null);
  assert.equal((await result("歼灭者", 1, { interval: 0.001 })).dps, null);
  assert.equal((await result("歼灭者", 1, { interval: 4, hits: 2 })).dps, 200);
  assert.equal((await result("歼灭者", 4, { hits: 1 })).dps, 240);
  assert.equal((await result("战防炮", 4, { hits: 0 })).dps, 220);
});

test("射线、联动、扫射、灼烧、毒伤、连锁和供弹分开计数", async () => {
  const net = await result("天网", 4, { group: 4 });
  assert.equal(net.dps, 144);
  assert.deepEqual(net.extra.map(s => s[1]), ["144", "720"]);
  assert.equal((await result("天网", 4, { group: 2 })).extra[1][1], "345.6");
  assert.equal((await result("高能激光")).damage, 16500);
  assert.equal((await result("高能激光", 4, { beams: 1, hits: 6, interval: 10 })).dps, 300);
  assert.equal((await result("火墙")).damage, 2030);
  assert.equal((await result("火焰炮台")).period, 7.5);
  assert.equal((await result("火焰炮台", 4, { ticks: 0 })).damage, 1680);
  assert.equal((await result("毒刺", 4, { poisoned: true })).damage, 550);
  assert.equal((await result("毒刺", 4, { poisoned: true, layers: 3 })).damage, 550);
  assert.equal((await result("毒刺", 4, { layers: 3 }, {})).damage, (await result("毒刺", 4, {}, {})).damage);
  assert.equal(formatStat((await result("毒刺", 4, { poisoned: true, layers: 3 }, {})).damage!), "2095.5");
  assert.equal(formatStat((await result("暴风之眼", 4, { links: 4 })).damage!), "1540");
  assert.equal((await result("暴风之眼")).fields[3][1], "1925");
  assert.equal(formatStat((await result("浮游雷", 4, { sustained: true })).dps!), "184.03");
  assert.equal((await result("诱捕")).dps, null);
  assert.equal((await result("减速")).dps, null);
  assert.equal((await result("智能枪塔")).dps, null);
  assert.equal((await result("智能枪塔", 4, { shot: 100, rpm: 600, magazine: 3.5 })).dps, null);
  assert.equal((await result("智能枪塔", 4, { shot: 100, rpm: 600, magazine: 50 })).dps, 725);
});

test("满科技按位置、名单和触发条件应用，造价和维修独立处理", async () => {
  for (const [name, expected] of Object.entries({ 破坏者: "842.4", 战防炮: "360.36", 防空导弹: "822",
    激光发射器: "380.25", 激光箭: "250.66", 火墙: "296.89" })) {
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
  assert.equal((await result("地刺", 4)).cost.total, 21400);
  assert.equal((await result("地刺", 4, {}, {})).cost.total, 21250);
  assert.equal((await result("地刺", 4, {}, { firstUpgrades: true })).cost.total, 19250);
});

test("持续时间加成不自动给伤害加段，可按实测段数和周期核算", async () => {
  const measured = { hits: 6, interval: 4.6 };
  const laser = await result("激光发射器", 4, measured, {});
  assert.equal(laser.extended, true);
  assert.equal(laser.duration, 0.3);
  assert.equal(formatStat(laser.dps!), "396.78");
  assert.equal((await result("激光发射器", 4, measured)).damage, 1300);
  assert.equal(formatStat((await result("火墙", 4, { hits: 6 }, {})).damage!), "2784.6");
  assert.equal((await result("天网", 4, {}, {})).extended, false);
  assert.equal((await result("天启", 4, {}, {})).duration, 0);
  assert.equal(formatStat((await result("防空导弹", 4, { hits: 6 }, {})).dps!), "822");
});
