import { currentReleasePage, getActivePreview } from "@/lib/content-preview";

export type SiteNavItemId =
  | "preview"
  | "release"
  | "weapons"
  | "perks"
  | "enemies"
  | "tower-defense"
  | "overlimit"
  | "origin"
  | "lighthouse"
  | "survival"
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
}

export interface SiteNavSection {
  id: "catalogs" | "gameplay" | "guides" | "tools";
  label: string;
  items: readonly SiteNavItem[];
}

export interface SiteNavigationLocation {
  pathname: string;
  hash?: string;
}

export interface ResolvedSiteNavigation {
  activeItemId: SiteNavItemId | null;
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

export const SITE_NAV_SECTIONS: readonly SiteNavSection[] = [
  {
    id: "catalogs",
    label: "图鉴",
    items: [
      { id: "weapons", label: "武器图鉴", href: "/weapons" },
      { id: "perks", label: "插件图鉴", href: "/perks" },
      { id: "enemies", label: "敌人图鉴", href: "/bosses" },
    ],
  },
  {
    id: "gameplay",
    label: "玩法",
    items: [
      {
        id: "tower-defense",
        label: "塔防图鉴",
        href: "/tower-defense",
      },
      { id: "overlimit", label: "超限图鉴", href: "/overlimit" },
      { id: "origin", label: "原点图鉴", href: "/origin" },
      { id: "lighthouse", label: "灯塔保卫战", href: "/lighthouse" },
      { id: "survival", label: "生存战图鉴", href: "/survival" },
    ],
  },
  {
    id: "guides",
    label: "攻略资料",
    items: [
      {
        id: "multiplier",
        label: "游戏乘区",
        href: "/multiplier",
      },
      {
        id: "season-talents",
        label: "赛季天赋",
        href: "/season-talents",
      },
      {
        id: "builds",
        label: "搭配攻略",
        href: "/builds",
      },
      {
        id: "articles",
        label: "攻略文章",
        href: "/posts",
      },
    ],
  },
  {
    id: "tools",
    label: "工具",
    items: [{ id: "records", label: "战绩面板", href: "/records" }],
  },
];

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

export const SITE_NAV_FOOTER_ITEM: SiteNavItem = {
  id: "credits",
  label: "致谢",
  href: "/credits",
};

function normalizePathname(pathname: string): string {
  if (pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "");
}

function isPath(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

function resolveItem(id: SiteNavItemId): ResolvedSiteNavigation {
  const featured = SITE_NAV_FEATURED_ITEMS.find((candidate) => candidate.id === id);
  if (featured) {
    return {
      activeItemId: id,
      sectionLabel: null,
      itemLabel: featured.label,
    };
  }

  const section = SITE_NAV_SECTIONS.find((candidate) =>
    candidate.items.some((item) => item.id === id),
  );
  const item =
    section?.items.find((candidate) => candidate.id === id) ??
    (SITE_NAV_FOOTER_ITEM.id === id ? SITE_NAV_FOOTER_ITEM : null);

  if (!item) {
    throw new Error(`Unknown site navigation item: ${id}`);
  }

  return {
    activeItemId: id,
    sectionLabel: section?.label ?? null,
    itemLabel: item.label,
  };
}

export function resolveSiteNavigation({
  pathname,
  hash = "",
}: SiteNavigationLocation): ResolvedSiteNavigation | null {
  const normalizedPathname = normalizePathname(pathname);
  const normalizedHash = hash.replace(/^#/, "");

  if (normalizedPathname === "/") {
    return { activeItemId: null, sectionLabel: null, itemLabel: "首页" };
  }

  if (
    isPath(normalizedPathname, "/tower-defense") ||
    isPath(normalizedPathname, "/weapons/td") ||
    isPath(normalizedPathname, "/traps") ||
    isPath(normalizedPathname, "/enemies/td")
  ) {
    return resolveItem("tower-defense");
  }

  if (
    normalizedPathname === "/season-talents" ||
    isPath(normalizedPathname, "/guides/season-talents") ||
    (normalizedPathname === "/guides" && normalizedHash === "season-talents")
  ) {
    return resolveItem("season-talents");
  }

  if (isPath(normalizedPathname, "/builds")) {
    return resolveItem("builds");
  }

  if (
    isPath(normalizedPathname, "/posts") ||
    (normalizedPathname === "/guides" && normalizedHash === "archive")
  ) {
    return resolveItem("articles");
  }

  if (normalizedPathname === "/multiplier") {
    return resolveItem("multiplier");
  }

  if (normalizedPathname === "/guides") {
    return resolveItem("multiplier");
  }

  if (isPath(normalizedPathname, "/weapons")) {
    return resolveItem("weapons");
  }

  if (isPath(normalizedPathname, "/perks")) {
    return resolveItem("perks");
  }

  if (
    isPath(normalizedPathname, "/bosses") ||
    isPath(normalizedPathname, "/enemies")
  ) {
    return resolveItem("enemies");
  }

  if (isPath(normalizedPathname, "/overlimit")) {
    return resolveItem("overlimit");
  }

  if (isPath(normalizedPathname, "/origin")) {
    return resolveItem("origin");
  }

  if (isPath(normalizedPathname, "/survival")) {
    return resolveItem("survival");
  }
  if (isPath(normalizedPathname, "/records")) {
    const subviewKey = normalizedHash.startsWith("day/") ? "day" : normalizedHash;
    const subviewLabel = RECORDS_SUBVIEW_LABELS[subviewKey];
    if (subviewLabel) {
      return {
        activeItemId: "records",
        sectionLabel: "战绩面板",
        itemLabel: subviewLabel,
      };
    }
    return resolveItem("records");
  }

  if (isPath(normalizedPathname, "/lighthouse")) {
    return resolveItem("lighthouse");
  }

  if (currentReleasePage && normalizedPathname === currentReleasePage.href) return resolveItem("release");
  if (activePreview && normalizedPathname === "/preview") {
    return resolveItem("preview");
  }

  if (normalizedPathname === "/credits") {
    return resolveItem("credits");
  }

  return null;
}
