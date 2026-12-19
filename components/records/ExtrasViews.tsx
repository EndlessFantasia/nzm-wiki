import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock, Check, Clock3, Gem, Gift, Lock, Package, RefreshCw, UserRound, X,
} from "lucide-react";
import {
  activityPeriodText, activityStatus, chestRefillSecondsLeft, FIRST_WIN_CHEST_LIMIT,
  formatCountdown, goldenDropStageLabel, soonestActivities, type ActivityEvent,
  type MapDropItem,
} from "@/lib/records/extras";
import { Empty, Heading, More, usePanel } from "./shared";

// ---------------- 官方头像（带断图回退） ----------------

function RemoteImage({
  src,
  alt,
  className,
  fallback,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
    />
  );
}

export function OfficialAvatar({
  url,
  label,
  size = 24,
  radius = 7,
}: {
  url?: string;
  label: string;
  size?: number;
  radius?: number;
}) {
  return (
    <span
      className="r-account-avatar"
      style={{ width: size, height: size, borderRadius: radius, fontSize: Math.max(11, Math.round(size * 0.42)) }}
      aria-hidden="true"
      title={label}
    >
      <RemoteImage
        src={url}
        alt=""
        className="r-avatar-img"
        fallback={<UserRound size={Math.max(14, Math.round(size * 0.58))} strokeWidth={1.7} />}
      />
    </span>
  );
}

// ---------------- 每日首胜宝箱（概览卡片 + 05:00 刷新倒计时弹窗） ----------------

function chestStatusMeta(count: number | null) {
  if (count === null) {
    return {
      tone: "unfinished" as const,
      label: "未同步",
      description: "尚未获取今日首胜次数，本机同步后自动更新。",
    };
  }
  if (count >= FIRST_WIN_CHEST_LIMIT) {
    return {
      tone: "loss" as const,
      label: "次数已满",
      description: `首胜宝箱次数已达上限（${FIRST_WIN_CHEST_LIMIT} 次），建议尽快通关以免次日 05:00 溢出。`,
    };
  }
  if (count === 0) {
    return {
      tone: "win" as const,
      label: "已打完",
      description: "当前首胜宝箱次数已全部打完，等待每日 05:00 刷新补充。",
    };
  }
  return {
    tone: "accent" as const,
    label: "待通关",
    description: `当前还剩 ${count} 次首胜宝箱机会，通关对局即可获取，最多累计 ${FIRST_WIN_CHEST_LIMIT} 次。`,
  };
}

function FirstWinChestDialog({
  count,
  close,
}: {
  count: number | null;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 500);
    return () => {
      window.clearInterval(timer);
      el.close();
    };
  }, []);

  const countdown = formatCountdown(chestRefillSecondsLeft(nowSec));
  const status = chestStatusMeta(count);

  return (
    <dialog
      ref={ref}
      className="r-dialog r-dialog-sm"
      aria-label="每日首胜宝箱"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="r-dialog-head">
        <div className="r-row">
          <Gift size={16} style={{ color: "var(--r-accent)" }} />
          <h2>每日首胜宝箱</h2>
        </div>
        <button type="button" className="r-mark" onClick={close} aria-label="关闭弹窗">
          <X size={18} />
        </button>
      </div>

      <div className="r-dialog-body">
        <div className="r-chest-summary">
          <div className="r-chest-count r-mono">
            <strong>{count === null ? "—" : count}</strong>
            <span>/ {FIRST_WIN_CHEST_LIMIT}</span>
          </div>
          <span className="r-badge" data-tone={status.tone}>
            {status.label}
          </span>
        </div>

        <p style={{ fontSize: 13.5 }}>{status.description}</p>

        <div className="r-chest-timer">
          <span className="r-row">
            <Clock3 size={14} style={{ color: "var(--r-muted)" }} />
            距下次刷新（北京时间 05:00）
          </span>
          <strong className="r-mono">{countdown}</strong>
        </div>
      </div>
    </dialog>
  );
}

