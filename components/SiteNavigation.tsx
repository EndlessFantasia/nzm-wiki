"use client";

import Link from "next/link";
import { Fragment, useEffect, useId, useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import { useBossDifficulty } from "@/components/BossDifficultyProvider";
import {
  SITE_NAV_FEATURED_ITEMS,
  SITE_NAV_FOOTER_ITEM,
  SITE_NAV_PANELS,
  SITE_NAV_SECTIONS,
  navigateCurrentMode,
  type ResolvedSiteNavigation,
  type SiteNavItem,
  type SiteNavPanel,
} from "@/lib/site-navigation";

const focusStyle = "focus-visible:outline-none focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4";
const rowStyle = `relative flex touch-manipulation items-center text-sm motion-safe:transition-colors ${focusStyle}`;
const inactiveStyle = "text-foreground-secondary hover:bg-surface-3/65 hover:text-foreground-strong";
const headingStyle = "mb-1 px-3 text-xs font-semibold text-foreground-subtle";

function moveInColumn(event: KeyboardEvent<HTMLElement>) {
  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  const links = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a, button"));
  const index = links.indexOf(event.target as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === "Home" ? 0
    : event.key === "End" ? links.length - 1
    : (index + (event.key === "ArrowUp" ? -1 : 1) + links.length) % links.length;
  links[next].focus();
}

export function SiteNavigation({
  navigation,
  onCloseDrawer,
}: {
  navigation: ResolvedSiteNavigation | null;
  onCloseDrawer?: () => void;
}) {
  const { withDifficulty } = useBossDifficulty();
  const inDrawer = Boolean(onCloseDrawer);
  const pairedVersions = SITE_NAV_FEATURED_ITEMS.length > 1;
  const panelId = useId();
  const [expanded, setExpanded] = useState<SiteNavPanel["id"] | null>(navigation?.panelId ?? null);
  const panel = SITE_NAV_PANELS.find((item) => item.id === expanded);
  const row = `${rowStyle} ${inDrawer ? "min-h-11" : "min-h-(--site-nav-row)"}`;

  // 直达子页或换页后，焦点可能留在 body。弹窗和输入框自行处理 Escape。
  useEffect(() => {
    if (!panel || inDrawer) return;
    function onEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && event.target === document.body && !event.defaultPrevented) {
        setExpanded(null);
      }
    }
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [panel, inDrawer]);

  function renderLink(item: SiteNavItem, featured = false) {
    const active = navigation?.activeItemId === item.id;
    const paired = featured && pairedVersions;
    const href = item.id === "enemies" ? withDifficulty(item.href) : item.href;
    return (
      <Link
        key={item.id}
        href={href}
        aria-current={active ? "page" : undefined}
        onNavigate={event => {
          if (active && navigateCurrentMode(href)) event.preventDefault();
          if (active && !navigation.panelId) setExpanded(null);
          onCloseDrawer?.();
        }}
        className={`${row} rounded-control ${paired ? "whitespace-nowrap px-1" : featured ? "pl-4 pr-3" : "pl-7 pr-3"} ${active ? "bg-surface-3 text-foreground-strong" : inactiveStyle}`}
      >
        {active && !paired && <span aria-hidden="true" className="absolute left-2 h-5 w-0.5 rounded-full bg-accent" />}
        {item.label}
      </Link>
    );
  }

  function renderPanelLinks(group: SiteNavPanel) {
    return group.items.map((item, index) => (
      <Fragment key={item.id}>
        {item.heading && (
          <h3 className={`${headingStyle} ${index > 0 ? "pt-3" : ""}`}>{item.heading}</h3>
        )}
        {renderLink(item)}
      </Fragment>
    ));
  }

  function enterPanel(id: SiteNavPanel["id"]) {
    setExpanded(id);
    requestAnimationFrame(() => {
      const links = document.getElementById(panelId);
      const target = links?.querySelector("a[aria-current]") ?? links?.querySelector("a");
      if (target instanceof HTMLAnchorElement) target.focus({ preventScroll: !inDrawer });
    });
  }

  function renderPanel(item: SiteNavPanel) {
    const open = expanded === item.id;
    const current = navigation?.panelId === item.id;
    return (
      <div key={item.id}>
        <button
          type="button"
          data-nav-panel-button={item.id}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={(event) => {
            if (!open && event.detail === 0) enterPanel(item.id);
            else setExpanded(open ? null : item.id);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              enterPanel(item.id);
            }
          }}
          className={`${row} cursor-pointer justify-between pl-7 ${
            open && !inDrawer ? "w-[calc(100%+0.75rem)] rounded-l-control pr-6" : "w-full rounded-control pr-3"
          } ${open || current ? "bg-surface-3 text-foreground-strong" : inactiveStyle}`}
        >
          {current && !open && <span aria-hidden="true" className="absolute left-2 h-5 w-0.5 rounded-full bg-accent" />}
          {item.label}
          <ChevronRight aria-hidden="true" className={`size-3.5 ${open ? "text-accent" : "text-foreground-subtle"} ${open && inDrawer ? "rotate-90" : ""}`} />
        </button>
        {inDrawer && open && (
          <div id={panelId} className="ml-7 mt-0.5 space-y-0.5 border-l border-line pl-1 [&_h3]:pt-3">
            {renderPanelLinks(item)}
          </div>
        )}
      </div>
    );
  }

  return (
    <nav
      aria-label="全站导航"
      data-nav-expanded={!!panel}
      data-paired-versions={pairedVersions || undefined}
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(event) => {
        if (!panel || inDrawer || !["Escape", "ArrowLeft"].includes(event.key)) return;
        event.preventDefault();
        const parent = event.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
        if (event.key === "Escape" || event.target === parent) setExpanded(null);
        parent?.focus();
      }}
    >
      <div className="flex min-h-0 flex-1">
        <div
          onKeyDown={moveInColumn}
          className={`site-nav-primary shrink-0 overflow-y-auto px-3 ${inDrawer ? "w-full" : "w-[calc(var(--site-nav-primary-width)-1px)]"}`}
        >
          {SITE_NAV_FEATURED_ITEMS.length > 0 && (
            <div className={`border-b border-line-subtle pb-(--site-nav-gap) ${pairedVersions ? "flex flex-wrap items-center justify-between gap-x-1" : ""}`}>
              {SITE_NAV_FEATURED_ITEMS.map((item) => renderLink(item, true))}
            </div>
          )}
          {SITE_NAV_SECTIONS.map((section) => (
            <section key={section.id} className={section.id === "tools" ? "border-t border-line-subtle pt-(--site-nav-gap)" : undefined}>
              <h2 className={headingStyle}>{section.label}</h2>
              <div className="space-y-(--site-nav-item-gap)">
                {section.items.map((item) => "items" in item ? renderPanel(item) : renderLink(item))}
              </div>
            </section>
          ))}
        </div>
        {!inDrawer && panel && (
          <section id={panelId} onKeyDown={moveInColumn} className="w-(--site-nav-panel-width) shrink-0 overflow-y-auto border-l border-line-subtle px-3 py-(--site-nav-gap)">
            <h2 className={panel.items[0]?.heading ? "sr-only" : headingStyle}>{panel.label}</h2>
            <div className="space-y-0.5">{renderPanelLinks(panel)}</div>
          </section>
        )}
      </div>
      <div className="shrink-0 border-t border-line px-3 py-2">
        {renderLink(SITE_NAV_FOOTER_ITEM)}
      </div>
    </nav>
  );
}
