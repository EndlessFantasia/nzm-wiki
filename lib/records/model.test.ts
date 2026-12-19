import assert from "node:assert/strict";
import test from "node:test";
import {
  account, defaults, isLegacyVault, makeDemo, normalizeAccountMatches, readCredential,
  readLegacyCredential, sealCredential,
} from "./local";
import {
  attackTierPercentOf, buildDailyBriefing, buildSeasonMapDistribution, candidates,
  computeCompositeScores, dayLabel, dayNumber, difficulty, difficultyMatches,
  findPreviousSameRun, mapArt, mapName, matchOutcomeLabel, matchTag, mergeMatches,
  mechaCountOnDay, recentHuntStats, MECHA_TODAY_GOAL,
  monday, normalizeMatchMode, parseMatches, parseMatchesWithInfo, resolveMatchMode,
  serializeMatchesCsv, summarize, tierMultiplierText, type Catalog, type Match,
} from "./model";
import { scanMiniProgramCookieFromHar } from "./query";
import { needsTeamDetail } from "./sync";
import { createArchive, parseArchive, restoreArchive, retainMatches } from "./archive";

const catalog: Catalog = {
  weapons: [{ id: "42", name: "幽冥毒皇", href: "/weapons/test", type: 6, skins: [], ranged: true }],
  plugins: [1, 2, 3, 4].map(slot => ({
    id: String(slot), slot, name: String(slot), href: "/perks/test", types: [], names: [], selectable: true,
  })),
};
const demo = makeDemo(catalog, 1797655400);
const [first] = demo.matches;

test("近五场先过滤未完成，在线 MVP 按正积分并列最高，今日机甲只计完赛", () => {
  const failed: Match = { ...first, durationSec: 60, result: "LOSS", detail: null, rank: 2 };
  const quit: Match = { ...first, finished: false, result: "UNFINISHED" };
  const tied: Match = { ...first, durationSec: 120, rank: 2, detail: { ...first.detail!,
    players: first.detail!.players!.map(p => ({ ...p, battle: { ...p.battle!, score: 100 } })),
  } };
  const result = recentHuntStats([quit, tied, failed, failed, failed, failed, first]);
  assert.equal(result.mvp, 1);
  assert.equal(result.avgTime, "1 分 12 秒");
  assert.deepEqual(result.recent, [tied, failed, failed, failed, failed]);
  assert.equal(MECHA_TODAY_GOAL, 20);
  assert.equal(mechaCountOnDay([{ ...failed, mode: "MECHA" }, { ...quit, mode: "MECHA" }, first],
    dayNumber(first.eventTimeUnix)), 1);
});

test("官方地图按图回退，通关量和积分用官方值，通关率保留本地口径", () => {
  const result = buildSeasonMapDistribution("HUNT", [first, { ...first, mapId: 13 }], null, true, [
    { mapId: 24, name: "大都会×灵笼", mode: "HUNT", clears: 120, counts: { 炼狱: 20, 折磨: 100 } },
  ]);
  const maps = result.sections.flatMap(s => s.entries);
  assert.equal(maps.find(m => m.mapId === 24)?.huntScore, 440);
  assert.equal(maps.find(m => m.mapId === 24)?.winRateText, "100%");
  assert.equal(maps.find(m => m.mapId === 13)?.wins, 1);
  assert.equal(maps.length, 2);
});

test("完整档案白名单隔离凭证与绑定，恢复到新账号，清理按日历月保留标记", async () => {
  const a = account("fixture", "测试", "QQ 区");
  const now = Date.parse("2026-05-31T12:00:00+08:00") / 1000;
  const cutoff = Date.parse("2026-02-28T12:00:00+08:00") / 1000;
  a.vault = await sealCredential("not-for-export", a.id);
  a.sync = { season: 4, stats: null, owner: "not-for-export", stop: { HUNT: "not-for-export" }, at: now };
  a.matches = ["saved", "pinned", "expired", "edge"].map((roomId, i) => ({
    ...first, roomId, eventTimeUnix: i === 3 ? cutoff : cutoff - 1,
  }));
  a.pinned = ["pinned"];
  a.favorites = ["saved"];
  a.plans = demo.plans;
  a.extras = { firstWinCount: 2, collectionsLoaded: true, collections: {
    "13": [{ id: 1, mapId: 13, itemId: "drop", name: "收集品", quality: 3, icon: "", sort: 1, owned: true }],
  } };
  assert.deepEqual(retainMatches(a, 3, now).map(m => m.roomId), ["saved", "pinned", "edge"]);
  assert.equal(retainMatches(a, 0, now).length, 4);
  const library = { accounts: [demo, a], active: a.id, prefs: { ...defaults, scale: 115 } };
  const json = JSON.stringify(createArchive(library));
  assert.doesNotMatch(json, /not-for-export|ciphertext|vault|owner|example-/);
  const restored = restoreArchive(library, parseArchive(json), true);
  const restoredAccount = restored.accounts.at(-1)!;
  assert.equal(restored.accounts.length, 3);
  assert.notEqual(restored.active, a.id);
  assert.equal(restoredAccount.vault, undefined);
  assert.deepEqual(restoredAccount.plans, a.plans);
  assert.deepEqual(restoredAccount.favorites, a.favorites);
  assert.deepEqual(restoredAccount.pinned, a.pinned);
  assert.equal(restoredAccount.extras?.collections?.["13"]?.[0].name, "收集品");
  assert.equal(restoredAccount.matches.length, 4);
  assert.throws(() => parseArchive('{"accounts":[]}'));
});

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

