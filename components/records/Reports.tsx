import { useMemo, useState } from "react";
import { OfficialWeek } from "./OfficialWeek";
import {
  ArrowDownUp, CalendarDays, CalendarRange, ChartColumn, ChevronLeft,
  ChevronRight, Clock3, Import, Layers3, MapPinned,
  RefreshCw, Swords, Trophy,
} from "lucide-react";
import {
  amount, buildDailyBriefing, clockTime, countable, dayLabel, dayNumber, recentHuntStats,
  difficulty, duration, formatBriefingPlaytime, formatHourRange, groupMaps, mapArt,
  mapName, matchOutcomeLabel, matchTag, MECHA_TODAY_GOAL, mechaCountOnDay, modes,
  monday, percent, summarize, type Match, type Mode,
} from "@/lib/records/model";
import { canQuery } from "@/lib/records/sync";
import { isLegacyVault } from "@/lib/records/local";
import { Empty, Gear, Heading, Metrics, More, Picture, Segments, usePanel } from "./shared";
import { MatchRows } from "./Matches";
import { PlanPreview } from "./Play";
import { ActivitiesCard, FirstWinChestTile, OfficialAvatar, RecentDropsCard } from "./ExtrasViews";

const MODE_COLORS: Record<Mode, string> = {
  HUNT: "var(--r-accent)",
  TOWER: "#56d8c0",
  TIME_HUNT: "#72b4ff",
  MECHA: "#a78bfa",
  UNKNOWN: "#64748b",
};

