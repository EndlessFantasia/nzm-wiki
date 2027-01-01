import contentVersion from "@/config/content-version.json";
import { currentReleasePage, getActivePreview } from "@/lib/content-preview";
import { getAssetPath } from "@/lib/path";
import { revealLocatedTarget } from "@/lib/locate-target";

export type SiteNavItemId =
  | "preview"
  | "release"
  | "weapons"
  | "characters"
  | "skins"
  | "drops"
  | "perks"
  | "enemies"
  | "tower-defense"
  | "overlimit"
  | "origin"
  | (typeof realmItems)[number]["id"]
  | "lighthouse"
  | "survival"
  | "hunting-speedrun"
  | "time-hunt"
  | "monster-dispatch"
  | "hunting-rush"
  | "bio-chase"
  | "records"
  | "season-talents"
  | "builds"
  | "multiplier"
  | "articles"
  | "credits";

export interface SiteNavItem {
  id: SiteNavItemId;
  label: string;
  href: string;
  /** 详情页沿用列表入口，精确匹配的其他入口优先。 */
  hasDetails?: boolean;
  /** 右栏的分组标题，不增加一层折叠。 */
  heading?: string;
}

export interface SiteNavPanel {
  id: "collections" | "realm" | "more-games";
  label: string;
  items: readonly SiteNavItem[];
}

export interface SiteNavSection {
  id: "catalogs" | "gameplay" | "guides" | "tools";
  label: string;
  items: readonly (SiteNavItem | SiteNavPanel)[];
}

export interface SiteNavigationLocation {
  pathname: string;
  hash?: string;
}

export interface ResolvedSiteNavigation {
  activeItemId: SiteNavItemId | null;
  panelId?: SiteNavPanel["id"];
  sectionLabel: string | null;
  itemLabel: string;
}

const SITE_NAVIGATION_CHANGE_EVENT = "nzm-wiki:site-navigation-change";

export function notifySiteNavigation() {
  window.dispatchEvent(new Event(SITE_NAVIGATION_CHANGE_EVENT));
}

// pushState 不会触发 hashchange；页内标签和侧栏都通过这里同步。
export function setSiteNavigationHash(hash: string) {
  if (window.location.hash === hash) return;
  window.history.pushState(window.history.state, "", hash);
  notifySiteNavigation();
}

