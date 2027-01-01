"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { revealLocatedTarget } from "@/lib/locate-target";
import { navigateCurrentMode, notifySiteNavigation, subscribeSiteNavigation } from "@/lib/site-navigation";

const focus = "outline-none focus-visible:underline focus-visible:underline-offset-4";
const locationKey = () => window.location.search + window.location.hash;

// 筛选替换当前地址，切换栏目和查看关联条目才增加历史记录。
export function useModeCatalog() {
  const location = useSyncExternalStore(subscribeSiteNavigation, locationKey, () => "");
  const [search, hash = ""] = location.split("#");
  const params = new URLSearchParams(search);
  const query = params.get("q") ?? "";
  const group = params.get("group") ?? "";
  const words = query.toLowerCase().trim().split(/\s+/);
  useEffect(() => {
    if (!hash.includes("-")) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(hash);
      if (target) revealLocatedTarget(target, { block: target.offsetHeight > window.innerHeight / 2 ? "start" : "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  return {
    hash, query, group,
    matches(...terms: (string | number)[]) {
      const text = terms.join(" ").toLowerCase();
      return words.every(word => text.includes(word));
    },
    filter(panel: string, next: { group?: string; query?: string }) {
      const url = new URL(window.location.href);
      for (const [key, value] of [["q", next.query ?? query], ["group", next.group ?? group]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      url.hash = panel;
      window.history.replaceState(window.history.state, "", url);
      notifySiteNavigation();
    },
  };
}

export function ModeLink({ to, children, current, className = "text-accent-prose hover:underline" }: {
  to: string; children: ReactNode; current?: boolean; className?: string;
}) {
  const href = `${usePathname()}#${to}`;
  return (
    <Link href={href} prefetch={false} aria-current={current ? "location" : undefined} className={`${focus} ${className}`}
      onNavigate={event => { if (navigateCurrentMode(href)) event.preventDefault(); }}>
      {children}
    </Link>
  );
}

export function ModeHeader({ title, tabs, panel, note }: {
  title: string; tabs: Record<string, string>; panel: string; note?: string;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-3 xl:gap-x-6">
      <h1 className="text-2xl font-bold text-foreground-strong sm:text-3xl">{title}</h1>
      <nav aria-label={title + "模块"} className="flex gap-1.5 text-sm max-sm:order-last max-sm:w-full sm:gap-2">
        {Object.entries(tabs).map(([id, label]) => (
          <ModeLink key={id} to={id} current={panel === id}
            className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-control border px-2 max-sm:flex-1 sm:px-3 xl:px-4 xl:text-base ${panel === id
              ? "border-line-active bg-surface-active font-medium text-foreground-strong"
              : "border-line bg-surface-3 text-foreground-secondary hover:border-line-strong hover:text-foreground-strong"}`}>
            {label}
          </ModeLink>
        ))}
      </nav>
      {note && <span className="ml-auto text-xs text-foreground-muted min-[400px]:text-sm">{note}</span>}
    </header>
  );
}

export function ModeFilters({ groups, active, query, placeholder, onChange }: {
  groups: string[]; active: string; query: string; placeholder: string;
  onChange: (next: { query?: string; group?: string }) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-2">
      <div role="group" aria-label="类别" className="flex flex-wrap items-center gap-x-4 text-sm max-[386px]:gap-x-2 max-[386px]:text-xs xl:gap-x-6">
        {["", ...groups].map(group => (
          <button key={group} type="button" aria-pressed={group === active}
            className={`${focus} min-h-10 hover:text-foreground-strong ${group === active ? "font-semibold text-accent" : "text-foreground-secondary"}`}
            onClick={() => onChange({ group })}>{group || "全部"}</button>
        ))}
      </div>
      <label className="ml-auto flex h-10 w-full min-w-0 items-center gap-2 rounded-control border border-line bg-surface-inset px-3 text-foreground-muted has-[:focus-visible]:border-line-active sm:w-56 xl:w-60">
        <Search size={16} aria-hidden className="shrink-0" />
        <input type="search" aria-label={placeholder} placeholder={placeholder} value={query}
          onChange={event => onChange({ query: event.target.value })}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground-subtle" />
      </label>
    </div>
  );
}

export function EmptyModeList({ reset }: { reset: () => void }) {
  return <p className="py-12 text-center text-sm text-foreground-muted">没有符合条件的条目。
    <button type="button" onClick={reset} className={`${focus} ml-2 text-accent-prose hover:underline`}>清除筛选</button>
  </p>;
}