export function FirstWinChestTile() {
  const { account } = usePanel();
  const [open, setOpen] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const count = account.extras?.firstWinCount ?? null;
  const full = count !== null && count >= FIRST_WIN_CHEST_LIMIT;
  const done = count === 0;
  const status = chestStatusMeta(count);
  const pct = count === null ? 0 : Math.round((count / FIRST_WIN_CHEST_LIMIT) * 100);
  const countdown = formatCountdown(chestRefillSecondsLeft(nowSec));

  return (
    <>
      <button type="button" className="r-daily-tile" onClick={() => setOpen(true)}>
        <div className="r-between" style={{ gap: 6 }}>
          <small>首胜宝箱</small>
          <span className="r-badge" data-tone={status.tone}>
            {status.label}
          </span>
        </div>
        <div className="r-daily-value">
          <strong
            className="r-mono"
            style={{
              color: full ? "var(--r-loss)" : done ? "var(--r-win)" : count !== null ? "var(--r-accent)" : "var(--r-text-2)",
            }}
          >
            {count === null ? "—" : count}
            <span>/ {FIRST_WIN_CHEST_LIMIT}</span>
          </strong>
          <small className="r-mono" title="距北京时间 05:00 刷新">
            {countdown}
          </small>
        </div>
        <div className="r-meter" data-tone={full ? "loss" : done ? "win" : undefined}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </button>
      {open && <FirstWinChestDialog count={count} close={() => setOpen(false)} />}
    </>
  );
}

// ---------------- 活动日历（概览卡片 + 详情弹窗 + #activities 全量列表） ----------------

function ActivityDetailDialog({
  event,
  nowSec,
  close,
}: {
  event: ActivityEvent;
  nowSec: number;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
    return () => el.close();
  }, []);

  const status = activityStatus(event, nowSec);
  return (
    <dialog
      ref={ref}
      className="r-dialog r-dialog-sm"
      aria-label={event.title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="r-dialog-head">
        <h2>{event.title}</h2>
        <button type="button" className="r-mark" onClick={close} aria-label="关闭详情">
          <X size={18} />
        </button>
      </div>
      <div className="r-dialog-body">
        <div className="r-wrap">
          <span className="r-badge r-mono" data-tone={status === "ongoing" ? "win" : status === "upcoming" ? "accent" : undefined}>
            {status === "ongoing" ? "进行中" : status === "upcoming" ? "即将开始" : "活动排期"}
          </span>
          <span className="r-note r-mono">{activityPeriodText(event)}</span>
        </div>
        {event.description ? (
          <p style={{ fontSize: 13.5, lineHeight: 1.7, whiteSpace: "pre-line" }}>{event.description}</p>
        ) : (
          <p className="r-note">官方未下发该活动的补充说明。</p>
        )}
      </div>
    </dialog>
  );
}

function ActivityRowButton({
  event,
  nowSec,
  onSelect,
}: {
  event: ActivityEvent;
  nowSec: number;
  onSelect: () => void;
}) {
  const status = activityStatus(event, nowSec);
  return (
    <button type="button" className="r-activity-row" onClick={onSelect}>
      <span className="r-activity-main">
        <b>{event.title}</b>
        <small className="r-mono">{activityPeriodText(event)}</small>
      </span>
      {status !== "unknown" && (
        <span className="r-badge" data-tone={status === "ongoing" ? "win" : "accent"}>
          {status === "ongoing" ? "进行中" : "预告"}
        </span>
      )}
    </button>
  );
}

export function ActivitiesCard() {
  const { account, online, demo } = usePanel();
  const [selected, setSelected] = useState<ActivityEvent | null>(null);
  const [nowSec] = useState(() => Math.floor(Date.now() / 1000));
  const activities = useMemo(() => account.extras?.activities ?? [], [account.extras?.activities]);
  const shown = useMemo(() => soonestActivities(activities, 3), [activities]);

  return (
    <section className="r-card">
      <Heading icon={CalendarClock} title="活动日历">
        {activities.length > 0 && (
          <More to="activities">
            {activities.length > shown.length ? `全部 ${activities.length} 场` : "全部活动"}
          </More>
        )}
      </Heading>

      {shown.length > 0 ? (
        <div className="r-activity-list">
          {shown.map((event) => (
            <ActivityRowButton
              key={`${event.title}-${event.startSec}`}
              event={event}
              nowSec={nowSec}
              onSelect={() => setSelected(event)}
            />
          ))}
        </div>
      ) : (
        <p className="r-note">
          {demo || online ? "暂无进行中或即将开始的活动。" : "本机同步后自动拉取官方活动日历。"}
        </p>
      )}

      {selected && <ActivityDetailDialog event={selected} nowSec={nowSec} close={() => setSelected(null)} />}
    </section>
  );
}

