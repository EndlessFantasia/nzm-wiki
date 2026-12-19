import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronRight, Crosshair, Pin, RotateCcw, Shield, SlidersHorizontal, Swords, X } from "lucide-react";
import {
  amount, dateTime, DAY, difficulty, duration, mapArt, mapName,
  matchTag, modes, outcomes, percent, summarize, type Match,
} from "@/lib/records/model";
import { Choice, Empty, Gear, Heading, Metrics, Picture, usePanel } from "./shared";
import { canQuery } from "@/lib/records/sync";
import { QueryForm } from "./QueryForm";

function Mark({ match, pin = false }: { match: Match; pin?: boolean }) {
  const { account, update } = usePanel();
  const key = pin ? "pinned" : "favorites";
  const active = account[key].includes(match.roomId);
  const label = (active ? "取消" : "") + (pin ? "置顶" : "收藏");
  const Icon = pin ? Pin : Bookmark;
  return <button className="r-mark" aria-label={label} title={label} aria-pressed={active}
    onClick={() => update({ [key]: active
      ? account[key].filter(id => id !== match.roomId)
      : [...account[key], match.roomId] })}>
    <Icon size={16} fill={active ? "currentColor" : "none"} />
  </button>;
}

export function MatchRows({ rows, marks = false }: { rows: Match[]; marks?: boolean }) {
  const { openMatch, library } = usePanel();
  if (!rows.length) return <Empty>暂无对局数据</Empty>;
  return <div className="r-list">{rows.map(m => {
    const tag = matchTag(m);
    return <div className="r-game" key={m.roomId}>
      <button className="r-game-main" onClick={() => openMatch(m)}>
        <span className="r-thumb"><Picture path={mapArt(m.mapId)} /></span>
        <span className="r-game-name"><b>{mapName(m.mapId)}</b><small>{difficulty(m)} · {duration(m.durationSec)}</small></span>
        <span className="r-game-time">{modes[m.mode]}<small>{dateTime(m.eventTimeUnix)}</small></span>
        <span className="r-game-score">{amount(m.score, library.prefs.compactScores)}<small>积分</small></span>
        <span className="r-game-result"><b data-result={m.result}>{outcomes[m.result]}</b>
          <small>{tag || (m.rank ? "第 " + m.rank + " 名" : "—")}</small></span>
        {!marks && <ChevronRight size={16} />}
      </button>
      {marks && <div className="r-marks"><Mark match={m} pin /><Mark match={m} /></div>}
    </div>;
  })}</div>;
}

const all = ["全部模式", "全部地图", "全部难度", "全部日期", "全部场次"];
const dates: Record<string, number> = { 今天: 0, 最近三天: 3, 最近一周: 7, 最近一个月: 30 };

export function History() {
  const { account, library, today } = usePanel();
  const [filters, setFilters] = useState(all);
  const [limit, setLimit] = useState(20);
  const [mode, map, level, range, result] = filters;
  const source = account.matches.filter(m => !library.prefs.hideMecha || m.mode !== "MECHA");
  const subset = source.filter(m => mode === all[0] || modes[m.mode] === mode);
  const options = [
    [all[0], ...new Set(source.map(m => modes[m.mode]))],
    [all[1], ...new Set(subset.map(m => mapName(m.mapId)))],
    [all[2], ...new Set(subset.map(difficulty))],
    [all[3], ...Object.keys(dates)],
    [all[4], ...Object.values(outcomes), "收藏", "置顶", "实力局", "带飞局"],
  ];
  const pinned = new Set(account.pinned);
  const favorites = new Set(account.favorites);
  const cutoff = (today - (dates[range] ?? 0) + (range === "今天" ? 0 : 1)) * DAY - 28800;
  const rows = subset.filter(m =>
    (map === all[1] || map === mapName(m.mapId)) &&
    (level === all[2] || level === difficulty(m)) &&
    (range === all[3] || m.eventTimeUnix >= cutoff) &&
    (result === all[4] || result === outcomes[m.result] || (result === "收藏" && favorites.has(m.roomId)) ||
      (result === "置顶" && pinned.has(m.roomId)) || result === matchTag(m)));
  const stats = summarize(rows);
  const sorted = rows.sort((a, b) => Number(pinned.has(b.roomId)) - Number(pinned.has(a.roomId)));
  function reset() { setFilters(all); setLimit(20); }
  return <section className="r-card">
    <Heading icon={SlidersHorizontal} title="历史战绩">
      <button className="r-more" onClick={reset}><RotateCcw size={14} />重置筛选</button>
    </Heading>
    <div className="r-filters">{options.map((values, index) =>
      <Choice key={all[index]} label={all[index].slice(2)} value={filters[index]} options={values} onChange={v => {
        const next = filters.slice();
        if (index === 0) { next[1] = all[1]; next[2] = all[2]; }
        next[index] = v;
        setFilters(next);
        setLimit(20);
      }} />)}</div>
    <p className="r-note">共 {rows.length} 场　{stats.wins} 胜 {stats.losses} 负　通关率 {stats.rate}　已缓存 {stats.details} 场详情</p>
    {rows.length ? <MatchRows rows={sorted.slice(0, limit)} marks /> :
      <Empty action={account.matches.length ? <button className="r-btn" onClick={reset}>重置筛选</button> : <a href="#data" className="r-btn">导入战绩</a>}>
        {account.matches.length ? "没有符合条件的战绩" : "本地还没有对局"}
      </Empty>}
    {limit < rows.length && <button className="r-btn r-block" onClick={() => setLimit(limit + 20)}>加载更多 · 剩余 {rows.length - limit} 场</button>}
  </section>;
}

