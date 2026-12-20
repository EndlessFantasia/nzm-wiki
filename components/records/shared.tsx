import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Check, ChevronDown, ChevronRight, ImageOff, Inbox, type LucideIcon } from "lucide-react";
import { getAssetPath } from "@/lib/path";
import type { Catalog, Equipment, Match } from "@/lib/records/model";
import type { Account, Library } from "@/lib/records/local";
import type { DetailQueue } from "./useDetailQueue";

export const tabs = {
  overview: "概览",
  history: "历史战绩",
  maps: "地图分布",
  day: "每日简报",
  settings: "设置",
} as const;

export const sections = {
  ...tabs,
  plan: "配装计划",
  week: "战绩周报",
  drops: "掉落记录",
  activities: "活动日历",
  accounts: "账号与凭证",
  data: "导入与导出",
  theme: "外观设置",
  welcome: "使用指南",
  about: "关于战绩面板",
} as const;

export type TabKey = keyof typeof tabs;
export type Section = keyof typeof sections;

export type ExtrasLoadState = {
  collectionsLoading: boolean;
  collectionsError: string;
  dropsLoading: boolean;
  dropsError: string;
};

type PanelState = {
  account: Account;
  demo: boolean;
  library: Library;
  catalog: Catalog;
  today: number;
  syncing: boolean;
  paused: boolean;
  togglePause: () => void;
  officialError: string;
  extrasState: ExtrasLoadState;
  refreshCollections: () => void;
  refreshDrops: () => void;
  online: boolean;
  setPrefs: (prefs: Partial<Library["prefs"]>) => Promise<boolean>;
  details: DetailQueue;
  refresh: () => void;
  openMatch: (m: Match) => void;
  save: (next: Library | ((current: Library) => Library | undefined), notice?: string) => Promise<boolean>;
  update: (change: Partial<Account>, notice?: string, source?: Account) => Promise<boolean>;
};

export const PanelContext = createContext<PanelState | null>(null);

export function usePanel() {
  const state = useContext(PanelContext);
  if (!state) throw new Error("战绩面板未初始化");
  return state;
}

export function More({ to, children }: { to: Section; children: ReactNode }) {
  return (
    <a className="r-more" href={`#${to}`}>
      {children}
      <ChevronRight size={14} />
    </a>
  );
}

export function Heading({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="r-heading">
      <h3>
        <Icon size={17} />
        {title}
      </h3>
      {children}
    </div>
  );
}

export function Subpage({ from, page }: { from: TabKey; page: Section }) {
  return (
    <div className="r-subpage">
      <a href={`#${from}`} aria-label={`返回${tabs[from]}`}>
        <ArrowLeft size={16} />
        {tabs[from]}
      </a>
      <h2>{sections[page]}</h2>
    </div>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="r-empty">
      <Inbox size={26} />
      <p>{children}</p>
      {action}
    </div>
  );
}

export interface MetricItem {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "accent" | "win" | "loss";
}

export function Metrics({
  items,
  columns = 4,
}: {
  items: readonly (MetricItem | [string, ReactNode])[];
  columns?: 2 | 3 | 4;
}) {
  return (
    <dl className="r-metrics" style={{ "--cols": columns } as CSSProperties}>
      {items.map((item) => {
        const entry = Array.isArray(item) ? { label: item[0], value: item[1] } : item;
        return (
          <div className="r-metric" key={entry.label} data-tone={entry.tone}>
            <dt>{entry.label}</dt>
            <dd className="r-mono">{entry.value}</dd>
            {entry.sub && <small>{entry.sub}</small>}
          </div>
        );
      })}
    </dl>
  );
}

export type ChoiceOption = string | { value: string; label: string };

export function Choice({
  label,
  value,
  options,
  onChange,
  className,
  style,
}: {
  label: string;
  value: string;
  options: readonly ChoiceOption[];
  onChange: (value: string) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [placement, setPlacement] = useState<"bottom" | "top">("bottom");
  const [align, setAlign] = useState<"left" | "right">("left");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const items = options.map((opt) => (typeof opt === "string" ? { value: opt, label: opt } : opt));
  const selectedIndex = Math.max(0, items.findIndex((item) => item.value === value));
  const current = items[selectedIndex] ?? items[0];

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const activeEl = menuRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function openMenu(initialIndex = selectedIndex) {
    if (!items.length) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      const above = rect.top;
      setPlacement(below < 230 && above > below ? "top" : "bottom");
      const estimatedWidth = Math.max(rect.width, 168);
      setAlign(rect.left + estimatedWidth > window.innerWidth - 16 && rect.right - estimatedWidth >= 12 ? "right" : "left");
    }
    setActiveIndex(Math.min(Math.max(0, initialIndex), items.length - 1));
    setOpen(true);
  }

  function commit(nextValue: string, returnFocus = false) {
    setOpen(false);
    if (nextValue !== value) onChange(nextValue);
    if (returnFocus) triggerRef.current?.focus();
  }

  function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) openMenu(selectedIndex);
      else setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) openMenu(selectedIndex);
      else setActiveIndex((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setActiveIndex(items.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!open) openMenu(selectedIndex);
      else if (items[activeIndex]) commit(items[activeIndex].value, true);
    } else if (e.key === "Tab" && open) {
      setOpen(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={className ? `r-select ${className}` : "r-select"}
      style={style}
      data-open={open || undefined}
    >
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-opt-${activeIndex}` : undefined}
        className="r-select-trigger"
        onClick={() => (open ? setOpen(false) : openMenu(selectedIndex))}
        onKeyDown={onTriggerKeyDown}
        onKeyUp={(e) => {
          if (e.key === " ") e.preventDefault();
        }}
      >
        <span className="r-select-label">{current?.label ?? value}</span>
        <ChevronDown size={15} className="r-select-caret" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={listId}
          role="listbox"
          aria-label={label}
          className="r-select-menu"
          data-placement={placement}
          data-align={align}
        >
          {items.map((item, idx) => {
            const selected = item.value === value;
            return (
              <button
                key={`${idx}-${item.value}`}
                id={`${listId}-opt-${idx}`}
                type="button"
                role="option"
                data-index={idx}
                aria-selected={selected}
                data-active={idx === activeIndex || undefined}
                className="r-select-option"
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(item.value)}
              >
                <span>{item.label}</span>
                {selected && <Check size={14} className="r-select-check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Segments({
  items,
  value,
  set,
  label,
}: {
  items: readonly string[];
  value: string;
  set: (value: string) => void;
  label: string;
}) {
  return (
    <div className="r-segments" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item} type="button" aria-pressed={item === value} onClick={() => set(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}

export function Picture({
  path,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 480px",
}: {
  path?: string | null;
  priority?: boolean;
  sizes?: string;
}) {
  return path ? (
    <Image src={getAssetPath(path)} alt="" fill sizes={sizes} priority={priority} />
  ) : (
    <ImageOff aria-hidden size={20} />
  );
}

export function Gear({ item, id }: { item?: Equipment; id: string }) {
  return item ? (
    <Link className="r-gear" href={item.href}>
      <span className="r-gear-icon">
        <Picture path={item.icon} sizes="48px" />
      </span>
      <span>{item.name}</span>
    </Link>
  ) : (
    <span className="r-badge">未收录 · {id}</span>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  toggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  toggle: () => void;
}) {
  return (
    <button type="button" className="r-toggle" role="switch" aria-checked={checked} onClick={toggle}>
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <i />
    </button>
  );
}