export function ActivityList() {
  const { account, online, demo, syncing, refresh } = usePanel();
  const [selected, setSelected] = useState<ActivityEvent | null>(null);
  const [nowSec] = useState(() => Math.floor(Date.now() / 1000));
  const activities = account.extras?.activities ?? [];

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={CalendarClock} title="官方活动日历">
          <div className="r-row">
            <span className="r-badge r-mono" data-tone="accent">
              共 {activities.length} 场
            </span>
            {online && (
              <button type="button" className="r-btn" disabled={syncing} onClick={refresh}>
                <RefreshCw size={14} />
                {syncing ? "同步中…" : "刷新活动"}
              </button>
            )}
          </div>
        </Heading>

        {activities.length > 0 ? (
          <div className="r-activity-list">
            {activities.map((event) => (
              <ActivityRowButton
                key={`${event.title}-${event.startSec}`}
                event={event}
                nowSec={nowSec}
                onSelect={() => setSelected(event)}
              />
            ))}
          </div>
        ) : (
          <Empty
            action={
              !online && !demo ? (
                <a href="#accounts" className="r-btn">
                  前往账号与凭证
                </a>
              ) : undefined
            }
          >
            {demo || online ? "当前暂无进行中或即将开始的活动" : "活动日历需要本机同步后才会拉取"}
          </Empty>
        )}
      </section>

      {selected && <ActivityDetailDialog event={selected} nowSec={nowSec} close={() => setSelected(null)} />}
    </div>
  );
}

// ---------------- 地图收集品 4 列解锁网格（地图卡背面） ----------------