// Next 的同页跳转不触发 hashchange。搜索和侧栏从筛选结果跳转时也要清除旧查询。
export function navigateCurrentMode(href: string) {
  if (!/^\/(hunting-speedrun|time-hunt)(#|$)/.test(href)) return false;
  const target = new URL(getAssetPath(href), window.location.origin);
  if (normalizePathname(target.pathname) !== normalizePathname(window.location.pathname)) return false;
  if (target.href !== window.location.href) {
    window.history.pushState(window.history.state, "", target);
    notifySiteNavigation();
  } else if (target.hash.includes("-")) {
    revealLocatedTarget(target.hash.slice(1));
  }
  if (!target.hash.includes("-")) window.scrollTo({ top: 0 });
  return true;
}

export function subscribeSiteNavigation(sync: () => void) {
  window.addEventListener("hashchange", sync);
  window.addEventListener("popstate", sync);
  window.addEventListener(SITE_NAVIGATION_CHANGE_EVENT, sync);
  return () => {
    window.removeEventListener("hashchange", sync);
    window.removeEventListener("popstate", sync);
    window.removeEventListener(SITE_NAVIGATION_CHANGE_EVENT, sync);
  };
}

const activePreview = getActivePreview();

export const SITE_NAV_FEATURED_ITEMS: readonly SiteNavItem[] = [
  ...(currentReleasePage
    ? [{ id: "release" as const, label: currentReleasePage.label, href: currentReleasePage.href }]
    : []),
  ...(activePreview
    ? [{ id: "preview" as const, label: activePreview.label, href: "/preview" }]
    : []),
];

const realmItems = [
  { id: "realm-modules", label: "模组图鉴", href: "/secret-realm", heading: "装备养成" },
  { id: "realm-perks", label: "秘境插件", href: "/secret-realm/perks", hasDetails: true },
  { id: "realm-attributes", label: "随机属性", href: "/secret-realm/attributes" },
  { id: "realm-talents", label: "终局天赋", href: "/secret-realm/talents" },
  { id: "realm-expedition", label: "试炼远征", href: "/secret-realm/expedition", heading: "副本玩法" },
  { id: "realm-rift", label: "深渊秘境", href: "/secret-realm/rift" },
  { id: "realm-miracle", label: "异相造物", href: "/secret-realm/miracle" },
  { id: "realm-combat", label: "破盾与力场", href: "/secret-realm/combat" },
  { id: "realm-drops", label: "秘境掉落", href: "/secret-realm/drops", heading: "获取与交易" },
  { id: "realm-trading", label: "交易行", href: "/secret-realm/trading" },
] as const;

const realmPanel: SiteNavPanel = { id: "realm", label: "秘境图鉴", items: realmItems };
const s5Modes: readonly SiteNavItem[] = [
  { id: "monster-dispatch", label: "怪物远征", href: "/monster-dispatch", hasDetails: true },
  { id: "hunting-rush", label: "猎场速刷", href: "/hunting-rush", hasDetails: true },
  { id: "bio-chase", label: "变异追击", href: "/bio-chase", hasDetails: true },
];

export function getSiteNavSections(includeS5: boolean): readonly SiteNavSection[] {
  return [
    {
      id: "catalogs",
      label: "图鉴",
      items: [
        { id: "weapons", label: "武器图鉴", href: "/weapons", hasDetails: true },
        { id: "perks", label: "插件图鉴", href: "/perks", hasDetails: true },
        { id: "enemies", label: "敌人图鉴", href: "/enemies", hasDetails: true },
        {
          id: "collections",
          label: "外观与收藏",
          items: [
            { id: "characters", label: "角色图鉴", href: "/characters" },
            { id: "skins", label: "涂装图鉴", href: "/weapons/skins" },
            { id: "drops", label: "掉落物图鉴", href: "/drops" },
          ],
        },
      ],
    },
    {
      id: "gameplay",
      label: "玩法",
      items: [
        { id: "tower-defense", label: "塔防图鉴", href: "/tower-defense", hasDetails: true },
        { id: "overlimit", label: "超限图鉴", href: "/overlimit", hasDetails: true },
        { id: "origin", label: "原点图鉴", href: "/origin", hasDetails: true },
        ...(includeS5 ? [realmPanel] : []),
        {
          id: "more-games",
          label: "更多玩法",
          items: [
            { id: "lighthouse", label: "灯塔保卫战", href: "/lighthouse", hasDetails: true },
            { id: "survival", label: "生存战图鉴", href: "/survival", hasDetails: true },
            { id: "hunting-speedrun", label: "猎场竞速", href: "/hunting-speedrun" },
            { id: "time-hunt", label: "时空追猎", href: "/time-hunt" },
            ...(includeS5 ? s5Modes : []),
          ],
        },
      ],
    },
    {
      id: "guides",
      label: "攻略资料",
      items: [
        { id: "multiplier", label: "游戏乘区", href: "/multiplier" },
        { id: "season-talents", label: "赛季天赋", href: "/season-talents" },
        { id: "builds", label: "搭配攻略", href: "/builds", hasDetails: true },
        { id: "articles", label: "攻略文章", href: "/posts", hasDetails: true },
      ],
    },
    {
      id: "tools",
      label: "工具",
      items: [{ id: "records", label: "战绩面板", href: "/records" }],
    },
  ];
}

export const SITE_NAV_SECTIONS = getSiteNavSections(
  contentVersion.season === "s5" || activePreview?.season === "s5",
);

export const SITE_NAV_FOOTER_ITEM: SiteNavItem = { id: "credits", label: "致谢", href: "/credits" };

export const SITE_NAV_PANELS = SITE_NAV_SECTIONS.flatMap((section) =>
  section.items.filter((item): item is SiteNavPanel => "items" in item),
);

const RECORDS_SUBVIEW_LABELS: Record<string, string> = {
  history: "历史战绩",
  maps: "地图分布",
  drops: "掉落记录",
  activities: "活动日历",
  day: "每日简报",
  plan: "配装计划",
  week: "战绩周报",
  accounts: "账号与凭证",
  data: "导入与导出",
  settings: "设置",
  theme: "外观设置",
  welcome: "使用指南",
  about: "关于",
};

function normalizePathname(pathname: string): string {
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "");
}

function isPath(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

// 面包屑、所在分栏和选中项共用菜单定义，面板按钮本身不占用页面路由。
const routes: { item: SiteNavItem; navigation: ResolvedSiteNavigation }[] = [];

function registerItem(item: SiteNavItem, sectionLabel: string | null, panel?: SiteNavPanel) {
  routes.push({
    item,
    navigation: {
      activeItemId: item.id,
      sectionLabel,
      itemLabel: item.label,
      ...(panel && { panelId: panel.id }),
    },
  });
}

for (const item of SITE_NAV_FEATURED_ITEMS) registerItem(item, null);
for (const section of SITE_NAV_SECTIONS) {
  for (const item of section.items) {
    if ("items" in item) {
      for (const link of item.items) registerItem(link, item.label, item);
    } else {
      registerItem(item, section.label);
    }
  }
}
registerItem(SITE_NAV_FOOTER_ITEM, null);

function resolveItem(id: SiteNavItemId): ResolvedSiteNavigation {
  const entry = routes.find(({ item }) => item.id === id);
  if (!entry) throw new Error(`Unknown site navigation item: ${id}`);
  return entry.navigation;
}

export function resolveSiteNavigation({
  pathname,
  hash = "",
}: SiteNavigationLocation): ResolvedSiteNavigation | null {
  const path = normalizePathname(pathname);
  const tab = hash.replace(/^#/, "");

  if (path === "/") {
    return { activeItemId: null, sectionLabel: null, itemLabel: "首页" };
  }

  // 只有跨目录的入口、页内标签和旧地址需要额外映射。
  if (path === "/posts/hunting-speedrun" || path.startsWith("/cards/")) return resolveItem("hunting-speedrun");
  if (path === "/traps/skins") return resolveItem("skins");
  if (isPath(path, "/traps") || path.startsWith("/enemies/td/")) return resolveItem("tower-defense");
  if (isPath(path, "/bosses") || isPath(path, "/enemies")) return resolveItem("enemies");

  if (isPath(path, "/guides/season-talents")) return resolveItem("season-talents");
  if (path === "/guides") {
    if (tab === "season-talents") return resolveItem("season-talents");
    return resolveItem(tab === "archive" ? "articles" : "multiplier");
  }

  if (isPath(path, "/records")) {
    const subview = RECORDS_SUBVIEW_LABELS[tab.startsWith("day/") ? "day" : tab];
    const records = resolveItem("records");
    return subview
      ? { ...records, sectionLabel: records.itemLabel, itemLabel: subview }
      : records;
  }

  const root = isPath(path, "/secret-realm/modules") ? "/secret-realm" : path;
  const route = routes.find(({ item }) => item.href === root)
    ?? routes.find(({ item }) => item.hasDetails && isPath(path, item.href));
  return route?.navigation ?? null;
}