function Team({ match }: { match: Match }) {
  const { demo, account } = usePanel();
  const d = match.detail!;
  const rest = d.teamBossDamage - d.bossDamage - d.rivalBossDamage;
  const players: [string, number][] = [[account.name + "（我）", d.bossDamage]];
  if (demo) players.push(["夜航", d.rivalBossDamage], ["微光", Math.round(rest * 0.62)], ["临风", Math.floor(rest * 0.38)]);
  else if (d.playerCount > 1) players.push(["其余队友合计", Math.max(0, d.teamBossDamage - d.bossDamage)]);
  return <>
    <Heading icon={Shield} title="队伍 Boss 伤害"><span className="r-note">{d.playerCount} 人</span></Heading>
    {players.sort((a, b) => b[1] - a[1]).map(([name, damage]) =>
      <div className="r-damage" key={name}>
        <span>{name}</span><div className="r-meter"><i style={{ width: percent(damage, d.teamBossDamage) }} /></div>
        <b>{amount(damage)}</b><small>{percent(damage, d.teamBossDamage)}</small>
      </div>)}
    {!demo && <p className="r-note">导出记录不含队友名单。最高队友伤害 {amount(d.rivalBossDamage)}。</p>}
  </>;
}

export function MatchDialog({ match: m, close }: { match: Match; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { catalog, demo, library, account } = usePanel();
  const d = m.detail;
  const weapons = d?.weaponIds?.split("|") ?? [];
  const plugins = d?.pluginIds?.split("|") ?? [];
  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={ref} className="r-dialog" aria-label="对局详情" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="r-stack">
      <div className="r-between"><h2>{demo ? "演示 · " : ""}对局详情</h2>
        <div className="r-row"><Mark match={m} pin /><Mark match={m} />
          <button className="r-mark" onClick={close} aria-label="关闭详情"><X size={20} /></button>
        </div></div>
      <div className="r-scene r-detail">
        <Picture path={mapArt(m.mapId)} />
        <div><small>{modes[m.mode]}　·　{difficulty(m)}</small>
          <h2>{mapName(m.mapId)}　<span data-result={m.result}>{outcomes[m.result]}</span></h2>
          <span>{dateTime(m.eventTimeUnix)}　{duration(m.durationSec)}　{matchTag(m)}</span>
        </div>
      </div>
      <Metrics items={[["积分", amount(m.score, library.prefs.compactScores)], ["击杀", m.kills], ["死亡 / 助攻", m.deaths + " / " + m.assists], ["排名", m.rank || "—"]]} />
      {!d ? canQuery() && !demo && account.vault && account.sync ? <QueryForm match={m} /> :
        <Empty action={canQuery() && !demo && <a href="#accounts" className="r-btn">前往账号管理</a>}>
          {canQuery() && !demo ? "请先保存凭证并同步本人战绩，再查询单局详情。" : "仅有列表记录。导入带详情的战绩后，可查看伤害和配装。"}
        </Empty> :
        <>
          <Metrics items={[["Boss 伤害", amount(d.bossDamage)], ["小怪伤害", amount(d.mobDamage)], ["金币", amount(d.coin)], ["经济转化", d.coin ? (d.bossDamage / d.coin).toFixed(1) : "—"]]} />
          {d.teamBossDamage > 0 && <div><Team match={m} /></div>}
          {d.partitionCount > 0 && <div>
            <Heading icon={Crosshair} title="区域用时"><span className="r-note">{d.partitionCount} 个区域 · 合计 {duration(d.partitionTotalSec)}</span></Heading>
            {demo ? <Metrics items={[["区域一", duration(Math.floor(d.partitionTotalSec * 0.3))], ["区域二", duration(Math.floor(d.partitionTotalSec * 0.4))], ["区域三", duration(d.partitionTotalSec - Math.floor(d.partitionTotalSec * 0.3) - Math.floor(d.partitionTotalSec * 0.4))]]} />
              : <p className="r-note">这份战绩只包含区域总用时。</p>}
          </div>}
          <div><Heading icon={Swords} title="本局配装" />
            <div className="r-wrap">{weapons.map((id, i) =>
              <Gear key={i} id={id} item={catalog.weapons.find(w => w.id === id || w.skins.includes(id))} />)}</div>
            <div className="r-wrap">{plugins.map((id, i) =>
              <Gear key={i} id={id} item={catalog.plugins.find(p => p.id === id)} />)}</div>
            {weapons.length > 1 && plugins.length > 0 && <p className="r-note">插件按导出顺序展示，记录未标明各自所属武器。</p>}
            {!weapons.length && !plugins.length && <p className="r-note">这局没有配装记录。</p>}
          </div>
        </>}
    </div>
  </dialog>;
}
