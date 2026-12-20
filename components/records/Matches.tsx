import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp, Bookmark, Calculator, ChevronRight, Info, Layers3, Pin, RotateCcw,
  Search, Shield, SlidersHorizontal, Timer, X,
} from "lucide-react";
import {
  amount, ATTACK_TIER_MIN_COIN, computeCompositeScores, dateTime, DAY, difficulty,
  difficultyMatches, difficultyOptionsForMode, difficultyRaw, duration, economicConversion, findPreviousSameRun,
  mapArt, mapName, matchOutcomeLabel, matchTag, modes, percent, selfPerformanceOf,
  summarize, tierMultiplierText, type CompositeScoreBreakdown, type Match, type MatchDetail, type Mode,
} from "@/lib/records/model";
import { canQuery, needsTeamDetail } from "@/lib/records/sync";
import { isLegacyVault } from "@/lib/records/local";
import { Choice, Empty, Gear, Heading, Metrics, Picture, Segments, usePanel } from "./shared";
import { QueryForm } from "./QueryForm";
import { PlayerBattle, PlayerName, useRoster, WeaponGroups } from "./MatchExtras";

function Mark({ match, pin = false }: { match: Match; pin?: boolean }) {
  const { account, update } = usePanel();
  const key = pin ? "pinned" : "favorites";
  const active = account[key].includes(match.roomId);
  const label = (active ? "取消" : "") + (pin ? "置顶" : "收藏");
  const Icon = pin ? Pin : Bookmark;
  return (
    <button
      type="button"
      className="r-mark"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={() =>
        update({
          [key]: active
            ? account[key].filter((id) => id !== match.roomId)
            : [...account[key], match.roomId],
        })
      }
    >
      <Icon size={15} fill={active ? "currentColor" : "none"} />
    </button>
  );
}

