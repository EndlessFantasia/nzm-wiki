import assert from "node:assert/strict";
import test from "node:test";
import { account, checkPassword, makeDemo, sealCredential } from "./local";
import {
  candidates, dayLabel, dayNumber, matchTag, mergeMatches, monday, parseMatches,
  summarize, type Catalog, type Match,
} from "./model";

const catalog: Catalog = {
  weapons: [{ id: "42", name: "幽冥毒皇", href: "/weapons/test", type: 6, skins: [], ranged: true }],
  plugins: [1, 2, 3, 4].map(slot => ({
    id: String(slot), slot, name: String(slot), href: "/perks/test", types: [], names: [], selectable: true,
  })),
};
const demo = makeDemo(catalog, 1797655400);
const [first] = demo.matches;

test("Android JSON 仅保留战绩字段，拒绝整包备份和矛盾的胜负标记", () => {
  assert.throws(() => parseMatches('{"accounts":[]}'));
  assert.throws(() => parseMatches(JSON.stringify([{ ...first, result: "UNFINISHED" }])));
  const [parsed] = parseMatches(JSON.stringify([{ ...first, unexpected: 1, detail: { ...first.detail, privateField: 2 } }]));
  assert.equal(Object.hasOwn(parsed, "unexpected"), false);
  assert.equal(Object.hasOwn(parsed.detail!, "privateField"), false);
  assert.equal(parsed.detail?.pluginIds, "1|2|3|4");
  assert.equal(parseMatches(JSON.stringify(demo.matches)).length, 84);
});

test("同账号的房间去重，重复导入列表时保留详情，其他账号不受影响", () => {
  const second = account("b", "另一个账号", "QQ 区");
  const listOnly = { ...first, detail: null };
  const merged = mergeMatches([first], [demo.matches[1], listOnly, listOnly]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].detail?.bossDamage, first.detail?.bossDamage);
  assert.equal(mergeMatches(second.matches, [listOnly])[0].detail, null);
});

test("中途退出不计胜负、MVP 或场均伤害，也不打断连胜", () => {
  const left: Match = { ...first, finished: false, result: "UNFINISHED", detail: null };
  const loss: Match = { ...first, result: "LOSS", rank: 2, detail: null };
  const summary = summarize([first, left, first, loss]);
  assert.equal(summary.rate, "66.7%");
  assert.equal(summary.longest, 2);
  assert.equal(summary.mvp, 2);
  assert.equal(summary.avgBoss, first.detail?.bossDamage);
  assert.equal(summarize([left]).avgBoss, undefined);
  assert.equal(summarize([left]).rate, "—");
});

test("带飞标记优先于实力标记，零伤害队友不能触发带飞", () => {
  const tag = (self: number, rival: number, team = 100) =>
    matchTag({ ...first, detail: { ...first.detail!, bossDamage: self, teamBossDamage: team, rivalBossDamage: rival } });
  assert.equal(tag(50, 25), "带飞局");
  assert.equal(tag(40, 30), "实力局");
  assert.equal(tag(39, 30), "");
  assert.equal(tag(40, 0), "实力局");
  assert.equal(tag(0, 0, 0), "");
});

test("按北京时间跨日，周报从星期一开始", () => {
  const before = Date.parse("2026-12-13T15:59:59Z") / 1000;
  assert.equal(dayLabel(dayNumber(before)), "2026-12-13");
  assert.equal(dayLabel(monday(dayNumber(before))), "2026-12-07");
  assert.equal(dayLabel(monday(dayNumber(before + 1))), "2026-12-14");
});

test("配装插件匹配槽位、上线状态和适用武器，专属名称优先于类型", () => {
  const [p] = catalog.plugins;
  const plugins = [...catalog.plugins, { ...p, id: "5", names: ["其他武器"], types: [6] },
    { ...p, id: "6", types: [9] }, { ...p, id: "7", selectable: false },
    { ...p, id: "8", names: ["幽冥毒皇"], types: [9] }];
  assert.deepEqual(candidates({ ...catalog, plugins }, catalog.weapons[0], 1).map(item => item.id), ["1", "8"]);
});

test("本地密文采用独立随机盐和 IV，密码错误时不能解锁", async () => {
  const a = await sealCredential("fictional-fixture", "local-example-password");
  const b = await sealCredential("fictional-fixture", "local-example-password");
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(a.salt, b.salt);
  assert.notDeepEqual(a.ciphertext, b.ciphertext);
  await checkPassword(a, "local-example-password");
  await assert.rejects(checkPassword(a, "wrong-example-password"));
});
