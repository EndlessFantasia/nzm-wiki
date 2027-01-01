import assert from "node:assert/strict";
import test from "node:test";
import {
  getSiteNavSections,
  resolveSiteNavigation,
  SITE_NAV_FEATURED_ITEMS,
  SITE_NAV_FOOTER_ITEM,
  SITE_NAV_PANELS,
  SITE_NAV_SECTIONS,
} from "./site-navigation";
import { currentReleasePage, getActivePreview } from "./content-preview";

const preview = getActivePreview();

function active(pathname: string, hash = "") {
  return resolveSiteNavigation({ pathname, hash })?.activeItemId ?? null;
}

test("站点导航配置保持预期分组和顺序", () => {
  assert.deepEqual(
    SITE_NAV_FEATURED_ITEMS.map((item) => item.label),
    [currentReleasePage?.label, preview?.label].filter(Boolean),
  );
  assert.deepEqual(
    getSiteNavSections(false).map((section) => ({
      label: section.label,
      items: section.items.map((item) => item.label),
    })),
    [
      { label: "图鉴", items: ["武器图鉴", "插件图鉴", "敌人图鉴", "外观与收藏"] },
      { label: "玩法", items: ["塔防图鉴", "超限图鉴", "原点图鉴", "更多玩法"] },
      { label: "攻略资料", items: ["游戏乘区", "赛季天赋", "搭配攻略", "攻略文章"] },
      { label: "工具", items: ["战绩面板"] },
    ],
  );
  assert.deepEqual(
    SITE_NAV_PANELS.find((panel) => panel.id === "collections")?.items.map((item) => item.label),
    ["角色图鉴", "涂装图鉴", "掉落物图鉴"],
  );
  assert.equal(SITE_NAV_FOOTER_ITEM.label, "致谢");
});

test("秘境图鉴在原点之后，灯塔和生存战与其他独立玩法共用更多玩法", () => {
  for (const s5 of [false, true]) {
    const modes = getSiteNavSections(s5).find((section) => section.id === "gameplay")!.items;
    assert.deepEqual(modes.map((item) => item.label), [
      "塔防图鉴", "超限图鉴", "原点图鉴", ...(s5 ? ["秘境图鉴"] : []), "更多玩法",
    ]);
    const more = modes.find((item) => item.id === "more-games");
    assert.ok(more && "items" in more);
    assert.deepEqual(more.items.map((item) => item.label), [
      "灯塔保卫战", "生存战图鉴", "猎场竞速", "时空追猎", ...(s5 ? ["怪物远征", "猎场速刷", "变异追击"] : []),
    ]);
    if (!s5) continue;
    const realm = modes.find((item) => item.id === "realm");
    assert.ok(realm && "items" in realm);
    assert.deepEqual(realm.items.map((item) => item.heading).filter(Boolean), ["装备养成", "副本玩法", "获取与交易"]);
    assert.deepEqual(realm.items.map((item) => item.label), [
      "模组图鉴", "秘境插件", "随机属性", "终局天赋",
      "试炼远征", "深渊秘境", "异相造物", "破盾与力场", "秘境掉落", "交易行",
    ]);
  }
  const hasRealm = SITE_NAV_PANELS.some((panel) => panel.id === "realm");
  assert.equal(active("/secret-realm/modules/123"), hasRealm ? "realm-modules" : null);
  assert.equal(active("/secret-realm/perks/123"), hasRealm ? "realm-perks" : null);
  assert.equal(active("/secret-realm/drops"), hasRealm ? "realm-drops" : null);
  assert.equal(active("/hunting-rush"), hasRealm ? "hunting-rush" : null);
});

test("高频入口不需要开右栏，低频详情能在所属栏目定位", () => {
  for (const path of ["/weapons", "/perks", "/enemies", "/bosses", "/tower-defense", "/overlimit", "/origin"]) {
    const resolved = resolveSiteNavigation({ pathname: path });
    assert.ok(resolved, path);
    assert.equal(resolved.panelId, undefined, path);
  }
  for (const path of ["/characters", "/weapons/skins", "/traps/skins", "/drops"]) {
    assert.equal(resolveSiteNavigation({ pathname: path })?.panelId, "collections", path);
  }
  for (const path of ["/lighthouse/1317131001", "/survival", "/hunting-speedrun", "/time-hunt", "/cards/blademaster"]) {
    assert.equal(resolveSiteNavigation({ pathname: path })?.panelId, "more-games", path);
  }
});

test("各入口只出现一次，直达后能定位栏目和当前页", () => {
  const ids = new Set<string>();
  const entries = [
    ...SITE_NAV_FEATURED_ITEMS,
    ...SITE_NAV_SECTIONS.flatMap((section) =>
      section.items.flatMap((item) => "items" in item ? item.items : [item]),
    ),
    SITE_NAV_FOOTER_ITEM,
  ];
  for (const item of entries) {
    assert.ok(!ids.has(item.id), item.id);
    ids.add(item.id);
    const location = new URL(item.href, "https://nzm-wiki.com");
    const resolved = resolveSiteNavigation(location);
    assert.equal(resolved?.activeItemId, item.id, item.href);
    assert.equal(resolved?.itemLabel, item.label, item.href);
    const panel = SITE_NAV_PANELS.find((entry) => entry.items.includes(item));
    assert.equal(resolved?.panelId, panel?.id, item.href);
    if (panel) assert.equal(resolved?.sectionLabel, panel.label);
  }
});