export function MatchRows({ rows, marks = false }: { rows: Match[]; marks?: boolean }) {
  const { openMatch, library } = usePanel();
  if (!rows.length) return <Empty>暂无对局数据</Empty>;

  return (
    <div className="r-list">
      {rows.map((m) => {
        const tag = matchTag(m);
        const isMvp = m.finished && m.rank === 1;
        const isMecha = m.mode === "MECHA";
        const outcomeTone = isMecha
          ? m.finished
            ? "accent"
            : "unfinished"
          : m.result === "WIN"
            ? "win"
            : m.result === "LOSS"
              ? "loss"
              : "unfinished";

        return (
          <div
            className="r-game"
            key={m.roomId}
            data-result={m.result}
            data-mecha={isMecha || undefined}
          >
            <button type="button" className="r-game-main" onClick={() => openMatch(m)}>
              <span className="r-thumb">
                <Picture path={mapArt(m.mapId)} sizes="96px" />
              </span>

              <span className="r-game-info">
                <span className="r-game-title">
                  <b>{mapName(m.mapId)}</b>
                  <span className="r-badge">{difficulty(m)}</span>
                  {isMvp && (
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
                  {m.detail?.isRogueMatch && (
                    <span className="r-badge" data-tone="accent">
                      超限
                    </span>
                  )}
                </span>
                <span className="r-game-meta">
                  <span>{modes[m.mode]}</span>
                  <span>·</span>
                  <span className="r-mono">{dateTime(m.eventTimeUnix)}</span>
                  <span>·</span>
                  <span className="r-mono">{duration(m.durationSec)}</span>
                </span>
              </span>

              <span className="r-game-boss">
                {m.detail && m.mode === "HUNT" ? (
                  <>
                    <b className="r-mono">{amount(m.detail.bossDamage)}</b>
                    <small>Boss 伤害</small>
                  </>
                ) : (
                  <>
                    <b className="r-mono" style={{ color: "var(--r-muted)" }}>
                      —
                    </b>
                    <small>{m.mode === "HUNT" ? "无详情" : "—"}</small>
                  </>
                )}
              </span>

              <span className="r-game-score">
                <b className="r-mono">{amount(m.score, library.prefs.scoreUnits.history ?? library.prefs.compactScores)}</b>
                <small>积分</small>
              </span>

              <span className="r-game-result">
                <span className="r-badge" data-tone={outcomeTone}>
                  {matchOutcomeLabel(m)}
                </span>
                <small className="r-mono">
                  {m.rank > 0 ? `#${m.rank}` : "—"} · {m.kills} 杀
                </small>
              </span>

              {!marks && <ChevronRight size={15} style={{ color: "var(--r-muted)" }} />}
            </button>

            {marks && (
              <div className="r-marks">
                <Mark match={m} pin />
                <Mark match={m} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const DATE_RANGES: Record<string, number> = {
  今天: 0,
  最近三天: 3,
  最近一周: 7,
  最近一个月: 30,
};

const RESULT_OPTIONS = [
  "全部场次",
  "仅显示胜利",
  "仅显示失败",
  "中途退出",
  "仅显示收藏",
  "仅显示置顶",
  "带飞局",
  "实力局",
  "MVP",
] as const;

const SORT_OPTIONS = ["最新优先", "积分最高", "Boss 伤害最高", "通关最快"] as const;
type SortKey = (typeof SORT_OPTIONS)[number];

export function History() {
  const { account, library, catalog, today, details } = usePanel();
  const [modeLabel, setModeLabel] = useState("全部模式");
  const [mapFilter, setMapFilter] = useState("全部地图");
  const [diffFilter, setDiffFilter] = useState("全部难度");
  const [dateFilter, setDateFilter] = useState("全部日期");
  const [resultFilter, setResultFilter] = useState<string>("全部场次");
  const [sortBy, setSortBy] = useState<SortKey>("最新优先");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(20);

  const source = useMemo(
    () => account.matches.filter((m) => !library.prefs.hideMecha || m.mode !== "MECHA"),
    [account.matches, library.prefs.hideMecha],
  );

  const modeTabs = useMemo(() => {
    const present = new Set(source.map((m) => m.mode));
    const ordered: Mode[] = ["HUNT", "TOWER", "TIME_HUNT", "MECHA", "UNKNOWN"];
    return ["全部模式", ...ordered.filter((m) => present.has(m)).map((m) => modes[m])];
  }, [source]);

  const activeMode: Mode | null = useMemo(() => {
    const entry = (Object.entries(modes) as [Mode, string][]).find(([, label]) => label === modeLabel);
    return entry ? entry[0] : null;
  }, [modeLabel]);

  const modeSubset = useMemo(
    () => (activeMode ? source.filter((m) => m.mode === activeMode) : source),
    [source, activeMode],
  );

  // 按场次排序的地图选项（与 MatchFilter.kt availableMaps 对齐）
  const mapOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of modeSubset) {
      const name = mapName(m.mapId);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return ["全部地图", ...sorted.map(([name]) => name)];
  }, [modeSubset]);

  // 按模式展示官方难度档位 + 数据中实际出现的额外难度
  const diffOptions = useMemo(() => {
    const base = [...difficultyOptionsForMode(activeMode)];
    const presentBuckets = new Set(modeSubset.map((m) => difficulty(m)));
    const ordered = base.filter((d) => presentBuckets.has(d));
    for (const b of presentBuckets) {
      if (!ordered.includes(b)) ordered.push(b);
    }
    return ["全部难度", ...ordered];
  }, [activeMode, modeSubset]);

  const weaponNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of catalog.weapons) {
      map.set(w.id, w.name);
      for (const skin of w.skins) map.set(skin, w.name);
    }
    return map;
  }, [catalog.weapons]);

  const pinned = useMemo(() => new Set(account.pinned), [account.pinned]);
  const favorites = useMemo(() => new Set(account.favorites), [account.favorites]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff =
      dateFilter === "全部日期"
        ? 0
        : (today - (DATE_RANGES[dateFilter] ?? 0) + (dateFilter === "今天" ? 0 : 1)) * DAY - 28800;

    return modeSubset.filter((m) => {
      if (mapFilter !== "全部地图" && mapName(m.mapId) !== mapFilter) return false;
      if (diffFilter !== "全部难度" && !difficultyMatches(m, diffFilter)) return false;
      if (dateFilter !== "全部日期" && (m.eventTimeUnix <= 0 || m.eventTimeUnix < cutoff)) return false;

      if (resultFilter === "仅显示胜利" && m.result !== "WIN") return false;
      if (resultFilter === "仅显示失败" && m.result !== "LOSS") return false;
      if (resultFilter === "中途退出" && m.result !== "UNFINISHED") return false;
      if (resultFilter === "仅显示收藏" && !favorites.has(m.roomId)) return false;
      if (resultFilter === "仅显示置顶" && !pinned.has(m.roomId)) return false;
      if (resultFilter === "MVP" && !(m.finished && m.rank === 1)) return false;

      if (q) {
        const weaponNames = (m.detail?.weaponIds?.split("|") ?? [])
          .map((id) => weaponNameById.get(id) ?? "")
          .join(" ");
        const haystack = `${mapName(m.mapId)} ${difficulty(m)} ${difficultyRaw(m.subModeType)} ${modes[m.mode]} ${m.roomId} ${weaponNames}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [modeSubset, mapFilter, diffFilter, dateFilter, resultFilter, query, today, favorites, pinned, weaponNameById]);

  const ranked = useMemo(() => {
    const copy = candidates.slice();
    copy.sort((a, b) => {
      const pinDiff = Number(pinned.has(b.roomId)) - Number(pinned.has(a.roomId));
      if (pinDiff !== 0) return pinDiff;
      if (sortBy === "积分最高") return b.score - a.score || b.eventTimeUnix - a.eventTimeUnix;
      if (sortBy === "Boss 伤害最高") {
        return (b.detail?.bossDamage ?? -1) - (a.detail?.bossDamage ?? -1) || b.eventTimeUnix - a.eventTimeUnix;
      }
      if (sortBy === "通关最快") {
        const aTime = a.result === "WIN" && a.durationSec > 0 ? a.durationSec : Number.MAX_SAFE_INTEGER;
        const bTime = b.result === "WIN" && b.durationSec > 0 ? b.durationSec : Number.MAX_SAFE_INTEGER;
        return aTime - bTime || b.eventTimeUnix - a.eventTimeUnix;
      }
      return b.eventTimeUnix - a.eventTimeUnix || b.roomId.localeCompare(a.roomId);
    });
    return copy;
  }, [candidates, pinned, sortBy]);

  // 带飞局和实力局依赖详情。标签尚未算出时，也检查筛选范围内的当前页，避免空列表永远无法补查。
  const tagFilter = resultFilter === "带飞局" || resultFilter === "实力局";
  const filtered = useMemo(() => tagFilter ? candidates.filter(m => matchTag(m) === resultFilter) : candidates,
    [tagFilter, candidates, resultFilter]);
  const sorted = useMemo(() => tagFilter ? ranked.filter(m => matchTag(m) === resultFilter) : ranked,
    [tagFilter, ranked, resultFilter]);
  const visible = sorted.slice(0, limit);
  const rooms = new Set(visible.map(m => m.roomId));
  if (tagFilter) for (const m of ranked.slice(0, limit)) rooms.add(m.roomId);
  const roomIds = [...rooms].join(",");
  const { setVisible } = details;
  useEffect(() => {
    setVisible(roomIds);
    return () => setVisible("");
  }, [roomIds, setVisible]);
  const stats = useMemo(() => summarize(filtered), [filtered]);
  const hasActiveFilter =
    modeLabel !== "全部模式" ||
    mapFilter !== "全部地图" ||
    diffFilter !== "全部难度" ||
    dateFilter !== "全部日期" ||
    resultFilter !== "全部场次" ||
    sortBy !== "最新优先" ||
    query.trim() !== "";

  function reset() {
    setModeLabel("全部模式");
    setMapFilter("全部地图");
    setDiffFilter("全部难度");
    setDateFilter("全部日期");
    setResultFilter("全部场次");
    setSortBy("最新优先");
    setQuery("");
    setLimit(20);
  }

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={SlidersHorizontal} title="历史战绩">
          <div className="r-wrap">
            <div className="r-row">
              <ArrowDownUp size={14} style={{ color: "var(--r-muted)" }} />
              <Choice
                label="排序方式"
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={(v) => setSortBy(v as SortKey)}
              />
            </div>
            {hasActiveFilter && (
              <button type="button" className="r-btn" onClick={reset}>
                <RotateCcw size={14} />
                重置筛选
              </button>
            )}
          </div>
        </Heading>

        <Segments
          label="按模式筛选"
          items={modeTabs}
          value={modeLabel}
          set={(v) => {
            setModeLabel(v);
            setMapFilter("全部地图");
            setDiffFilter("全部难度");
            setLimit(20);
          }}
        />

        <div className="r-filter-bar">
          <div className="r-search-box">
            <Search size={15} />
            <input
              type="search"
              aria-label="搜索地图、武器或房间号"
              placeholder="搜地图 / 难度 / 武器 / 房间号…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(20);
              }}
            />
          </div>
          <Choice
            label="地图"
            value={mapOptions.includes(mapFilter) ? mapFilter : "全部地图"}
            options={mapOptions}
            onChange={(v) => {
              setMapFilter(v);
              setLimit(20);
            }}
          />
          <Choice
            label="难度"
            value={diffOptions.includes(diffFilter) ? diffFilter : "全部难度"}
            options={diffOptions}
            onChange={(v) => {
              setDiffFilter(v);
              setLimit(20);
            }}
          />
          <Choice
            label="日期范围"
            value={dateFilter}
            options={["全部日期", ...Object.keys(DATE_RANGES)]}
            onChange={(v) => {
              setDateFilter(v);
              setLimit(20);
            }}
          />
          <Choice
            label="场次条件"
            value={resultFilter}
            options={RESULT_OPTIONS}
            onChange={(v) => {
              setResultFilter(v);
              setLimit(20);
            }}
          />
        </div>

        <Metrics
          columns={4}
          items={[
            { label: "匹配场次", value: `${filtered.length} 场`, sub: `已缓存 ${stats.details} 场详情` },
            { label: "通关率", value: stats.rate, sub: `${stats.wins} 胜 / ${stats.losses} 负`, tone: "accent" },
            { label: "MVP / 实力 / 带飞", value: `${stats.mvp} / ${stats.strong} / ${stats.carry}`, sub: "含详情统计" },
            { label: "最快通关", value: stats.fastest, sub: `累计 ${duration(stats.seconds)}` },
          ]}
        />
      </section>

      <section className="r-card r-stack">
        {details.remaining > 0 ? (
          <p className="r-note" role="status">正在补查猎场详情，剩余 {details.remaining} 场</p>
        ) : (details.error || details.unavailable > 0) && (
          <div className="r-wrap r-note" role="status">
            <span>{details.error || `有 ${details.unavailable} 场暂未取得完整队伍数据。`}</span>
            <button type="button" className="r-more" onClick={details.retry}>重试补查</button>
          </div>
        )}
        {sorted.length > 0 ? (
          <>
            <MatchRows rows={visible} marks />
            {limit < sorted.length && (
              <button
                type="button"
                className="r-btn r-block"
                onClick={() => setLimit((n) => n + 20)}
              >
                加载更多 · 剩余 {sorted.length - limit} 场
              </button>
            )}
          </>
        ) : (
          <Empty
            action={
              account.matches.length ? (
                <button type="button" className="r-btn" onClick={reset}>
                  重置筛选
                </button>
              ) : (
                <a href="#data" className="r-primary">
                  导入战绩
                </a>
              )
            }
          >
            {account.matches.length ? "当前筛选条件下没有匹配对局" : "本地还没有任何对局记录"}
          </Empty>
        )}
        {tagFilter && limit >= sorted.length && limit < ranked.length && ranked.slice(limit).some(m => !m.detail && m.finished && m.mode === "HUNT") &&
          canQuery() && account.sync && account.vault && (
            <button type="button" className="r-btn r-block" onClick={() => setLimit(n => n + 20)}>
              继续检查更早对局的标签
            </button>
          )}
      </section>
    </div>
  );
}

function TeamSection({ match, detail: d, scores, showExtra }: {
  match: Match; detail: MatchDetail; scores: CompositeScoreBreakdown[]; showExtra: boolean;
}) {
  const { button, roster } = useRoster(match);
  if (!showExtra) return d.players ? (
    <div className="r-stack-sm">
      <Heading icon={Shield} title="全队战斗数据">{button}</Heading>
      {d.players.map((p, i) => <details key={i} className="r-fold">
        <summary>
          <span className="r-fold-label">
            <ChevronRight size={14} className="r-fold-caret" />
            {p.rank ? `#${p.rank} · ` : ""}
            <PlayerName person={roster?.[i]} fallback={p.isSelf ? "本人" : `队友 ${i + 1}`} />
          </span>
        </summary>
        <div className="r-fold-body r-stack-sm" style={{ paddingBlock: 10 }}>
          <PlayerBattle player={p} seconds={match.durationSec} />
        </div>
      </details>)}
    </div>
  ) : null;
  const rest = Math.max(0, d.teamBossDamage - d.bossDamage - d.rivalBossDamage);
  const summary = [
    { name: "本人", damage: d.bossDamage },
    ...(d.rivalBossDamage > 0 ? [{ name: "最高队友", damage: d.rivalBossDamage }] : []),
    ...(rest > 0 ? [{ name: "其余队友合计", damage: rest }] : []),
  ];
  return (
    <div className="r-stack-sm">
      <Heading icon={Shield} title={d.players ? "全队综合评分" : "队伍 Boss 伤害分布"}>
        {button}
        <span className="r-note">{d.playerCount} 人小队 · 合计 {amount(d.teamBossDamage)}</span>
      </Heading>
      {d.players ? (
        <div className="r-team">
          <div className="r-team-row r-team-header">
            <span>官方排名</span>
            <span>Boss 伤害 / 占比</span>
            <span>金币</span>
            <span>综合分</span>
          </div>
          {d.players.map((player, i) => {
            const s = scores[i];
            const score = s.score?.toFixed(2) ?? "—";
            const share = percent(s.bossDamage, s.teamBossDamage);
            return (
              <details key={i} data-self={player.isSelf || undefined}>
                <summary className="r-team-row">
                  <span>
                    <small>{player.rank > 0 ? `#${player.rank}` : "—"}</small>
                    <PlayerName person={roster?.[i]} fallback={player.isSelf ? "本人" : `队友 ${i + 1}`} />
                  </span>
                  <span className="r-team-damage">
                    <span>{amount(s.bossDamage)}</span>
                    <small>{share}</small>
                    <span className="r-meter"><i style={{ width: `${s.damageShare * 100}%` }} /></span>
                  </span>
                  <span>{amount(s.coin)}</span>
                  <b>{score}<ChevronRight size={13} /></b>
                </summary>
                <div className="r-formula-box">
                  <PlayerBattle player={player} seconds={match.durationSec} />
                  <span>金币 {amount(s.coin, false)} · 攻击力档位 {s.tierPercent}% · 经济转化 {economicConversion(s.bossDamage, s.coin)}</span>
                  <span>伤害占比 P = {amount(s.bossDamage, false)} ÷ {amount(s.teamBossDamage, false)} = {share}</span>
                  <span>档位修正效率 E = {amount(s.bossDamage, false)} ÷ {tierMultiplierText(s.tierPercent)} ≈ {amount(Math.round(s.efficiency), false)}</span>
                  <span>全队最高效率 {amount(Math.round(s.maxEfficiency), false)}</span>
                  <strong>{s.score === null ? "缺少有效的 Boss 伤害或金币，本局不计分。" : `综合分 √(P × E ÷ 全队最高效率) = ${score}`}</strong>
                </div>
              </details>
            );
          })}
          <small>按官方名次排列，点击队员查看战斗数据、配装和算式。名单仅供本次查看。</small>
        </div>
      ) : (
        <>
          {summary.map(row => (
            <div className="r-damage" key={row.name}>
              <span>{row.name}</span>
              <div className="r-meter">
                <i style={{ width: percent(row.damage, d.teamBossDamage), background: row.name === "本人" ? undefined : "var(--r-muted)" }} />
              </div>
              <b>{amount(row.damage)}</b>
              <small>{percent(row.damage, d.teamBossDamage)}</small>
            </div>
          ))}
          <p className="r-note">本局只有伤害汇总，缺少队员明细，暂时无法计算综合分。</p>
        </>
      )}
    </div>
  );
}

export function MatchDialog({ match: m, close }: { match: Match; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { catalog, demo, library, account } = usePanel();
  const [showFormula, setShowFormula] = useState(false);

  const d = m.detail;
  const canLoad = canQuery() && !demo && account.vault && !isLegacyVault(account.vault) && account.sync;
  const scores = useMemo(() => computeCompositeScores(d?.players ?? []), [d?.players]);
  const self = scores[d?.players?.findIndex(p => p.isSelf) ?? -1];
  const weapons = d?.weaponIds?.split("|").filter(Boolean) ?? [];
  const plugins = d?.pluginIds?.split("|").filter(Boolean) ?? [];
  const showExtra = m.mode !== "TOWER" && m.mode !== "TIME_HUNT" && m.mode !== "MECHA";
  const tag = matchTag(m);
  const isMvp = m.finished && m.rank === 1;
  const previous = useMemo(() => findPreviousSameRun(account.matches, m), [account.matches, m]);
  const deltaSec = previous ? m.durationSec - previous.durationSec : 0;
  const perf = useMemo(() => (d ? selfPerformanceOf(d, m.durationSec) : null), [d, m.durationSec]);
  const rawDiff = difficultyRaw(m.subModeType);
  const bucketDiff = difficulty(m);
  const diffLabel = rawDiff === bucketDiff ? bucketDiff : `${bucketDiff} · ${rawDiff}`;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="r-dialog"
      aria-label="对局详情"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="r-dialog-head">
        <div className="r-row">
          <h2>{demo ? "演示 · 对局详情" : "对局详情"}</h2>
          <span className="r-note r-mono">#{m.roomId.slice(-8)}</span>
        </div>
        <div className="r-row">
          <Mark match={m} pin />
          <Mark match={m} />
          <button type="button" className="r-mark" onClick={close} aria-label="关闭详情">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="r-dialog-body">
        <div className="r-scene r-detail-banner">
          <Picture path={mapArt(m.mapId)} sizes="760px" />
          <div className="r-wrap">
            <span className="r-badge">{modes[m.mode]}</span>
            <span className="r-badge">{diffLabel}</span>
            {isMvp && (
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
            {d?.isRogueMatch && (
              <span className="r-badge" data-tone="accent">
                超限对局
              </span>
            )}
          </div>
          <div className="r-between">
            <h3>{mapName(m.mapId)}</h3>
            <span
              className="r-badge"
              data-tone={
                m.mode === "MECHA"
                  ? "accent"
                  : m.result === "WIN"
                    ? "win"
                    : m.result === "LOSS"
                      ? "loss"
                      : "unfinished"
              }
            >
              {matchOutcomeLabel(m)}
            </span>
          </div>
          <div className="r-wrap" style={{ fontSize: 12.5, color: "#d4d8e2" }}>
            <span className="r-mono">{dateTime(m.eventTimeUnix)}</span>
            <span>·</span>
            <span className="r-mono">用时 {duration(m.durationSec)}</span>
            {previous && deltaSec !== 0 && (
              <span
                className="r-badge"
                data-tone={deltaSec < 0 ? "win" : "loss"}
                title={`同图同难度上次通关用时 ${duration(previous.durationSec)}`}
              >
                比上次通关{deltaSec < 0 ? "快" : "慢"} {duration(Math.abs(deltaSec))}
              </span>
            )}
          </div>
        </div>

        <Metrics
          columns={4}
          items={[
            { label: "积分", value: amount(m.score, library.prefs.scoreUnits.detail ?? library.prefs.compactScores), tone: "accent" },
            { label: "击杀", value: m.kills.toLocaleString("zh-CN") },
            { label: "死亡 / 助攻", value: `${m.deaths} / ${m.assists}` },
            { label: "本局排名", value: m.rank > 0 ? `#${m.rank}` : "—" },
          ]}
        />

        {!d ? (
          canLoad ? (
            <QueryForm match={m} />
          ) : (
            <Empty action={canQuery() && !demo && <a href="#accounts" className="r-btn">前往账号管理</a>}>
              {canQuery() && !demo
                ? "仅有列表记录。保存凭证并同步一次后，可补查单局详情。"
                : "仅有列表记录。导入带详情的战绩 JSON 后可查看伤害和配装。"}
            </Empty>
          )
        ) : (
          <>
            {showExtra && perf && (
              <div className="r-stack-sm">
                <Heading icon={Calculator} title="伤害与经济效率">
                  <button
                    type="button"
                    className="r-ghost"
                    aria-expanded={showFormula}
                    onClick={() => setShowFormula((v) => !v)}
                  >
                    <Info size={14} />
                    {showFormula ? "收起档位算式" : "档位与综合分说明"}
                  </button>
                </Heading>

                <Metrics
                  columns={4}
                  items={[
                    {
                      label: "Boss 伤害",
                      value: amount(d.bossDamage),
                      sub: d.teamBossDamage > 0 ? `占全队 ${percent(d.bossDamage, d.teamBossDamage)}` : undefined,
                      tone: "accent",
                    },
                    { label: "小怪伤害", value: amount(d.mobDamage) },
                    { label: "本局金币", value: amount(d.coin) },
                    { label: "分均经济 (万)", value: perf.cpm },
                  ]}
                />

                <Metrics
                  columns={self ? 4 : 3}
                  items={[
                    { label: "攻击力档位 L", value: `${perf.tierPercent}%`, sub: `${perf.tierMultiplier} 倍` },
                    {
                      label: "档位修正效率 E",
                      value: perf.efficiency > 0 ? amount(Math.round(perf.efficiency)) : "—",
                      sub: "Boss 伤害 ÷ L",
                    },
                    { label: "经济转化", value: perf.conversion, sub: "Boss 伤害 ÷ 金币" },
                    ...(self ? [{ label: "本人综合分", value: self.score?.toFixed(2) ?? "—", tone: "accent" as const }] : []),
                  ]}
                />

                {showFormula && (
                  <div className="r-formula-box">
                    <div className="r-formula-step">
                      <b>1.</b>
                      <span>
                        金币 → 攻击力档位 L：本局金币 <span className="r-mono">{d.coin.toLocaleString("zh-CN")}</span>{" "}
                        对应 <span className="r-mono">{perf.tierPercent}%</span>（{perf.tierMultiplier} 倍）
                        {d.coin < ATTACK_TIER_MIN_COIN ? `；低于 ${ATTACK_TIER_MIN_COIN} 按最低档 25% 计` : ""}。
                      </span>
                    </div>
                    <div className="r-formula-step">
                      <b>2.</b>
                      <span>
                        档位修正效率 E = B ÷ L：<span className="r-mono">{d.bossDamage.toLocaleString("zh-CN")}</span>{" "}
                        ÷ {perf.tierMultiplier} ={" "}
                        <span className="r-mono">{Math.round(perf.efficiency).toLocaleString("zh-CN")}</span>。
                      </span>
                    </div>
                    <div className="r-formula-step">
                      <b>3.</b>
                      <span>
                        Boss 伤害占比 P = B ÷ ΣB：<span className="r-mono">{percent(d.bossDamage, d.teamBossDamage)}</span>
                        。
                      </span>
                    </div>
                    <div className="r-formula-step">
                      <b>4.</b>
                      <span>
                        综合分 S = √(P × E ÷ 全队最高效率)，取值 0 到 1。
                        {self
                          ? `本局全队最高效率为 ${amount(Math.round(self.maxEfficiency), false)}，本人综合分 ${self.score?.toFixed(2) ?? "—"}。`
                          : "补齐队员明细后可计算综合分。"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(d.players || d.teamBossDamage > 0) && <TeamSection match={m} detail={d} scores={scores} showExtra={showExtra} />}
            {canLoad && (needsTeamDetail(m) || !d.loadout) && <QueryForm match={m} />}

            {d.partitionCount > 0 && (
              <div className="r-stack-sm">
                <Heading icon={Timer} title="区域用时">
                  <span className="r-note">
                    {d.partitionCount} 个区域 · 合计 {duration(d.partitionTotalSec)}
                  </span>
                </Heading>
                {d.partitions?.length ? (
                  <div className="r-area-list">
                    {d.partitions.map((area, i) => (
                      <div className="r-stack-sm" key={i}>
                        <small>{account.official?.areas[area.id] || `区域 ${area.id || i + 1}`}</small>
                        <b>{duration(area.seconds)}</b>
                        <div className="r-meter">
                          <i style={{ width: percent(area.seconds, d.partitionTotalSec) }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="r-note">当前战绩仅包含区域数量与总耗时汇总。</p>}
              </div>
            )}

            <div className="r-stack-sm">
              <Heading icon={Layers3} title="本局配装" />
              {d.loadout ? <WeaponGroups loadout={d.loadout} /> : <>
              {weapons.length > 0 && (
                <div className="r-wrap">
                  {weapons.map((id, i) => (
                    <Gear
                      key={`${id}-${i}`}
                      id={id}
                      item={catalog.weapons.find((w) => w.id === id || w.skins.includes(id))}
                    />
                  ))}
                </div>
              )}
              {plugins.length > 0 && (
                <div className="r-wrap">
                  {plugins.map((id, i) => (
                    <Gear key={`${id}-${i}`} id={id} item={catalog.plugins.find((p) => p.id === id)} />
                  ))}
                </div>
              )}
              {weapons.length > 1 && plugins.length > 0 && (
                <p className="r-note">插件按导出顺序排列，协议未区分各自挂载的武器。</p>
              )}
              {!weapons.length && !plugins.length && <p className="r-note">本局未记录武器与插件配装。</p>}
              </>}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