test("旧版与新版详情可合并，按房间补全队员且重复导入不丢失评分", () => {
  const detail = first.detail!;
  const summary = { ...first, detail: { ...detail, players: undefined } };
  const old = parseMatches(JSON.stringify([summary]))[0];
  assert.equal(needsTeamDetail(old), true);
  assert.equal(needsTeamDetail({ ...old, detail: null }), true);
  for (const mode of ["MECHA", "TOWER", "TIME_HUNT", "UNKNOWN"] as const) {
    assert.equal(needsTeamDetail({ ...old, mode }), false);
  }
  assert.equal(needsTeamDetail({ ...old, finished: false, result: "UNFINISHED" }), false);
  const [full] = mergeMatches([old], [first, old, { ...first, detail: null }]);
  assert.equal(needsTeamDetail(full), false);
  assert.deepEqual(full.detail, detail);
  const players = detail.players!;
  const parseTeam = (rows: typeof players) => parseMatches(JSON.stringify([{ ...first, detail: { ...detail, players: rows } }]));
  assert.throws(() => parseTeam(players.slice(1)));
  assert.throws(() => parseTeam(players.map(p => ({ ...p, isSelf: true }))));
  assert.throws(() => parseTeam(players.map(p => ({ ...p, bossDamage: p.bossDamage + 1 }))));
  const [safe] = parseTeam(players.map(p => ({ ...p, nickname: "hidden", vOpenID: "private" })));
  assert.deepEqual(safe.detail?.players, players);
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

test("浏览器密钥不可导出，凭证经结构化克隆后只可由对应本地账号读取", async () => {
  const a = structuredClone(await sealCredential("fictional-fixture", "a"));
  const b = await sealCredential("fictional-fixture", "a");
  assert.equal(isLegacyVault(a), false);
  assert.equal(a.key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey("raw", a.key));
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(a.ciphertext, b.ciphertext);
  assert.equal(await readCredential(a, "a"), "fictional-fixture");
  await assert.rejects(readCredential(a, "b"));
  await assert.rejects(readCredential({ ...a, key: b.key }, "a"));
});

test("旧凭证只能用原密码迁移，迁移后无需密码即可读取", async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoder = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", encoder.encode("old-fixture"), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt"],
  );
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode("fictional-fixture"));
  const old = { salt, iv, ciphertext };
  assert(isLegacyVault(old));
  await assert.rejects(readLegacyCredential(old, "wrong-fixture"));
  const current = await sealCredential(await readLegacyCredential(old, "old-fixture"), "a");
  assert.equal(await readCredential(current, "a"), "fictional-fixture");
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
  assert.deepEqual(computeCompositeScores([
    { bossDamage: 1, coin: 0 }, { bossDamage: 0, coin: 4500 },
  ]).map(s => s.score), [null, null]);
  assert.equal(computeCompositeScores([{ bossDamage: 10, coin: 1 }])[0].score, 1);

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

test("通关用时跳过失败和中途退出，只与最近一次同图同难度的有效通关比较", () => {
  const current: Match = { ...first, roomId: "current", mapId: 24, subModeType: 5, durationSec: 450, result: "WIN" };
  const previous = (roomId: string, secondsAgo: number, changes: Partial<Match>): Match => ({
    ...current, roomId, eventTimeUnix: current.eventTimeUnix - secondsAgo, ...changes,
  });
  const loss = previous("loss", 600, { result: "LOSS", durationSec: 169 });
  const quit = previous("quit", 900, { finished: false, result: "UNFINISHED", durationSec: 90 });
  const ignored = [
    current, loss, quit,
    previous("zero", 1200, { durationSec: 0 }),
    previous("different-map", 1800, { mapId: 14 }),
    previous("different-difficulty", 2400, { subModeType: 4 }),
    previous("later", -600, {}),
  ];
  assert.equal(findPreviousSameRun(ignored, current), null);
  const win = previous("win", 3000, { durationSec: 480 });
  const history = [previous("older", 4200, { durationSec: 400 }), ...ignored, win];
  assert.equal(findPreviousSameRun(history, current), win);
  assert.equal(findPreviousSameRun(history, loss), null);
  assert.equal(findPreviousSameRun(history, quit), null);
  assert.equal(findPreviousSameRun(history, { ...current, durationSec: 0 }), null);
  assert.equal(findPreviousSameRun([{ ...win, subModeType: 6 }], { ...current, subModeType: 7 }), null);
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

test("已知地图按 mapId 归一化模式，导入、合并和本地读取均自动纠正大都会×灵笼误归类", () => {
  const wrongLingLong: Match = { ...first, roomId: "ll-wrong", mapId: 24, mode: "TIME_HUNT" };
  const unknownMap: Match = { ...first, roomId: "unknown-map", mapId: 999, mode: "TIME_HUNT" };

  assert.equal(resolveMatchMode(24, "TIME_HUNT"), "HUNT");
  assert.equal(resolveMatchMode(999, "TIME_HUNT"), "TIME_HUNT");
  assert.equal(normalizeMatchMode(wrongLingLong).mode, "HUNT");
  assert.equal(normalizeMatchMode(unknownMap).mode, "TIME_HUNT");

  const [imported] = parseMatches(JSON.stringify([wrongLingLong]));
  assert.equal(imported.mode, "HUNT");

  const merged = mergeMatches([wrongLingLong], [{ ...wrongLingLong, roomId: "ll-incoming", detail: null }]);
  assert.equal(merged.every(m => m.mode === "HUNT"), true);

  const saved = { ...account("p1", "测试", "QQ 区"), matches: [wrongLingLong, unknownMap] };
  const healed = normalizeAccountMatches(saved);
  assert.equal(healed.matches[0].mode, "HUNT");
  assert.equal(healed.matches[1].mode, "TIME_HUNT");
  assert.equal(normalizeAccountMatches(healed), healed);
});
