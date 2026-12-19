import assert from "node:assert/strict";
import test from "node:test";
import { account, checkPassword, makeDemo, sealCredential } from "./local";
import {
  attackTierPercentOf, buildDailyBriefing, buildSeasonMapDistribution, candidates,
  computeCompositeScores, dayLabel, dayNumber, difficulty, difficultyMatches,
  findPreviousSameRun, mapArt, mapName, matchOutcomeLabel, matchTag, mergeMatches,
  monday, parseMatches, parseMatchesWithInfo, serializeMatchesCsv, summarize,
  tierMultiplierText, type Catalog, type Match,
} from "./model";
import { scanMiniProgramCookieFromHar } from "./query";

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

test("支持 PC 端 nzm_matches.json 嵌套结构与三态胜负解析，并继续拒绝含凭证整包", () => {
  const pcPayload = JSON.stringify({
    result: {
      list: [
        {
          DsRoomId: 9001, dtEventTime: "2026-12-18 20:30:00", dtGameStartTime: "2026-12-18 20:15:00",
          iMapId: 24, iIsWin: 1, iFinTime: 900, iDuration: 900, iScore: 5200000, iSubModeType: 8,
          iKills: 420, iDeaths: 1, iAssists: 25, Rank: 1, AreaID: 1, SeasonId: "4",
        },
        {
          DsRoomId: 9002, dtEventTime: "2026-12-18 20:45:00", dtGameStartTime: "2026-12-18 20:40:00",
          iMapId: 311, iIsWin: 0, iFinTime: 0, iDuration: 300, iScore: 10000, iSubModeType: 0,
        },
      ],
    },
  });
  const parsed = parseMatchesWithInfo(pcPayload);
  assert.equal(parsed.format, "pc");
  assert.equal(parsed.matches.length, 2);
  assert.equal(parsed.matches[0].result, "WIN");
  assert.equal(parsed.matches[0].mode, "HUNT");
  assert.equal(mapName(24), "大都会×灵笼");
  assert.equal(mapArt(24), "/webp/images/overlimit/maps/T_Bg_Loading_78.webp");
  assert.equal(difficulty(parsed.matches[0]), "折磨");
  assert.equal(difficultyMatches(parsed.matches[0], "折磨"), true);
  assert.equal(difficultyMatches(parsed.matches[0], "折磨III"), true);
  assert.equal(difficultyMatches(parsed.matches[0], "折磨I"), false);
  assert.equal(parsed.matches[1].result, "UNFINISHED");
  assert.equal(difficulty(parsed.matches[1]), "挑战");
  assert.throws(() => parseMatches('{"accounts":[],"data":[]}'));
});

test("攻击力档位、综合分与赛季地图猎场积分按反重力口径计算", () => {
  assert.equal(attackTierPercentOf(100), 25);
  assert.equal(attackTierPercentOf(7800), 200);
  assert.equal(attackTierPercentOf(123500), 750);
  assert.equal(attackTierPercentOf(500000), 1500);
  assert.equal(tierMultiplierText(750), "7.5");
  assert.equal(tierMultiplierText(200), "2");

  const scores = computeCompositeScores([
    { bossDamage: 100_000_000, coin: 123500 },
    { bossDamage: 100_000_000, coin: 322700 },
  ]);
  assert.equal(scores[0].tierPercent, 750);
  assert.equal(scores[1].tierPercent, 1500);
  assert.ok((scores[0].score ?? 0) > (scores[1].score ?? 0));

  const huntWin = (room: string, mapId: number, subModeType: number): Match => ({
    ...first, roomId: room, mapId, mode: "HUNT", result: "WIN", finished: true, subModeType,
  });
  const dist = buildSeasonMapDistribution("HUNT", [
    huntWin("a", 24, 6),  // 折磨 = 4
    huntWin("b", 24, 33), // 超限 = 3
    huntWin("c", 20, 5),  // 炼狱 = 2
    huntWin("d", 20, 4),  // 英雄 = 1
  ], ["S4"]);
  assert.equal(dist.sections.length, 1);
  assert.equal(dist.sections[0].title, "S4 赛季");
  assert.equal(dist.sections[0].entries.map(e => e.mapId).join(","), "20,22,24");
  assert.equal(dist.totalHuntScore, 10);
});

test("每日简报升序时间线、机甲名次文案、同图对比、CSV 与 HAR 扫描工作正常", () => {
  assert.equal(matchOutcomeLabel({ mode: "MECHA", result: "LOSS", finished: true, rank: 2 }), "第 2 名");
  assert.equal(matchOutcomeLabel({ mode: "MECHA", result: "UNFINISHED", finished: false, rank: 0 }), "中途退出");

  const earlier: Match = { ...first, roomId: "old", eventTimeUnix: first.eventTimeUnix - 3600, durationSec: 800, finished: true };
  const newer: Match = { ...first, roomId: "new", durationSec: 720, finished: true };
  assert.equal(findPreviousSameRun([newer, earlier], newer)?.roomId, "old");

  const briefing = buildDailyBriefing([newer, earlier], dayNumber(newer.eventTimeUnix));
  assert.equal(briefing.matchesAsc[0].roomId, "old");
  assert.equal(briefing.matchesAsc[1].roomId, "new");

  const csv = serializeMatchesCsv([{ ...first, areaId: "=SUM(A1)" }]);
  assert.match(csv, /^room_id,event_time,/);
  assert.match(csv, /'=SUM\(A1\)/);

  const har = JSON.stringify({
    log: {
      entries: [
        { request: { url: "https://example.com", headers: [{ name: "Cookie", value: "foo=bar" }] } },
        {
          request: {
            url: "https://comm.ams.game.qq.com/ide/",
            cookies: [
              { name: "acctype", value: "qc" },
              { name: "appid", value: "1014" },
              { name: "openid", value: "abc123" },
              { name: "access_token", value: "tok456" },
            ],
          },
        },
      ],
    },
  });
  const scan = scanMiniProgramCookieFromHar(har);
  assert.equal(scan.looksLikeHar, true);
  assert.equal(scan.entryCount, 2);
  assert.match(scan.cookie ?? "", /openid=abc123/);
});
