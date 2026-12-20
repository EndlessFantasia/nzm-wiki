import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check, CheckCheck, Circle, ExternalLink, Gem, Layers3, ListChecks, MapPinned, Plus,
  Search, Trash2,
} from "lucide-react";
import {
  amount, buildSeasonMapDistribution, candidates, dateTime, difficulty, duration,
  mapArt, matchOutcomeLabel, modes, percent, seasonDefsForMode, summarize,
  type MapEntryStat,
} from "@/lib/records/model";
import { filterUncompletedSections, isMapCompleted } from "@/lib/records/extras";
import type { Plan as WeaponPlan } from "@/lib/records/local";
import type { QueryMode } from "@/lib/records/query";
import { Choice, Empty, Gear, Heading, Metrics, Picture, Segments, usePanel } from "./shared";
import { MapDropsGrid } from "./ExtrasViews";

const MAP_MODES: readonly { key: QueryMode; label: string }[] = [
  { key: "HUNT", label: "僵尸猎场" },
  { key: "TOWER", label: "塔防" },
  { key: "TIME_HUNT", label: "时空追猎" },
];

function MapMasteryCard({
  entry,
  difficultyColumns,
  showHuntScore,
  flipped,
  backTab,
  onFlipChange,
  onBackTabChange,
}: {
  entry: MapEntryStat;
  difficultyColumns: readonly string[];
  showHuntScore: boolean;
  flipped: boolean;
  backTab: string;
  onFlipChange: (next: boolean) => void;
  onBackTabChange: (tab: string) => void;
}) {
  const { account, openMatch, library, online, extrasState, refreshCollections } = usePanel();

  const countByDiff = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of entry.byDifficulty) map.set(item.name, item.total);
    return map;
  }, [entry.byDifficulty]);

  const art = mapArt(entry.mapId);
  const server = entry.official;
  const hasMatches = entry.total > 0 || !!server?.clears;
  const countLabel = server ? "官方通关" : "本地场次";
  const highRate = entry.winRateNum >= 80 && hasMatches;
  const drops = account.extras?.collections?.[String(entry.mapId)];
  const totalDrops = drops?.length ?? 0;
  const ownedDrops = drops ? drops.filter((d) => d.owned).length : 0;
  const graduated = totalDrops > 0 && ownedDrops === totalDrops;
  const canFlip = hasMatches || totalDrops > 0 || online;

  function openBack() {
    onBackTabChange(totalDrops > 0 ? "收集品" : "难度统计");
    onFlipChange(true);
  }

  function closeBack() {
    onFlipChange(false);
  }

  return (
    <article
      className="r-map-card"
      data-empty={(!hasMatches && totalDrops === 0) || undefined}
      data-flipped={flipped || undefined}
    >
      {art && <Picture path={art} sizes="(max-width: 760px) 100vw, 540px" />}
      {!flipped ? (
        <div key="front" className="r-map-front">

          <div className="r-map-head">
            <div>
              <small style={{ color: "#cfd4df" }}>{modes[entry.mode]}</small>
              <h4>{entry.name}</h4>
            </div>
            <div className="r-map-total">
              {showHuntScore ? (
                <>
                  <div className="r-mono">
                    <strong>{server?.clears ?? entry.total}</strong>
                    <span style={{ color: "rgba(255,255,255,0.45)", margin: "0 3px" }}>/</span>
                    <em>{entry.huntScore}</em>
                  </div>
                  <small style={{ color: "#cfd4df" }}>{countLabel} / {server && !Object.keys(server.counts).length ? "本地积分" : "猎场积分"}</small>
                </>
              ) : (
                <>
                  <div className="r-mono">
                    <strong>{server?.clears ?? entry.total}</strong>
                  </div>
                  <small style={{ color: "#cfd4df" }}>{countLabel}</small>
                </>
              )}
            </div>
          </div>

          <div className="r-diff-cols" aria-label="各难度场次">
            {difficultyColumns.map((col) => {
              const count = server ? server.counts[col] ?? "—" : countByDiff.get(col) ?? 0;
              return (
                <div className="r-diff-cell" key={col} data-zero={count === 0 || undefined}>
                  <span>{col}</span>
                  <strong className="r-mono">{count}</strong>
                </div>
              );
            })}
          </div>

          <div className="r-stack-sm" style={{ gap: 6 }}>
            {totalDrops > 0 ? (
              <>
                <div className="r-between" style={{ fontSize: 12 }}>
                  <span className="r-row" style={{ gap: 6, color: "#d5d9e2" }}>
                    <span>
                      核心收集{" "}
                      <b className="r-mono" style={{ color: graduated ? "var(--r-win)" : "var(--r-accent)" }}>
                        {ownedDrops} / {totalDrops}
                      </b>
                    </span>
                    {graduated ? (
                      <span className="r-badge" data-tone="win">已毕业</span>
                    ) : (
                      hasMatches && <span style={{ color: "#a7acb8" }}>· 通关率 {entry.winRateText}</span>
                    )}
                  </span>
                  <button type="button" className="r-more" onClick={openBack}>
                    收集品与明细
                  </button>
                </div>
                <div className="r-meter" data-tone={graduated ? "win" : undefined}>
                  <i style={{ width: `${Math.round((ownedDrops / totalDrops) * 100)}%` }} />
                </div>
              </>
            ) : (
              <>
                <div className="r-between" style={{ fontSize: 12 }}>
                  <span style={{ color: "#d5d9e2" }}>
                    本地通关率 <b className="r-mono" style={{ color: highRate ? "var(--r-win)" : "var(--r-accent)" }}>{entry.winRateText}</b>
                    {hasMatches && <span style={{ color: "#a7acb8" }}> · 最快 {entry.fastest}</span>}
                  </span>
                  {canFlip ? (
                    <button type="button" className="r-more" onClick={openBack}>
                      明细与对局
                    </button>
                  ) : (
                    <small style={{ color: "#8f95a3" }}>尚未出战</small>
                  )}
                </div>
                <div className="r-meter" data-tone={highRate ? "win" : undefined}>
                  <i style={{ width: `${hasMatches ? entry.winRateNum : 0}%` }} />
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div key="back" className="r-map-back">
          <div className="r-between">
            <h4 className="r-map-back-title">{entry.name}</h4>
            <Segments label="地图明细视角" items={["收集品", "难度统计", "近期对局"]} value={backTab} set={onBackTabChange} />
          </div>

          <div className="r-map-back-body">
            {backTab === "收集品" ? (
              <MapDropsGrid
                drops={drops}
                loaded={Boolean(account.extras?.collectionsLoaded)}
                loading={extrasState.collectionsLoading}
                error={extrasState.collectionsError}
                online={online}
                onRefresh={refreshCollections}
              />
            ) : backTab === "难度统计" ? (
              <div>
                {server && <p className="r-note">官方通关 {server.clears} 次 · {Object.entries(server.counts).map(([k, n]) => `${k} ${n}`).join(" / ") || "暂无难度明细"}</p>}
                <small>{entry.total ? "本地胜负与用时" : "本地暂无对局明细"}</small>
                {entry.byDifficulty.map((item) => (
                  <div className="r-item" key={item.name} style={{ padding: "8px 2px" }}>
                    <span style={{ minWidth: 56, fontWeight: 600 }}>{item.name}</span>
                    <small className="r-mono">
                      {item.wins} 胜 {item.losses} 负 · 最快 {item.fastest}
                    </small>
                    <span className="r-mono" style={{ fontSize: 12.5, color: "var(--r-accent)" }}>
                      均分 {amount(item.avgScore, library.prefs.compactScores)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="r-stack-sm" style={{ gap: 6 }}>
                {!entry.matches.length && <small>暂无本地记录</small>}
                {entry.matches.slice(0, 3).map((m) => (
                  <button
                    type="button"
                    key={m.roomId}
                    onClick={() => openMatch(m)}
                    className="r-between"
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 9,
                      background: "var(--r-inset)",
                      border: "1px solid var(--r-line)",
                      color: "var(--r-text)",
                      textAlign: "left",
                    }}
                  >
                    <span>
                      <b style={{ fontSize: 13 }}>{difficulty(m)}</b>
                      <small className="r-mono">
                        {dateTime(m.eventTimeUnix)} · {duration(m.durationSec)}
                      </small>
                    </span>
                    <span className="r-row">
                      <span
                        className="r-badge"
                        data-tone={m.result === "WIN" ? "win" : m.result === "LOSS" ? "loss" : "unfinished"}
                      >
                        {matchOutcomeLabel(m)}
                      </span>
                      <span className="r-mono" style={{ fontSize: 12.5 }}>
                        {amount(m.score, library.prefs.compactScores)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="r-between r-map-back-foot">
            <span className="r-row" style={{ gap: 6, color: "#d5d9e2" }}>
              {totalDrops > 0 ? (
                <>
                  <span>
                    核心收集{" "}
                    <b className="r-mono" style={{ color: graduated ? "var(--r-win)" : "var(--r-accent)" }}>
                      {ownedDrops} / {totalDrops}
                    </b>
                  </span>
                  {graduated && <span className="r-badge" data-tone="win">已毕业</span>}
                  {server?.clears ? (
                    <span style={{ color: "#a7acb8" }}>· {server.clears} 通关</span>
                  ) : (
                    entry.total > 0 && <span style={{ color: "#a7acb8" }}>· {entry.total} 场</span>
                  )}
                </>
              ) : (
                <span>
                  本地 {entry.total} 场 · 通关率{" "}
                  <b className="r-mono" style={{ color: highRate ? "var(--r-win)" : "var(--r-accent)" }}>
                    {entry.winRateText}
                  </b>
                </span>
              )}
            </span>
            <button type="button" className="r-more" onClick={closeBack}>
              返回封面
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function MapCatalog() {
  const { account, library, setPrefs, officialError } = usePanel();
  const [modeLabel, setModeLabel] = useState("僵尸猎场");
  const [showAllDrops, setShowAllDrops] = useState(false);
  const [flipOverrides, setFlipOverrides] = useState<Record<number, boolean>>({});
  const [tabOverrides, setTabOverrides] = useState<Record<number, string>>({});

  function toggleAllDrops() {
    setShowAllDrops((v) => !v);
    setFlipOverrides({});
    setTabOverrides({});
  }

  const modeKey = MAP_MODES.find((item) => item.label === modeLabel)?.key ?? "HUNT";
  const selectedSeasons = library.prefs.mapSeasons[modeKey] ?? null;
  const hideCompleted = library.prefs.hideCompletedMaps;
  const collections = account.extras?.collections;
  const goldenCount = account.extras?.goldenDropsTotal ?? account.extras?.goldenDrops?.length ?? 0;
  function setSelectedSeasons(value: string[] | null) {
    void setPrefs({ mapSeasons: { ...library.prefs.mapSeasons, [modeKey]: value ?? undefined } });
  }
  const seasonDefs = seasonDefsForMode(modeKey);

  const baseDistribution = useMemo(
    () => buildSeasonMapDistribution(modeKey, account.matches, seasonDefs.length ? selectedSeasons : null, false, account.official?.maps),
    [modeKey, account.matches, account.official, seasonDefs.length, selectedSeasons],
  );
  const { difficultyColumns } = baseDistribution;
  const sections = useMemo(
    () => (hideCompleted ? filterUncompletedSections(baseDistribution.sections, collections) : baseDistribution.sections),
    [baseDistribution.sections, hideCompleted, collections],
  );
  const graduatedCount = useMemo(
    () => baseDistribution.sections.reduce(
      (sum, sec) => sum + sec.entries.filter((e) => isMapCompleted(collections, e.mapId) === true).length,
      0,
    ),
    [baseDistribution.sections, collections],
  );

  const visibleMatches = useMemo(
    () => sections.flatMap((sec) => sec.entries.flatMap((e) => e.matches)),
    [sections],
  );
  const stats = useMemo(() => summarize(visibleMatches), [visibleMatches]);
  const playedMaps = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.entries.filter((e) => e.total > 0 || e.official?.clears).length, 0),
    [sections],
  );
  const totalMaps = useMemo(
    () => sections.reduce((sum, sec) => sum + sec.entries.length, 0),
    [sections],
  );
  const maps = sections.flatMap(section => section.entries);
  const totalHuntScore = maps.reduce((sum, entry) => sum + entry.huntScore, 0);
  const clears = maps.reduce((sum, e) => sum + (e.official?.clears ?? e.wins), 0);

  function toggleSeason(key: string) {
    if (selectedSeasons === null) {
      setSelectedSeasons([key]);
      return;
    }
    if (selectedSeasons.includes(key)) {
      const next = selectedSeasons.filter((k) => k !== key);
      setSelectedSeasons(next.length ? next : null);
    } else {
      const next = [...selectedSeasons, key];
      setSelectedSeasons(next.length === seasonDefs.length ? null : next);
    }
  }

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={MapPinned} title="地图分布">
          <div className="r-wrap">
            <a href="#drops" className="r-btn">
              <Gem size={14} />
              掉落记录
              {goldenCount > 0 && <span className="r-mono">({goldenCount})</span>}
            </a>
            <Segments
              label="选择模式"
              items={MAP_MODES.map((m) => m.label)}
              value={modeLabel}
              set={setModeLabel}
            />
          </div>
        </Heading>

        <div className="r-between">
          {seasonDefs.length > 0 ? (
            <div className="r-chips" role="group" aria-label="按赛季筛选地图">
              <button
                type="button"
                className="r-chip"
                aria-pressed={selectedSeasons === null}
                onClick={() => setSelectedSeasons(null)}
              >
                全部赛季
              </button>
              {seasonDefs.map((def) => (
                <button
                  key={def.key}
                  type="button"
                  className="r-chip"
                  aria-pressed={selectedSeasons !== null && selectedSeasons.includes(def.key)}
                  onClick={() => toggleSeason(def.key)}
                >
                  {def.key}
                </button>
              ))}
            </div>
          ) : (
            <span className="r-note">时空追猎地图按官方顺序排列</span>
          )}

          <div className="r-chips" role="group" aria-label="地图显示开关">
            <button
              type="button"
              className="r-chip"
              aria-pressed={showAllDrops}
              onClick={toggleAllDrops}
            >
              收集视图
            </button>
            <button
              type="button"
              className="r-chip"
              aria-pressed={hideCompleted}
              onClick={() => void setPrefs({ hideCompletedMaps: !hideCompleted })}
            >
              仅看未毕业
              {graduatedCount > 0 && <span className="r-mono">({graduatedCount})</span>}
            </button>
          </div>
        </div>

        <Metrics
          columns={4}
          items={[
            { label: "本地场次", value: `${stats.total} 场`, sub: `覆盖 ${playedMaps} / ${totalMaps} 张图` },
            { label: "总通关", value: `${clears} 次`, sub: `本地通关率 ${stats.rate}`, tone: "win" },
            modeKey === "HUNT"
              ? {
                  label: "猎场总积分",
                  value: totalHuntScore,
                  sub: "英雄×1 · 炼狱×2 · 超限×3 · 折磨×4",
                  tone: "accent",
                }
              : {
                  label: "累计积分",
                  value: amount(stats.score, library.prefs.compactScores),
                  sub: `最快通关 ${stats.fastest}`,
                  tone: "accent",
                },
            { label: "本地时长", value: duration(stats.seconds), sub: `MVP ${stats.mvp} 次` },
          ]}
        />
        {officialError && <p className="r-note">{officialError}</p>}
      </section>

      {sections.length > 0 ? (
        sections.map((section) => (
          <section key={section.key} className="r-stack-sm">
            {section.title && (
              <div className="r-season-heading">
                <h3>{section.title}</h3>
                <span className="r-note">{section.entries.length} 张地图</span>
              </div>
            )}
            <div className="r-map-grid">
              {section.entries.map((entry) => {
                const defaultTab = (collections?.[String(entry.mapId)]?.length ?? 0) > 0 ? "收集品" : "难度统计";
                return (
                  <MapMasteryCard
                    key={entry.mapId}
                    entry={entry}
                    difficultyColumns={difficultyColumns}
                    showHuntScore={modeKey === "HUNT"}
                    flipped={flipOverrides[entry.mapId] ?? showAllDrops}
                    backTab={tabOverrides[entry.mapId] ?? (showAllDrops ? "收集品" : defaultTab)}
                    onFlipChange={(next) =>
                      setFlipOverrides((prev) => ({ ...prev, [entry.mapId]: next }))
                    }
                    onBackTabChange={(tab) =>
                      setTabOverrides((prev) => ({ ...prev, [entry.mapId]: tab }))
                    }
                  />
                );
              })}
            </div>
          </section>
        ))
      ) : (
        <section className="r-card">
          <Empty
            action={
              hideCompleted && baseDistribution.sections.length > 0 ? (
                <button type="button" className="r-btn" onClick={() => void setPrefs({ hideCompletedMaps: false })}>
                  显示已毕业地图
                </button>
              ) : hideZero ? (
                <button type="button" className="r-btn" onClick={() => setHideZero(false)}>
                  显示全部官方地图
                </button>
              ) : (
                <a href="#data" className="r-primary">
                  导入战绩
                </a>
              )
            }
          >
            {hideCompleted && baseDistribution.sections.length > 0
              ? "当前筛选下的地图已全部毕业"
              : "当前筛选条件下暂无地图记录"}
          </Empty>
        </section>
      )}
    </div>
  );
}

// ---------------- 配装计划（与 Wiki 武器 / 插件图鉴联动） ----------------

function progress(plans: WeaponPlan[]) {
  const slots = plans.flatMap((p) => p.slots.map((v, i) => ({ v, done: p.obtained[i] })).filter((s) => s.v));
  return { total: slots.length, done: slots.filter((s) => s.done).length };
}

export function PlanPreview() {
  const { account, catalog } = usePanel();
  const { total, done } = progress(account.plans);
  const first = catalog.weapons.find((w) => w.id === account.plans[0]?.weapon);

  if (!account.plans.length) {
    return (
      <a href="#plan" className="r-btn r-block">
        <Plus size={15} />
        创建武器配装计划
      </a>
    );
  }

  return (
    <a href="#plan" className="r-stack-sm" style={{ color: "inherit" }}>
      <div className="r-row" style={{ gap: 12 }}>
        <span className="r-gun" style={{ width: 96, height: 56, flex: "none" }}>
          <Picture path={first?.icon} sizes="96px" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 14 }}>{first?.name ?? "配装武器"}</b>
          <small>共追踪 {account.plans.length} 把武器</small>
        </div>
      </div>
      <div>
        <div className="r-between" style={{ marginBottom: 5 }}>
          <small>传说插件收集进度</small>
          <strong className="r-mono" style={{ fontSize: 13, color: done === total && total > 0 ? "var(--r-win)" : "var(--r-accent)" }}>
            {done} / {total}
          </strong>
        </div>
        <div className="r-meter" data-tone={done === total && total > 0 ? "win" : undefined}>
          <i style={{ width: percent(done, total) }} />
        </div>
      </div>
    </a>
  );
}

export function Plan() {
  const { catalog, account, update } = usePanel();
  const [selected, setSelected] = useState("");
  const [weaponSearch, setWeaponSearch] = useState("");
  const [removing, setRemoving] = useState("");

  const plans = account.plans;
  const options = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return catalog.weapons.filter(
      (w) => w.ranged && !plans.some((p) => p.weapon === w.id) && (!q || w.name.toLowerCase().includes(q)),
    );
  }, [catalog.weapons, plans, weaponSearch]);

  const missing = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of plans) {
      p.slots.forEach((id, i) => {
        if (id && !p.obtained[i]) counts.set(id, (counts.get(id) ?? 0) + 1);
      });
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [plans]);

  const { total, done } = progress(plans);
  const completedWeapons = plans.filter((p) => {
    const filled = p.slots.filter(Boolean).length;
    return filled > 0 && p.slots.every((s, i) => !s || p.obtained[i]);
  }).length;

  function change(target: WeaponPlan, slot: number, id?: string) {
    const slots = [...target.slots];
    const obtained = [...target.obtained];
    if (id === undefined) {
      obtained[slot] = !obtained[slot];
    } else {
      slots[slot] = id;
      obtained[slot] = false;
    }
    void update({ plans: plans.map((p) => (p === target ? { ...p, slots, obtained } : p)) });
  }

  function markAll(target: WeaponPlan, state: boolean) {
    const obtained = target.slots.map((id) => (id ? state : false));
    void update(
      { plans: plans.map((p) => (p === target ? { ...p, obtained } : p)) },
      state ? "已将该武器槽位全部标为已获得" : "已重置该武器获得状态",
    );
  }

  return (
    <div className="r-stack">
      <section className="r-card r-stack">
        <Heading icon={Layers3} title="配装计划">
          <span className="r-badge" data-tone={done === total && total > 0 ? "win" : "accent"}>
            已收集 {done} / {total} ({percent(done, total)})
          </span>
        </Heading>

        <Metrics
          columns={4}
          items={[
            { label: "计划武器", value: `${plans.length} 把`, sub: `已完成 ${completedWeapons} 把` },
            { label: "目标槽位", value: `${total} 个` },
            { label: "已收集", value: `${done} 个`, tone: "win" },
            { label: "待刷插件", value: `${missing.length} 种`, tone: missing.length ? "accent" : undefined },
          ]}
        />

        <div className="r-meter" data-tone={done === total && total > 0 ? "win" : undefined}>
          <i style={{ width: percent(done, total) }} />
        </div>

        <div className="r-stack-sm">
          <small>待刷插件汇总</small>
          {missing.length > 0 ? (
            <div className="r-wrap">
              {missing.map(([id, n]) => (
                <span key={id} className="r-row" style={{ gap: 6 }}>
                  <Gear id={id} item={catalog.plugins.find((p) => p.id === id)} />
                  <span className="r-badge r-mono" data-tone="accent">
                    ×{n}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="r-note">
              {total > 0 ? "所有规划的目标插件均已收集完成。" : "添加武器并选择 1~4 号位目标插件后，这里会自动汇总待刷数量。"}
            </p>
          )}
        </div>

        <div className="r-wrap" style={{ paddingTop: 6, borderTop: "1px solid var(--r-line)" }}>
          <div className="r-search-box" style={{ flex: "1 1 180px" }}>
            <Search size={14} />
            <input
              type="search"
              aria-label="筛选武器名"
              placeholder="筛选武器…"
              value={weaponSearch}
              onChange={(e) => setWeaponSearch(e.target.value)}
            />
          </div>
          <Choice
            label="选择武器"
            value={selected}
            style={{ flex: "1.4 1 200px" }}
            options={[
              { value: "", label: `选择武器（${options.length}）` },
              ...options.map((w) => ({ value: w.id, label: w.name })),
            ]}
            onChange={setSelected}
          />
          <button
            type="button"
            className="r-primary"
            disabled={!selected}
            onClick={async () => {
              if (
                await update(
                  {
                    plans: [
                      ...plans,
                      { weapon: selected, slots: Array(4).fill(""), obtained: Array(4).fill(false) },
                    ],
                  },
                  "已添加至配装计划",
                )
              ) {
                setSelected("");
                setWeaponSearch("");
              }
            }}
          >
            <Plus size={15} />
            添加武器
          </button>
        </div>
        <p className="r-note">候选插件仅列出正式服已上线且与当前武器类型及槽位匹配的传说插件。</p>
      </section>

      {plans.length === 0 && (
        <section className="r-card">
          <Empty>尚未添加规划武器。上方选择一把常用枪械即可开始追踪四槽插件进度。</Empty>
        </section>
      )}

      {plans.map((p) => {
        const weapon = catalog.weapons.find((w) => w.id === p.weapon);
        const filled = p.slots.filter(Boolean).length;
        const weaponDone = p.slots.filter((id, idx) => id && p.obtained[idx]).length;
        const allDone = filled > 0 && weaponDone === filled;

        return (
          <section className="r-card r-stack-sm" key={p.weapon}>
            <Heading icon={ListChecks} title={weapon?.name ?? p.weapon}>
              <div className="r-wrap">
                <span className="r-badge r-mono" data-tone={allDone ? "win" : "accent"}>
                  {weaponDone} / {filled} 已获得
                </span>
                {filled > 0 && (
                  <button
                    type="button"
                    className="r-ghost"
                    onClick={() => markAll(p, !allDone)}
                  >
                    <CheckCheck size={14} />
                    {allDone ? "全部重置" : "全部标为已获得"}
                  </button>
                )}
                {weapon && (
                  <Link href={weapon.href} className="r-ghost">
                    武器词条
                    <ExternalLink size={13} />
                  </Link>
                )}
                {removing === p.weapon ? (
                  <div className="r-row">
                    <button type="button" className="r-ghost" onClick={() => setRemoving("")}>
                      取消
                    </button>
                    <button
                      type="button"
                      className="r-danger"
                      onClick={() => {
                        void update(
                          { plans: plans.filter((item) => item !== p) },
                          `已移除 ${weapon?.name ?? p.weapon}`,
                        );
                        setRemoving("");
                      }}
                    >
                      确认移除
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="r-mark"
                    aria-label="移除武器"
                    title="移除武器"
                    onClick={() => setRemoving(p.weapon)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </Heading>

            {weapon && (
              <div className="r-plan-grid">
                <Link className="r-gun" href={weapon.href} aria-label={`查看 ${weapon.name} 详情`}>
                  <Picture path={weapon.icon} sizes="240px" />
                </Link>

                <div className="r-halves" style={{ gap: 10 }}>
                  {p.slots.map((id, i) => {
                    const plugin = catalog.plugins.find((c) => c.id === id);
                    const list = candidates(catalog, weapon, i + 1);
                    const isDone = Boolean(id && p.obtained[i]);
                    return (
                      <div className="r-slot-card" key={i} data-done={isDone || undefined}>
                        {plugin ? (
                          <Link
                            href={plugin.href}
                            className="r-socket"
                            title={`查看 ${plugin.name}`}
                          >
                            {plugin.icon ? <Picture path={plugin.icon} sizes="44px" /> : i + 1}
                          </Link>
                        ) : (
                          <span className="r-socket">{i + 1}</span>
                        )}
                        <Choice
                          label={`${weapon.name} ${i + 1} 号位`}
                          value={id}
                          options={[
                            { value: "", label: `${i + 1} 号位 · 未选择` },
                            ...(id && !list.some((c) => c.id === id)
                              ? [{ value: id, label: `${plugin?.name ?? id}（历史）` }]
                              : []),
                            ...list.map((c) => ({ value: c.id, label: c.name })),
                          ]}
                          onChange={(nextId) => change(p, i, nextId)}
                        />
                        <button
                          type="button"
                          className="r-mark"
                          disabled={!id}
                          aria-pressed={isDone}
                          aria-label={`${i + 1} 号位${isDone ? "已获得" : "未获得"}`}
                          title={isDone ? "点击取消已获得" : "标记为已获得"}
                          style={isDone ? { color: "var(--r-win)", borderColor: "var(--r-win-border)", background: "var(--r-win-bg)" } : undefined}
                          onClick={() => change(p, i)}
                        >
                          {isDone ? <Check size={16} /> : <Circle size={15} />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
