import assert from "node:assert/strict";
import test from "node:test";
import {
  activityPeriodText, activityStatus, chestRefillSecondsLeft, filterUncompletedSections,
  formatCountdown, goldenDropStageLabel, isMapCompleted, lastWeekSundayDateKey,
  mergeLocalDrops, parseCalendar, percentDecode, safeHttpsUrl, soonestActivities,
  upcomingActivities, type MapDropItem,
} from "./extras";
import { buildSeasonMapDistribution } from "./model";

test("percentDecode 解码 1~2 层编码并容错非法百分号，safeHttpsUrl 仅放行 https 链接", () => {
  assert.equal(percentDecode("%E9%80%86%E8%A1%8C%E8%80%85"), "逆行者");
  assert.equal(percentDecode("http%253A%252F%252Fthirdqq.qlogo.cn%252Fa.jpg"), "http://thirdqq.qlogo.cn/a.jpg");
  assert.equal(percentDecode("100%正常"), "100%正常");
  assert.equal(safeHttpsUrl("http://thirdqq.qlogo.cn/a.jpg"), "https://thirdqq.qlogo.cn/a.jpg");
  assert.equal(safeHttpsUrl("javascript:alert(1)"), "");
  assert.equal(safeHttpsUrl("data:image/png;base64,abc"), "");
});

test("每日首胜宝箱倒计时按北京时间 05:00 计算，上周日日期键格式正确", () => {
  const beforeFive = Date.parse("2026-12-19T04:30:00+08:00") / 1000;
  assert.equal(chestRefillSecondsLeft(beforeFive), 1800);
  assert.equal(formatCountdown(1800), "00:30:00");

  const afterFive = Date.parse("2026-12-19T06:00:00+08:00") / 1000;
  assert.equal(chestRefillSecondsLeft(afterFive), 23 * 3600);
  assert.equal(formatCountdown(23 * 3600), "23:00:00");

  // 2026-12-19 是周六，上周日为 2026-12-13
  assert.equal(lastWeekSundayDateKey(afterFive), "20261213");
});

test("活动日历解析官方 rilipeizhi、字符串包 JSON 与宽松兜底，正确筛选和按截止时间排序", () => {
  const now = Date.parse("2026-12-19T12:00:00+08:00") / 1000;
  const official = JSON.stringify({
    rilipeizhi: {
      data: [
        { title: "已结束活动", extParam: "2026.11.01-2026.11.10", desc: "旧" },
        { title: "跨年活动", extParam: "2026.12.25-2027.01.05", desc: "预告" },
        { title: "灵笼联动", extParam: "2026.12.10-2026.12.22", desc: "进行中" },
      ],
    },
  });
  const parsed = parseCalendar(official, now);
  assert.equal(parsed.length, 3);
  const active = upcomingActivities(parsed, now);
  assert.deepEqual(active.map(e => e.title), ["灵笼联动", "跨年活动"]);
  assert.equal(activityStatus(active[0], now), "ongoing");
  assert.equal(activityStatus(active[1], now), "upcoming");
  assert.equal(activityPeriodText(active[0]), "12-10 ~ 12-22");
  assert.deepEqual(soonestActivities(active, 1).map(e => e.title), ["灵笼联动"]);

  const loose = parseCalendar({ items: [{ name: "兜底活动", startTime: "2026-12-18 00:00:00", endTime: "2026-12-28 00:00:00" }] }, now);
  assert.equal(loose.length, 1);
  assert.equal(loose[0].title, "兜底活动");
});

test("地图隐藏收集品补全 4 件挂件/联动掉落、去重判重，并正确执行地图毕业筛选", () => {
  const base: Record<string, MapDropItem[]> = {
    "19": [{ id: 1, mapId: 19, itemId: "a", name: "绯樱刃", quality: 4, icon: "", sort: 1, owned: true }],
    "17": [{ id: 2, mapId: 17, itemId: "b", name: "白蚁背包·幻巢", quality: 4, icon: "", sort: 1, owned: true }],
  };
  const merged = mergeLocalDrops(
    base,
    [
      { name: "AI精灵•晶耀", icon: "http://cdn.example.com/jy.png", pic: "http://cdn.example.com/other.png", owned: false },
      { name: "原初异变", icon: "", pic: "https://cdn.example.com/yc.png", owned: true },
    ],
    {},
    true,
  );
  // 19 补齐 AI精灵-晶耀 到首位，icon 优先于 pic 且升 https
  assert.equal(merged["19"].length, 2);
  assert.equal(merged["19"][0].name, "AI精灵-晶耀");
  assert.equal(merged["19"][0].icon, "https://cdn.example.com/jy.png");
  assert.equal(merged["19"][0].owned, false);
  // 17 已有同名（间隔号不同），不重复补
  assert.equal(merged["17"].length, 1);
  // 24（大都会×灵笼）即使官方 map.item.list 缺失也按挂件图鉴建出原初异变
  assert.equal(merged["24"].length, 1);
  assert.equal(merged["24"][0].owned, true);
  assert.equal(isMapCompleted(merged, 24), true);
  assert.equal(isMapCompleted(merged, 19), false);
  assert.equal(isMapCompleted(merged, 20), null);

  // 毕业筛选：24（S4）与 17（S1）已毕业应隐藏，未知图（20/22/16）保留
  const dist = buildSeasonMapDistribution("HUNT", [], ["S4", "S1"]);
  const filtered = filterUncompletedSections(dist.sections, merged);
  assert.deepEqual(filtered[0].entries.map(e => e.mapId), [20, 22]);
  assert.deepEqual(filtered[1].entries.map(e => e.mapId), [16]);

  assert.equal(goldenDropStageLabel({ dungeonName: "大都会×灵笼", subModeType: "折磨I" }), "大都会×灵笼 · 折磨I");
  assert.equal(goldenDropStageLabel({ dungeonName: "大都会×灵笼", subModeType: "" }), "大都会×灵笼");
});