test("前瞻入口只在登记预览时出现并高亮", () => {
  assert.equal(active("/preview"), preview ? "preview" : null);
  assert.equal(active("/s4-5"), currentReleasePage ? "release" : null);
  assert.equal(active("/perks/preview"), "perks");
});

test("首页和普通图鉴路由解析到正确入口", () => {
  assert.equal(resolveSiteNavigation({ pathname: "/" })?.itemLabel, "首页");
  assert.equal(active("/weapons"), "weapons");
  assert.equal(active("/weapons/example"), "weapons");
  assert.equal(active("/characters"), "characters");
  assert.equal(active("/weapons/skins/"), "skins");
  assert.equal(active("/traps/skins/"), "skins");
  assert.equal(active("/traps/电击"), "tower-defense");
  assert.equal(active("/drops"), "drops");
  assert.equal(active("/perks/example/detail"), "perks");
  assert.equal(active("/bosses/example"), "enemies");
  assert.equal(active("/enemies"), "enemies");
  assert.equal(active("/enemies/td"), "enemies");
  assert.equal(active("/enemies/lc/monsters"), "enemies");
  assert.equal(active("/enemies/lc/example"), "enemies");
  assert.equal(active("/overlimit/example"), "overlimit");
  assert.equal(active("/origin"), "origin");
  assert.equal(active("/origin/example"), "origin");
  assert.equal(active("/survival"), "survival");
  assert.equal(active("/posts/hunting-speedrun"), "hunting-speedrun");
  assert.equal(active("/cards/blademaster/", "#multiplier-provider"), "hunting-speedrun");
  assert.equal(active("/hunting-speedrun", "#props"), "hunting-speedrun");
  assert.equal(active("/time-hunt/", "#treasure-2051"), "time-hunt");
  assert.deepEqual(resolveSiteNavigation({ pathname: "/records" }), {
    activeItemId: "records",
    sectionLabel: "工具",
    itemLabel: "战绩面板",
  });
  assert.deepEqual(resolveSiteNavigation({ pathname: "/records/", hash: "#history" }), {
    activeItemId: "records",
    sectionLabel: "战绩面板",
    itemLabel: "历史战绩",
  });
  assert.deepEqual(resolveSiteNavigation({ pathname: "/records", hash: "#day/2026-12-19" }), {
    activeItemId: "records",
    sectionLabel: "战绩面板",
    itemLabel: "每日简报",
  });
  assert.deepEqual(resolveSiteNavigation({ pathname: "/records", hash: "#drops" }), {
    activeItemId: "records",
    sectionLabel: "战绩面板",
    itemLabel: "掉落记录",
  });
  assert.deepEqual(resolveSiteNavigation({ pathname: "/records", hash: "#activities" }), {
    activeItemId: "records",
    sectionLabel: "战绩面板",
    itemLabel: "活动日历",
  });
  assert.equal(active("/credits/"), "credits");
});

test("塔防图鉴承载陷阱、科技、对比和敌人，塔防武器仍归武器图鉴", () => {
  assert.equal(active("/tower-defense"), "tower-defense");
  assert.equal(active("/tower-defense/tech"), "tower-defense");
  assert.equal(active("/tower-defense/compare"), "tower-defense");
  assert.equal(active("/tower-defense/", "#traps"), "tower-defense");
  assert.equal(active("/tower-defense/", "#enemies"), "tower-defense");
  assert.equal(active("/weapons/td/example"), "weapons");
  assert.equal(active("/traps/example"), "tower-defense");
  assert.equal(active("/enemies/td/example"), "tower-defense");
  assert.equal(resolveSiteNavigation(new URL("https://nzm-wiki.com/weapons?mode=td"))?.activeItemId, "weapons");
});

test("攻略模块通过路径和 hash 解析", () => {
  assert.equal(active("/multiplier"), "multiplier");
  assert.equal(active("/season-talents"), "season-talents");
  assert.equal(active("/builds"), "builds");
  assert.equal(active("/builds/example"), "builds");
  assert.equal(active("/posts"), "articles");
  assert.equal(active("/guides"), "multiplier");
  assert.equal(active("/guides", "#multiplier"), "multiplier");
  assert.equal(active("/guides", "#season-talents"), "season-talents");
  assert.equal(active("/guides/season-talents/s3/zero"), "season-talents");
  assert.equal(active("/guides", "#archive"), "articles");
  assert.equal(active("/posts/example"), "articles");
});

test("未归类的遗留页面不强行高亮", () => {
  assert.equal(resolveSiteNavigation({ pathname: "/damage" }), null);
  assert.equal(resolveSiteNavigation({ pathname: "/cards" }), null);
});