function ModeBreakdown({ rows }: { rows: Match[] }) {
  const entries = (Object.keys(modes) as Mode[])
    .map((key) => {
      const subset = rows.filter((m) => m.mode === key);
      const s = summarize(subset);
      return { key, label: modes[key], count: subset.length, rate: s.rate };
    })
    .filter((item) => item.count > 0);

  if (!entries.length) return <p className="r-note">暂无对局分布数据</p>;

  return (
    <div className="r-stack-sm">
      <div className="r-stacked-bar" aria-hidden="true">
        {entries.map((item) => (
          <i
            key={item.key}
            style={{
              width: percent(item.count, rows.length),
              background: MODE_COLORS[item.key],
            }}
          />
        ))}
      </div>
      <div>
        {entries.map((item) => (
          <div className="r-damage" key={item.key}>
            <span className="r-row">
              <span
                className="r-dot"
                style={{ background: MODE_COLORS[item.key], flex: "none" }}
                aria-hidden="true"
              />
              {item.label}
            </span>
            <div className="r-meter">
              <i
                style={{
                  width: percent(item.count, rows.length),
                  background: MODE_COLORS[item.key],
                }}
              />
            </div>
            <b className="r-mono">{item.count} 场</b>
            <small className="r-mono">{percent(item.count, rows.length)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

function OverviewHero() {
  const { demo, account, library, today } = usePanel();
  const [modeLabel, setModeLabel] = useState("全部");
  const available = useMemo(
    () => ["全部", ...new Set(account.matches.map((m) => modes[m.mode]))],
    [account.matches],
  );
  const rows = useMemo(
    () => (modeLabel === "全部" ? account.matches : account.matches.filter((m) => modes[m.mode] === modeLabel)),
    [account.matches, modeLabel],
  );
  const stats = useMemo(() => summarize(rows), [rows]);
  const sceneMapId = rows.find((m) => mapArt(m.mapId))?.mapId ?? 24;
  const season = rows[0]?.seasonId;
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => today - 6 + i), [today]);
  const counts = useMemo(
    () => days.map((d) => rows.filter((m) => dayNumber(m.eventTimeUnix) === d).length),
    [days, rows],
  );
  const maxDay = Math.max(1, ...counts);
  const totalWeek = counts.reduce((a, b) => a + b, 0);
  const todayCount = counts[6] ?? 0;
  const detailCount = useMemo(() => account.matches.filter((m) => m.detail).length, [account.matches]);
  const hideAccount = library.prefs.hideAccount;
  const profile = hideAccount ? undefined : account.extras?.profile;
  const heroName = hideAccount ? "我的战绩档案" : profile?.nickname || account.name;
  const seasonLevel = profile?.seasonLevel ?? 0;
  const showAlias = !demo && !hideAccount && Boolean(profile?.nickname && profile.nickname !== account.name);

  return (
    <section className="r-scene r-hero">
      <Picture path={mapArt(sceneMapId)} priority sizes="(max-width: 960px) 100vw, 860px" />

      <div className="r-between">
        <div className="r-row" style={{ gap: 12 }}>
          <OfficialAvatar
            url={profile?.avatarUrl}
            label={hideAccount ? "战" : heroName}
            size={42}
            radius={11}
          />
          <div>
            <div className="r-wrap">
              <strong style={{ fontSize: 20, fontWeight: 750, color: "#fff" }}>
                {heroName}
              </strong>
              {season && (
                <span className="r-badge" data-tone="accent">
                  S{season} 赛季
                </span>
              )}
              {seasonLevel > 0 && (
                <span className="r-badge r-mono">
                  LV.{seasonLevel}
                </span>
              )}
            </div>
            <small style={{ color: "#cfd4df" }}>
              {demo
                ? "演示数据 · 可随时导入你的战绩"
                : `${showAlias ? `${account.name} · ` : ""}${account.region} · 已存 ${account.matches.length} 场${detailCount > 0 ? `（${detailCount} 场详情）` : ""}`}
            </small>
          </div>
        </div>

        <Segments label="统计模式" value={modeLabel} set={setModeLabel} items={available} />
      </div>

      <dl className="r-hero-kpis">
        <div className="r-hero-kpi" data-primary="true">
          <dt>总场次</dt>
          <dd className="r-mono">{stats.total}</dd>
        </div>
        <div className="r-hero-kpi" data-primary="true" data-accent="true">
          <dt>通关率</dt>
          <dd className="r-mono">{stats.rate}</dd>
        </div>
        <div className="r-hero-kpi">
          <dt>MVP 次数</dt>
          <dd className="r-mono">{stats.mvp}</dd>
        </div>
        <div className="r-hero-kpi">
          <dt>累计游戏时长</dt>
          <dd className="r-mono">{duration(stats.seconds)}</dd>
        </div>
      </dl>

      <div className="r-spark-strip">
        <div className="r-spark-meta">
          <span className="r-spark-label">近 7 天</span>
          <small className="r-mono" style={{ color: todayCount > 0 ? "var(--r-accent)" : "#b4b9c5", fontWeight: 600 }}>
            今日 {todayCount} 场
          </small>
        </div>
        <div className="r-spark-bars">
          {days.map((d, i) => (
            <a
              key={d}
              href={`#day/${dayLabel(d)}`}
              className="r-spark-day"
              data-today={d === today || undefined}
              data-empty={counts[i] === 0 || undefined}
              title={`${dayLabel(d)} · ${counts[i]} 场（点击查看每日简报）`}
            >
              <span className="r-spark-track">
                <span
                  className="r-spark-bar"
                  style={{ height: counts[i] ? `${Math.max(18, Math.round((counts[i] / maxDay) * 100))}%` : "3px" }}
                />
              </span>
              <small>{d === today ? "今" : "日一二三四五六"[(d + 4) % 7]}</small>
            </a>
          ))}
        </div>
        <div className="r-spark-meta r-spark-meta-end">
          <span className="r-spark-label r-mono" style={{ color: "#fff", fontWeight: 650 }}>
            {totalWeek} 场
          </span>
          <a href="#week" className="r-hero-link">
            战绩周报
            <ChevronRight size={12} />
          </a>
        </div>
      </div>
    </section>
  );
}

function OverviewNotice() {
  const { account, demo, paused, togglePause } = usePanel();
  const queryEnabled = canQuery();
  const legacy = isLegacyVault(account.vault);
  const autoSync = !paused && queryEnabled && !demo && !!account.vault && !legacy;

  if (paused) {
    return (
      <div className="r-banner" style={{ marginBottom: 0 }}>
        <span>当前已暂停联网同步，仅展示本地缓存记录。</span>
        <button type="button" className="r-more" onClick={togglePause}>
          继续同步
        </button>
      </div>
    );
  }
  if (autoSync) return null;

  return (
    <div className="r-banner" style={{ marginBottom: 0 }}>
      <span>
        {demo
          ? queryEnabled
            ? "当前为演示数据。导入反重力 JSON，或绑定本地账号开启自动同步。"
            : "当前为演示数据，支持导入反重力 Android 导出 JSON 或 PC 端 nzm_matches.json。"
          : legacy
            ? "旧版凭证需要迁移一次，之后打开面板会自动同步。"
            : account.matches.length === 0
              ? "当前账号暂无对局记录，可导入历史 JSON 或绑定 Cookie 开启在线查询。"
              : "当前为纯本地档案，可随时导入新战绩或绑定 Cookie 开启自动同步。"}
      </span>
      <div className="r-wrap">
        {queryEnabled && (
          <a href="#accounts" className="r-primary" style={{ minHeight: 30, fontSize: 12 }}>
            <RefreshCw size={13} />
            {demo ? "创建并查询" : legacy ? "迁移凭证" : "绑定在线同步"}
          </a>
        )}
        <a href="#data" className={queryEnabled ? "r-btn" : "r-primary"} style={{ minHeight: 30, fontSize: 12 }}>
          <Import size={13} />
          导入 JSON
        </a>
      </div>
    </div>
  );
}

function DailyStatusPair() {
  const { account, today } = usePanel();
  const officialToday = account.official?.mecha?.day === today ? account.official.mecha.count : null;
  const mechaToday = officialToday ?? mechaCountOnDay(account.matches, today);
  const mechaMet = mechaToday >= MECHA_TODAY_GOAL;
  const mechaPct = Math.min(100, Math.round((mechaToday / MECHA_TODAY_GOAL) * 100));

  return (
    <div className="r-daily-pair">
      <FirstWinChestTile />

      <a href="#history" className="r-daily-tile">
        <div className="r-between" style={{ gap: 6 }}>
          <small>今日机甲战</small>
          <span className="r-badge" data-tone={mechaMet ? "win" : "unfinished"}>
            {mechaMet ? "已达标" : `目标 ${MECHA_TODAY_GOAL}`}
          </span>
        </div>
        <div className="r-daily-value">
          <strong
            className="r-mono"
            style={{ color: mechaMet ? "var(--r-win)" : mechaToday > 0 ? "var(--r-accent)" : "var(--r-text-2)" }}
          >
            {mechaToday}
            <span>/ {MECHA_TODAY_GOAL}</span>
          </strong>
          <small>{officialToday === null ? "本地" : "官方"}</small>
        </div>
        <div className="r-meter" data-tone={mechaMet ? "win" : undefined}>
          <i style={{ width: `${mechaPct}%` }} />
        </div>
      </a>
    </div>
  );
}

function ModeSeasonCard() {
  const { account } = usePanel();
  const sync = account.sync ?? account.summary;
  const hasOfficial = Boolean(sync?.stats);
  const officialLabel = sync ? `S${sync.season} 官方` : "官方赛季";
  const [view, setView] = useState("本地分布");
  const activeView = hasOfficial && view === officialLabel ? officialLabel : "本地分布";

  return (
    <section className="r-card">
      <Heading icon={ChartColumn} title={hasOfficial ? "模式与赛季汇总" : "模式分布"}>
        {hasOfficial ? (
          <Segments
            label="切换统计口径"
            items={["本地分布", officialLabel]}
            value={activeView}
            set={setView}
          />
        ) : (
          <More to="maps">地图分布</More>
        )}
      </Heading>

      {hasOfficial && sync?.stats && activeView === officialLabel ? (
        <>
          <Metrics
            columns={2}
            items={[
              ["猎场", `${sync.stats.hunt} 场`],
              ["塔防", `${sync.stats.tower} 场`],
              ["时空追猎", `${sync.stats.timeHunt} 场`],
              ["机甲战", `${sync.stats.mecha} 场`],
            ]}
          />
          <p className="r-note" style={{ marginTop: 10 }}>
            官方 S{sync.season} 累计在线 {duration(sync.stats.seconds)}；其余统计基于本地档案计算。
          </p>
        </>
      ) : (
        <ModeBreakdown rows={account.matches} />
      )}
    </section>
  );
}

export function Overview() {
  const { account, library, openMatch } = usePanel();

  const recentStats = useMemo(() => recentHuntStats(account.matches), [account.matches]);
  const recentHunt = recentStats.recent;
  const compact = library.prefs.scoreUnits.overview ?? library.prefs.compactScores;
  const maxRecentMetric = useMemo(() => {
    const values = recentHunt.map((m) => m.detail?.bossDamage ?? m.score);
    return Math.max(1, ...values);
  }, [recentHunt]);

  const recentFeed = useMemo(
    () => account.matches.filter((m) => !library.prefs.hideMecha || m.mode !== "MECHA").slice(0, 6),
    [account.matches, library.prefs.hideMecha],
  );

  const topMaps = useMemo(
    () => groupMaps(account.matches.filter(countable)).slice(0, 3),
    [account.matches],
  );

  // 贴合反重力 OverviewScreen：有详情时展示 Boss 伤害/金币/实力带飞，无详情时不摆空洞的 0
  const recentMetricItems = useMemo(() => {
    const list: { label: string; value: string | number; sub?: string; tone?: "accent" | "win" }[] = [];
    if (recentStats.avgBoss !== undefined) {
      list.push({ label: "场均 Boss 伤害", value: amount(recentStats.avgBoss), tone: "accent" });
    }
    list.push({ label: "场均用时", value: recentStats.avgTime });
    list.push({ label: "MVP 次数", value: `${recentStats.mvp} 次` });
    list.push({ label: "场均积分", value: amount(recentStats.avgScore, compact) });
    if (recentStats.avgCoins !== undefined) {
      list.push({ label: "场均金币", value: amount(recentStats.avgCoins) });
    }
    if (recentStats.details > 0) {
      list.push({
        label: "实力 / 带飞局",
        value: `${recentStats.strong} / ${recentStats.carry}`,
        sub: `基于 ${recentStats.details} 场详情`,
      });
    } else {
      list.push({
        label: "场均击杀",
        value: recentStats.total ? Math.round(recentStats.kills / recentStats.total) : "—",
      });
      list.push({ label: "胜场", value: `${recentStats.wins} / ${recentStats.total}`, tone: "win" });
    }
    return list;
  }, [recentStats, compact]);

  return (
    <div className="r-stack">
      <OverviewNotice />

      <div className="r-columns">
        <div className="r-stack">
          <OverviewHero />

          <section className="r-card">
            <Heading icon={Swords} title="近五场猎场">
              <span className="r-note">
                {recentStats.details} / {recentStats.total} 场有详情
              </span>
            </Heading>

            {recentHunt.length ? (
              <>
                <Metrics columns={3} items={recentMetricItems} />
                <div className="r-form-strip">
                  {recentHunt.map((m) => {
                    const metric = m.detail?.bossDamage ?? m.score;
                    const pct = Math.max(14, Math.round((metric / maxRecentMetric) * 100));
                    const tag = matchTag(m);
                    return (
                      <button
                        type="button"
                        key={m.roomId}
                        className="r-form-chip"
                        onClick={() => openMatch(m)}
                        title={`${mapName(m.mapId)} · ${matchOutcomeLabel(m)} · 点击查看详情`}
                      >
                        <div className="r-between" style={{ gap: 4 }}>
                          <span
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: "var(--r-text)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {mapName(m.mapId)}
                          </span>
                          <span
                            className="r-dot"
                            style={{
                              background:
                                m.result === "WIN"
                                  ? "var(--r-win)"
                                  : m.result === "LOSS"
                                    ? "var(--r-loss)"
                                    : "var(--r-neutral)",
                            }}
                          />
                        </div>
                        <div className="r-form-bar">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <small className="r-mono" style={{ fontSize: 10.5 }}>
                          {m.detail ? amount(m.detail.bossDamage) : amount(m.score, compact)}
                          {tag ? ` · ${tag.slice(0, 2)}` : ""}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <Empty action={<More to="data">导入战绩</More>}>暂无僵尸猎场记录</Empty>
            )}
          </section>

          <section className="r-card">
            <Heading icon={Swords} title="最近对局">
              <More to="history">全部战绩</More>
            </Heading>
            <MatchRows rows={recentFeed} />
          </section>
        </div>

        <aside className="r-stack">
          <DailyStatusPair />

          <ActivitiesCard />

          <ModeSeasonCard />

          <RecentDropsCard />

          <section className="r-card">
            <Heading icon={MapPinned} title="常玩地图">
              <More to="maps">地图分布</More>
            </Heading>
            {topMaps.length ? (
              <div className="r-stack-sm">
                {topMaps.map(([mapId, games]) => {
                  const s = summarize(games);
                  const drops = account.extras?.collections?.[String(mapId)];
                  const totalDrops = drops?.length ?? 0;
                  const ownedDrops = drops ? drops.filter((d) => d.owned).length : 0;
                  const graduated = totalDrops > 0 && ownedDrops === totalDrops;
                  return (
                    <a
                      key={mapId}
                      href="#maps"
                      className="r-row"
                      style={{
                        padding: "8px 10px",
                        borderRadius: 10,
                        background: "var(--r-inset)",
                        border: "1px solid var(--r-line)",
                        color: "var(--r-text)",
                      }}
                    >
                      <span className="r-thumb" style={{ width: 56, height: 34 }}>
                        <Picture path={mapArt(mapId)} sizes="64px" />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="r-row" style={{ gap: 6 }}>
                          <b style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {mapName(mapId)}
                          </b>
                          {totalDrops > 0 && (
                            <span
                              className="r-badge r-mono"
                              data-tone={graduated ? "win" : "accent"}
                              style={{ fontSize: 10, padding: "0 5px" }}
                            >
                              {graduated ? "已毕业" : `收集 ${ownedDrops}/${totalDrops}`}
                            </span>
                          )}
                        </span>
                        <small>
                          通关率 {s.rate} · 最快 {s.fastest}
                        </small>
                      </span>
                      <span className="r-mono" style={{ fontSize: 13, fontWeight: 650, color: "var(--r-accent)", flex: "none" }}>
                        {games.length} 场
                      </span>
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="r-note">暂无地图记录</p>
            )}
          </section>

          <section className="r-card">
            <Heading icon={Layers3} title="配装计划">
              <More to="plan">管理</More>
            </Heading>
            <PlanPreview />
          </section>
        </aside>
      </div>
    </div>
  );
}

function DateControls({ day, week, set }: { day: number; week?: boolean; set: (d: number) => void }) {
  const { today } = usePanel();
  const max = week ? monday(today) : today;
  const step = week ? 7 : 1;
  return (
    <div className="r-row">
      <button
        type="button"
        className="r-mark"
        aria-label={week ? "上一周" : "前一天"}
        onClick={() => set(day - step)}
      >
        <ChevronLeft size={17} />
      </button>
      <input
        aria-label="选择日期"
        type="date"
        value={dayLabel(day)}
        max={dayLabel(today)}
        onChange={(e) => {
          const d = e.currentTarget.valueAsNumber / 86400000;
          if (d > 0 && d <= today) set(week ? monday(d) : d);
        }}
      />
      <button
        type="button"
        className="r-mark"
        aria-label={week ? "下一周" : "后一天"}
        disabled={day >= max}
        onClick={() => set(day + step)}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
}

export function Daily() {
  const { today, account, library, openMatch } = usePanel();
  const initial = typeof window === "undefined" ? NaN : Date.parse(window.location.hash.slice(5)) / 86400000;
  const [day, setDay] = useState(initial > 0 && initial <= today ? initial : today);
  const [ascending, setAscending] = useState(true);

  const briefing = useMemo(() => buildDailyBriefing(account.matches, day), [account.matches, day]);
  const recentDays = useMemo(() => Array.from({ length: 7 }, (_, i) => today - 6 + i), [today]);
  const dayCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of account.matches) {
      if (!countable(m)) continue;
      const d = dayNumber(m.eventTimeUnix);
      map.set(d, (map.get(d) ?? 0) + 1);
    }
    return map;
  }, [account.matches]);

  const timelineRows = useMemo(
    () => (ascending ? briefing.matchesAsc : briefing.matchesAsc.slice().reverse()),
    [briefing.matchesAsc, ascending],
  );
  const finishedCount = briefing.winCount + briefing.lossCount;
  const avgSec = briefing.matchesAsc.length ? Math.round(briefing.playtimeSec / briefing.matchesAsc.length) : 0;

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={CalendarDays} title={`每日简报 · ${dayLabel(day)}`}>
          <DateControls day={day} set={setDay} />
        </Heading>

        <div className="r-days-strip" role="group" aria-label="近七天快捷切换">
          {recentDays.map((d) => {
            const c = dayCounts.get(d) ?? 0;
            const label = d === today ? "今天" : d === today - 1 ? "昨天" : `周${"日一二三四五六"[(d + 4) % 7]}`;
            return (
              <button
                key={d}
                type="button"
                className="r-day-pill"
                aria-pressed={day === d}
                onClick={() => setDay(d)}
              >
                <small>{label}</small>
                <span className="r-mono">{dayLabel(d).slice(5).replace("-", "/")}</span>
                <span className="r-day-count r-mono">{c > 0 ? `${c} 场` : "—"}</span>
              </button>
            );
          })}
        </div>

        <Metrics
          columns={4}
          items={[
            {
              label: "当日场次",
              value: `${briefing.matchesAsc.length} 场`,
              sub: `${briefing.winCount} 胜 ${briefing.lossCount} 负 · 通关率 ${percent(briefing.winCount, finishedCount)}`,
              tone: "accent",
            },
            {
              label: "游戏时长",
              value: formatBriefingPlaytime(briefing.playtimeSec),
              sub: avgSec > 0 ? `场均 ${duration(avgSec)}` : "暂无记录",
            },
            {
              label: "高峰活跃时段",
              value: formatHourRange(briefing.activeHour),
              sub: briefing.peakHourCount > 0 ? `高峰 ${briefing.peakHourCount} 场` : "—",
            },
            {
              label: "主力模式",
              value: briefing.topMode ? briefing.topMode.label : "—",
              sub: briefing.topMode
                ? `${briefing.topMode.count} 场 · 占 ${percent(briefing.topMode.count, briefing.matchesAsc.length)}`
                : "—",
            },
          ]}
        />
      </section>

      {briefing.matchesAsc.length > 0 ? (
        <>
          <div className="r-halves">
            <section className="r-card">
              <Heading icon={Clock3} title="24 小时活跃分布">
                <span className="r-note">
                  {briefing.activeHour !== null
                    ? `高峰 ${formatHourRange(briefing.activeHour)} · ${briefing.peakHourCount} 场`
                    : "—"}
                </span>
              </Heading>
              <div className="r-hours">
                {briefing.hourCounts.map((count, hour) => (
                  <div
                    key={hour}
                    className="r-hour-col"
                    title={`${String(hour).padStart(2, "0")}:00 - ${String((hour + 1) % 24).padStart(2, "0")}:00 · ${count} 场`}
                  >
                    <span
                      className="r-hour-bar"
                      data-empty={count === 0 || undefined}
                      data-peak={count > 0 && hour === briefing.activeHour ? "true" : undefined}
                      style={{
                        height:
                          count > 0 && briefing.peakHourCount > 0
                            ? `${Math.max(10, Math.round((count / briefing.peakHourCount) * 100))}%`
                            : "2px",
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="r-hours-axis r-mono">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </section>

            <section className="r-card r-stack-sm">
              <Heading icon={ChartColumn} title="当日战绩细分" />
              <Metrics
                columns={4}
                items={[
                  ["MVP 次数", `${briefing.mvpCount} 次`],
                  ["最长连胜", `${briefing.longestWinStreak} 场`],
                  ["最多游玩", briefing.topMapId !== null ? mapName(briefing.topMapId) : "—"],
                  ["实力 / 带飞", briefing.detailCount ? `${briefing.strongCount} / ${briefing.carryCount}` : "—"],
                ]}
              />
              <ModeBreakdown rows={briefing.matchesAsc} />
              <p className="r-note">
                仅统计猎场、塔防与时空追猎。中途退出 {briefing.unfinishedCount} 场，不计入胜负与通关率。
              </p>
            </section>
          </div>

          <section className="r-card">
            <Heading icon={Swords} title="对局时间线">
              <div className="r-row">
                <button
                  type="button"
                  className="r-ghost"
                  onClick={() => setAscending((v) => !v)}
                >
                  <ArrowDownUp size={14} />
                  {ascending ? "按开局顺序（早→晚）" : "按最新优先（晚→早）"}
                </button>
                <More to="week">战绩周报</More>
              </div>
            </Heading>

            <div className="r-timeline">
              {timelineRows.map((m, idx) => {
                // 同图连打只在连续首局展示缩略图（反重力 DailyBriefingScreen 经典交互）
                const showArt = idx === 0 || timelineRows[idx - 1].mapId !== m.mapId;
                const tag = matchTag(m);
                return (
                  <button
                    key={m.roomId}
                    type="button"
                    className="r-tl-row"
                    data-result={m.result}
                    onClick={() => openMatch(m)}
                  >
                    <span className="r-tl-time r-mono">{clockTime(m.eventTimeUnix)}</span>
                    <span className="r-tl-rail" aria-hidden="true">
                      <span className="r-tl-dot" />
                    </span>
                    <span className="r-tl-art" data-shown={showArt || undefined}>
                      {showArt && <Picture path={mapArt(m.mapId)} sizes="72px" />}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span className="r-game-title" style={{ fontSize: 13.5 }}>
                        <b>{mapName(m.mapId)}</b>
                        <span className="r-badge">{difficulty(m)}</span>
                        {m.finished && m.rank === 1 && (
                          <span className="r-badge" data-tone="mvp">
                            MVP
                          </span>
                        )}
                        {tag === "带飞局" && (
                          <span className="r-badge" data-tone="carry">
                            带飞局
                          </span>
                        )}
                        {tag === "实力局" && (
                          <span className="r-badge" data-tone="strong">
                            实力局
                          </span>
                        )}
                      </span>
                      <small className="r-mono">
                        {modes[m.mode]} · 用时 {duration(m.durationSec)}
                        {m.detail ? ` · Boss ${amount(m.detail.bossDamage)}` : ""}
                      </small>
                    </span>
                    <span className="r-game-result">
                      <span
                        className="r-badge"
                        data-tone={m.result === "WIN" ? "win" : m.result === "LOSS" ? "loss" : "unfinished"}
                      >
                        {matchOutcomeLabel(m)}
                      </span>
                      <small className="r-mono" style={{ color: "var(--r-text-2)" }}>
                        {amount(m.score, library.prefs.compactScores)}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <section className="r-card">
          <Empty action={<More to="history">浏览历史战绩</More>}>
            {dayLabel(day)} 没有可统计的对局（本地共 {account.matches.length} 场）
          </Empty>
        </section>
      )}
    </div>
  );
}

export function Weekly() {
  const { account, today, catalog, library } = usePanel();
  const thisMonday = monday(today);
  const [weekStart, setWeekStart] = useState(thisMonday - 7);
  const [modeTab, setModeTab] = useState("僵尸猎场");

  const rows = useMemo(
    () =>
      account.matches.filter((m) => {
        const d = dayNumber(m.eventTimeUnix);
        return d >= weekStart && d < weekStart + 7 && countable(m);
      }),
    [account.matches, weekStart],
  );
  const stats = useMemo(() => summarize(rows), [rows]);
  const frequent = useMemo(() => groupMaps(rows)[0], [rows]);

  const dailyCounts = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = weekStart + i;
        return { day: d, label: "一二三四五六日"[i], count: rows.filter((m) => dayNumber(m.eventTimeUnix) === d).length };
      }),
    [rows, weekStart],
  );
  const maxDaily = Math.max(1, ...dailyCounts.map((d) => d.count));

  const topWeapons = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of rows) {
      for (const id of m.detail?.weaponIds?.split("|") ?? []) {
        if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, count]) => ({
        id,
        count,
        item: catalog.weapons.find((w) => w.id === id || w.skins.includes(id)),
      }));
  }, [rows, catalog]);

  const selectedModeKey: Mode = modeTab === "僵尸猎场" ? "HUNT" : modeTab === "塔防" ? "TOWER" : "TIME_HUNT";
  const modeMaps = useMemo(
    () => groupMaps(rows.filter((m) => m.mode === selectedModeKey)),
    [rows, selectedModeKey],
  );

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={CalendarRange} title={`${dayLabel(weekStart).slice(5)} 至 ${dayLabel(weekStart + 6).slice(5)}`}>
          <div className="r-wrap">
            <div className="r-chips">
              {[
                { label: "本周", val: thisMonday },
                { label: "上周", val: thisMonday - 7 },
                { label: "前两周", val: thisMonday - 14 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="r-chip"
                  aria-pressed={weekStart === preset.val}
                  onClick={() => setWeekStart(preset.val)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <DateControls day={weekStart} week set={setWeekStart} />
          </div>
        </Heading>
      </section>

      {weekStart < thisMonday && <OfficialWeek key={weekStart} date={dayLabel(weekStart + 6).replaceAll("-", "")} />}
      <section className="r-card r-stack">
        <Heading icon={CalendarDays} title="本地战绩周报" />
        {!rows.length ? (
          <Empty action={<More to="history">浏览全部战绩</More>}>该周暂无猎场、塔防或时空追猎对局</Empty>
        ) : (
          <>
            <div className="r-scene r-detail-banner">
              <Picture path={mapArt(frequent[0])} sizes="1200px" />
              <div>
                <small style={{ color: "#cfd4df" }}>本周最常游玩</small>
                <h3>{mapName(frequent[0])}</h3>
                <p style={{ fontSize: 13, color: "#dce0ea" }}>
                  共游玩 {frequent[1].length} 场 · 最快通关 {summarize(frequent[1]).fastest}
                </p>
              </div>
            </div>

            <Metrics
              columns={4}
              items={[
                { label: "本周总场次", value: `${stats.total} 场`, tone: "accent" },
                { label: "游戏时长", value: formatBriefingPlaytime(stats.seconds) },
                { label: "通关率", value: stats.rate, sub: `${stats.wins} 胜 ${stats.losses} 负` },
                { label: "MVP / 带飞 / 实力", value: `${stats.mvp} / ${stats.carry} / ${stats.strong}` },
              ]}
            />
          </>
        )}
      </section>

      {rows.length > 0 && (
        <>
          <div className="r-halves">
            <section className="r-card r-stack-sm">
              <Heading icon={CalendarDays} title="每日场次" />
              <div className="r-days-strip">
                {dailyCounts.map((item) => (
                  <a
                    key={item.day}
                    href={`#day/${dayLabel(item.day)}`}
                    className="r-day-pill"
                    style={{ justifyContent: "flex-end", minHeight: 96 }}
                    title={`${dayLabel(item.day)} · ${item.count} 场`}
                  >
                    <span className="r-spark-track" style={{ height: 42 }}>
                      <span
                        className="r-spark-bar"
                        style={{
                          height: item.count ? `${Math.max(18, Math.round((item.count / maxDaily) * 100))}%` : "3px",
                          background: item.count ? "var(--r-accent)" : "rgba(255,255,255,0.1)",
                        }}
                      />
                    </span>
                    <small>周{item.label}</small>
                    <span className="r-day-count r-mono">{item.count} 场</span>
                  </a>
                ))}
              </div>
              <ModeBreakdown rows={rows} />
            </section>

            <section className="r-card r-stack-sm">
              <Heading icon={Trophy} title="本周数据与常用武器">
                <span className="r-note">{stats.details} 场含详情</span>
              </Heading>
              <Metrics
                columns={2}
                items={[
                  ["本周总积分", amount(stats.score, library.prefs.compactScores)],
                  ["总击杀", amount(stats.kills)],
                  ["场均 Boss 伤害", amount(stats.avgBoss)],
                  ["场均金币", amount(stats.avgCoins)],
                ]}
              />
              {topWeapons.length > 0 ? (
                <div className="r-stack-sm">
                  <small>本周常用武器</small>
                  <div className="r-wrap">
                    {topWeapons.map((w) => (
                      <span key={w.id} className="r-row">
                        <Gear id={w.id} item={w.item} />
                        <span className="r-note r-mono">×{w.count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="r-note">暂无含配装详情的对局，导入带详情的战绩后可统计常用武器。</p>
              )}
            </section>
          </div>

          <section className="r-card r-stack">
            <Heading icon={MapPinned} title="分模式地图周总结">
              <Segments
                label="周报地图模式"
                items={["僵尸猎场", "塔防", "时空追猎"]}
                value={modeTab}
                set={setModeTab}
              />
            </Heading>

            {modeMaps.length > 0 ? (
              <div className="r-halves">
                {modeMaps.map(([mapId, games]) => {
                  const s = summarize(games);
                  return (
                    <div
                      key={mapId}
                      className="r-stack-sm"
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        background: "var(--r-inset)",
                        border: "1px solid var(--r-line)",
                      }}
                    >
                      <div className="r-between">
                        <strong style={{ fontSize: 15 }}>{mapName(mapId)}</strong>
                        <span className="r-badge" data-tone="accent">
                          {games.length} 场 · {s.rate}
                        </span>
                      </div>
                      <Metrics
                        columns={3}
                        items={[
                          ["通关", `${s.wins} 次`],
                          ["耗时", formatBriefingPlaytime(s.seconds)],
                          ["最快通关", s.fastest],
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>本周暂无{modeTab}对局</Empty>
            )}
          </section>
        </>
      )}
    </div>
  );
}