export function MapDropsGrid({
  drops,
  loaded,
  loading,
  error,
  online,
  onRefresh,
}: {
  drops: readonly MapDropItem[] | undefined;
  loaded: boolean;
  loading: boolean;
  error: string;
  online: boolean;
  onRefresh: () => void;
}) {
  if (drops && drops.length > 0) {
    return (
      <div className="r-drop-grid" aria-label="地图收集品列表">
        {drops.map((item) => (
          <div
            key={`${item.itemId}-${item.name}`}
            className="r-drop-cell"
            data-owned={item.owned || undefined}
            data-quality={item.quality}
            title={`${item.name}（${item.owned ? "已解锁" : "未解锁"}）`}
          >
            <div className="r-drop-icon">
              <RemoteImage
                src={item.icon}
                alt={item.name}
                fallback={<Package size={18} style={{ color: "var(--r-muted)" }} />}
              />
              {item.owned ? (
                <span className="r-drop-mark" data-owned="true" aria-label="已解锁">
                  <Check size={10} />
                </span>
              ) : (
                <span className="r-drop-mark" aria-label="未解锁">
                  <Lock size={10} />
                </span>
              )}
            </div>
            <span className="r-drop-name">{item.name}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="r-stack-sm" style={{ paddingBlock: 12, textAlign: "center", alignItems: "center" }}>
      <p className="r-note">
        {loading
          ? "正在拉取地图收集品…"
          : error
            ? `收集品加载失败：${error}`
            : loaded
              ? "该地图暂无官方收集品数据。"
              : online
                ? "尚未加载收集品数据。"
                : "本机同步后可查看地图收集品解锁进度。"}
      </p>
      {online && !loading && (
        <button type="button" className="r-ghost" onClick={onRefresh}>
          <RefreshCw size={13} />
          拉取收集品
        </button>
      )}
    </div>
  );
}

// ---------------- 概览近期金品掉落预览 ----------------

export function RecentDropsCard() {
  const { account, online, demo, extrasState } = usePanel();
  const items = useMemo(() => account.extras?.goldenDrops ?? [], [account.extras?.goldenDrops]);
  const total = account.extras?.goldenDropsTotal ?? items.length;
  const loaded = Boolean(account.extras?.goldenDropsLoaded);
  const preview = useMemo(() => items.slice(0, 3), [items]);

  return (
    <section className="r-card">
      <Heading icon={Gem} title="近期金品掉落">
        <More to="drops">{total > 0 ? `全部 ${total} 件` : "查看记录"}</More>
      </Heading>

      {preview.length > 0 ? (
        <div className="r-recent-drops-grid">
          {preview.map((item, idx) => (
            <a
              key={`${item.goodsId}-${item.dropTimestamp}-${idx}`}
              href="#drops"
              className="r-recent-drop"
              data-quality={item.quality}
              title={`${item.itemName} · ${goldenDropStageLabel(item)} · ${item.dropTime}`}
            >
              <div className="r-recent-drop-art">
                <RemoteImage
                  src={item.iconUrl}
                  alt={item.itemName}
                  fallback={<Gem size={20} style={{ color: "var(--r-accent)" }} />}
                />
                {item.isFirstDrop && (
                  <span className="r-badge r-recent-drop-first" data-tone="accent">
                    首掉
                  </span>
                )}
              </div>
              <strong>{item.itemName || "未知物品"}</strong>
              <span>{item.dungeonName || goldenDropStageLabel(item) || "未知地图"}</span>
              <small className="r-mono">{item.dropTime ? item.dropTime.slice(5, 16) : "—"}</small>
            </a>
          ))}
        </div>
      ) : (
        <p className="r-note">
          {extrasState.dropsLoading
            ? "正在拉取本赛季金品掉落…"
            : loaded || demo
              ? "当前赛季暂未记录到金品掉落。"
              : online
                ? "暂未获取到本赛季金品掉落。"
                : "开启在线同步后自动展示本赛季金品掉落。"}
        </p>
      )}
    </section>
  );
}

// ---------------- 金品掉落记录（#drops 子页） ----------------

export function DropLog() {
  const { account, online, demo, extrasState, refreshDrops } = usePanel();
  const [mapFilter, setMapFilter] = useState("全部地图");
  const requestedRef = useRef(false);
  const loaded = Boolean(account.extras?.goldenDropsLoaded);

  useEffect(() => {
    if (!online || requestedRef.current || extrasState.dropsLoading || loaded) return;
    requestedRef.current = true;
    refreshDrops();
  }, [online, refreshDrops, extrasState.dropsLoading, loaded]);

  const items = useMemo(() => account.extras?.goldenDrops ?? [], [account.extras?.goldenDrops]);
  const total = account.extras?.goldenDropsTotal ?? items.length;
  const loading = extrasState.dropsLoading;
  const error = extrasState.dropsError;

  const mapNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (!item.dungeonName) continue;
      counts.set(item.dungeonName, (counts.get(item.dungeonName) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [items]);

  const activeMap = mapNames.includes(mapFilter) ? mapFilter : "全部地图";
  const visible = useMemo(
    () => (activeMap === "全部地图" ? items : items.filter((i) => i.dungeonName === activeMap)),
    [items, activeMap],
  );

  const summary = total > items.length
    ? `共 ${total} 件金品掉落，当前显示最近 ${items.length} 件`
    : `共 ${items.length} 件金品掉落`;

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={Gem} title="本赛季金品掉落记录">
          <div className="r-row">
            {items.length > 0 && <span className="r-note">{summary}</span>}
            {online && (
              <button type="button" className="r-btn" disabled={loading} onClick={refreshDrops}>
                <RefreshCw size={14} />
                {loading ? "获取中…" : "刷新记录"}
              </button>
            )}
          </div>
        </Heading>

        {mapNames.length > 1 && (
          <div className="r-chips" role="group" aria-label="按产出地图筛选掉落记录">
            <button
              type="button"
              className="r-chip"
              aria-pressed={activeMap === "全部地图"}
              onClick={() => setMapFilter("全部地图")}
            >
              全部地图 ({items.length})
            </button>
            {mapNames.map((name) => (
              <button
                key={name}
                type="button"
                className="r-chip"
                aria-pressed={activeMap === name}
                onClick={() => setMapFilter(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p className="r-alert" role="alert">
            {items.length > 0 ? `刷新失败，以下为上次缓存：${error}` : error}
          </p>
        )}

        {visible.length > 0 ? (
          <div className="r-droplog-grid">
            {visible.map((item, idx) => (
              <article
                key={`${item.goodsId}-${item.dropTimestamp}-${idx}`}
                className="r-droplog-card"
                data-quality={item.quality}
              >
                <div className="r-droplog-art">
                  <RemoteImage
                    src={item.iconUrl}
                    alt={item.itemName}
                    fallback={<Gem size={24} style={{ color: "var(--r-accent)" }} />}
                  />
                  {item.isFirstDrop && (
                    <span className="r-badge r-droplog-first" data-tone="accent">
                      首掉
                    </span>
                  )}
                </div>
                <strong title={item.itemName}>{item.itemName || "未知物品"}</strong>
                <span className="r-droplog-stage" title={goldenDropStageLabel(item)}>
                  {goldenDropStageLabel(item) || "未知地图"}
                </span>
                <small className="r-mono">{item.dropTime || "—"}</small>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            action={
              !online && !demo ? (
                <a href="#accounts" className="r-btn">
                  前往账号与凭证
                </a>
              ) : undefined
            }
          >
            {loading
              ? "正在拉取本赛季金品掉落记录…"
              : loaded || demo
                ? "当前赛季暂未记录到金品掉落"
                : "本机同步后可查看本赛季金品掉落记录"}
          </Empty>
        )}
      </section>
    </div>
  );
}
