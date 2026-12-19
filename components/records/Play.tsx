import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays, Check, ChevronRight, Circle, CircleCheck, Gem, Gift, Layers3, MapPinned,
  PackageOpen, Plus, Swords, Trash2,
} from "lucide-react";
import {
  amount, candidates, dateTime, dayLabel, difficulty, groupMaps, mapArt, mapName,
  modes, percent, summarize, type Match,
} from "@/lib/records/model";
import type { Plan as WeaponPlan } from "@/lib/records/local";
import { Choice, Empty, Gear, Heading, Metrics, More, Picture, Segments, Toggle, usePanel } from "./shared";
import { MatchRows } from "./Matches";

const exampleDrops = ["极光之心", "永夜之辉", "鎏金徽记", "星海残片"];

function MapCard({ id, rows }: { id: number; rows: Match[] }) {
  const { demo } = usePanel();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("难度统计");
  const stats = summarize(rows);
  const levels = [...new Set(rows.map(difficulty))];
  return <article className="r-card r-map-card">
    <button className="r-scene r-map-image" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Picture path={mapArt(id)} />
      <span><small>{modes[rows[0].mode]}</small><b>{mapName(id)}</b></span>
      <span className="r-more">{open ? "收起" : "详情"}<ChevronRight size={15} /></span>
    </button>
    <Metrics items={[["总场次", stats.total], ["通关", stats.wins], ["通关率", stats.rate], ["最快通关", stats.fastest]]} />
    {open && <div className="r-stack">
      <Segments items={["难度统计", "收集品", "近期对局"]} value={tab} set={setTab} label="地图详情" />
      {tab === "难度统计" ? <div>{levels.map(level => {
        const s = summarize(rows.filter(m => difficulty(m) === level));
        return <div key={level} className="r-item"><b>{level}</b><small>{s.wins} 胜 {s.losses} 负</small>{amount(s.score)} 积分</div>;
      })}</div> : tab === "收集品" ?
        demo ? <div>{exampleDrops.map((name, i) =>
          <div className="r-item" key={name}><Gem size={16} />{name}<small>{i <= id % 4 ? "已解锁" : "未解锁"}</small></div>)}</div>
          : <Empty>战绩导出文件不包含收集品解锁信息。</Empty>
        : <MatchRows rows={rows.slice(0, 3)} />}
    </div>}
  </article>;
}

export function MapCatalog() {
  const { account, demo } = usePanel();
  const [mode, setMode] = useState("全部");
  const [season, setSeason] = useState("全部赛季");
  const [incomplete, setIncomplete] = useState(false);
  const seasons = [...new Set(account.matches.map(m => m.seasonId))].filter(Boolean);
  const rows = account.matches.filter(m =>
    (mode === "全部" || modes[m.mode] === mode) && (season === "全部赛季" || m.seasonId === season));
  const groups = groupMaps(rows).filter(([id]) => !incomplete || id % 4 !== 3);
  const stats = summarize(rows);
  return <div className="r-stack">
    <section className="r-card">
      <Heading icon={MapPinned} title="地图分布"><More to="drops">掉落记录</More></Heading>
      <div className="r-between">
        <Segments label="地图模式" value={mode} set={setMode} items={["全部", ...new Set(account.matches.map(m => modes[m.mode]))]} />
        <Choice label="选择赛季" value={season} options={["全部赛季", ...seasons]} onChange={setSeason} />
      </div>
      <Metrics items={[["总场次", rows.length], ["总通关", stats.wins], ["通关率", stats.rate], ["总积分", amount(stats.score)]]} />
      {demo && <Toggle label="仅显示未毕业的地图" checked={incomplete} toggle={() => setIncomplete(!incomplete)} />}
    </section>
    {groups.length ? <div className="r-halves">{groups.map(([id, list]) =>
      <MapCard id={id} rows={list} key={id} />)}</div> :
      <Empty>{account.matches.length ? "当前筛选条件下没有地图" : "有战绩后可按地图查看统计"}</Empty>}
  </div>;
}

export function Drops() {
  const { demo, account } = usePanel();
  const [map, setMap] = useState("全部地图");
  const drops = demo ? account.matches.filter(m => m.mode === "HUNT" && m.result === "WIN").slice(0, 10) : [];
  const rows = drops.filter(m => map === "全部地图" || mapName(m.mapId) === map);
  return <section className="r-card">
    <Heading icon={PackageOpen} title="金品掉落">
      {demo && <Choice value={map} label="掉落地图" onChange={setMap} options={["全部地图", ...new Set(drops.map(m => mapName(m.mapId)))]} />}
    </Heading>
    {!demo ? <Empty>战绩中不含金品掉落明细，掉落接口尚未接入。</Empty> :
      drops.map((m, i) => rows.includes(m) && <div className="r-item" key={m.roomId}>
        <Gem size={19} /><b>{exampleDrops[i % (m.mapId % 4 + 1)]}</b>
        <span>{mapName(m.mapId)}</span><small>{dateTime(m.eventTimeUnix)}</small>
      </div>)}
  </section>;
}

export function ActivityList({ brief = false }: { brief?: boolean }) {
  const { today, demo } = usePanel();
  const [tab, setTab] = useState("全部");
  const events = ["猎场限时挑战", "塔防协作周", "赛季收集任务", "周末特别行动", "每日登录奖励"];
  if (!demo) return <Empty>尚未连接活动日历</Empty>;
  return <>
    {!brief && <Segments label="活动状态" items={["全部", "进行中", "即将开始"]} value={tab} set={setTab} />}
    {events.slice(0, brief ? 2 : events.length).map((name, i) => {
      const status = i < 3 ? "进行中" : "即将开始";
      if (tab !== "全部" && status !== tab) return null;
      return <details className="r-event" key={name}>
        <summary><span>{name}<small>{dayLabel(today + i - 2).slice(5)} 至 {dayLabel(today + 4 + i).slice(5)}</small></span>
          <small>{status}</small></summary>
        <p>演示活动 · {["完成 3 次猎场对局", "与队友通关塔防", "收集地图掉落物", "参加周末挑战", "每日登录游戏"][i]}</p>
      </details>;
    })}
  </>;
}
export function Activities() {
  return <section className="r-card"><Heading icon={CalendarDays} title="活动一览" /><ActivityList /></section>;
}
export function Benefits() {
  const { demo } = usePanel();
  return <div className="r-stack">
    <section className="r-card">
      <Heading icon={Gift} title="每日签到"><span className="r-note">{demo ? "演示 · 今日已签到" : "未连接"}</span></Heading>
      <Metrics items={[["连续签到", demo ? "3 天" : "—"], ["累计签到", demo ? "28 天" : "—"], ["本月签到", demo ? "8 天" : "—"], ["积分", demo ? 140 : "—"]]} />
      <p className="r-note">此版本仅展示福利页面，不会代为签到或领取奖励。</p>
    </section>
    <div className="r-halves">{["小程序任务中心", "QQ 周签到", "心悦悦享卡", "超核组队"].map((label, i) =>
      <section className="r-card" key={label}>
        <Heading icon={Gift} title={label} />
        {demo ? <div className="r-item"><CircleCheck size={17} />{["每日登录", "本周签到", "每日礼包", "队伍进度"][i]}
          <small>{["已完成", "3 / 7 天", "已领取", "2 / 4 人"][i]}</small></div> :
          <p className="r-note">暂无在线福利数据</p>}
      </section>)}</div>
  </div>;
}

function progress(plans: WeaponPlan[]) {
  const slots = plans.flatMap(p => p.slots.map((v, i) => ({ v, done: p.obtained[i] })).filter(s => s.v));
  return { total: slots.length, done: slots.filter(s => s.done).length };
}

export function PlanPreview() {
  const { account, catalog } = usePanel();
  const { total, done } = progress(account.plans);
  const first = catalog.weapons.find(w => w.id === account.plans[0]?.weapon);
  if (!account.plans.length) return <a href="#plan" className="r-btn r-block"><Plus size={15} />添加武器</a>;
  return <a href="#plan" className="r-stack">
    <div className="r-between"><span className="r-gun"><Picture path={first?.icon} /></span>
      <div><b>{first?.name}</b><small>共 {account.plans.length} 把武器</small></div></div>
    <div><div className="r-between"><small>插件收集进度</small><b>{done} / {total}</b></div>
      <div className="r-meter"><i style={{ width: percent(done, total) }} /></div></div>
  </a>;
}

export function Plan() {
  const { catalog, account, update } = usePanel();
  const [selected, setSelected] = useState("");
  const [removing, setRemoving] = useState("");
  const plans = account.plans;
  const options = catalog.weapons.filter(w => w.ranged && !plans.some(p => p.weapon === w.id));
  const missing = new Map<string, number>();
  for (const p of plans) p.slots.forEach((id, i) => {
    if (id && !p.obtained[i]) missing.set(id, (missing.get(id) ?? 0) + 1);
  });
  const { total, done } = progress(plans);
  function change(target: WeaponPlan, slot: number, id?: string) {
    const slots = [...target.slots];
    const obtained = [...target.obtained];
    if (id === undefined) obtained[slot] = !obtained[slot];
    else { slots[slot] = id; obtained[slot] = false; }
    void update({ plans: plans.map(p => p === target ? { ...p, slots, obtained } : p) });
  }
  return <div className="r-stack">
    <section className="r-card">
      <Heading icon={Layers3} title="插件需求"><span className="r-note">已收集 {done} / {total}</span></Heading>
      <div className="r-wrap">
        {[...missing].sort((a, b) => b[1] - a[1]).map(([id, n]) =>
          <span key={id} className="r-row"><Gear id={id} item={catalog.plugins.find(p => p.id === id)} />× {n}</span>)}
        {!missing.size && <p className="r-note">{total ? "目标插件已全部获得" : "选择武器和目标插件后，自动汇总尚未获得的数量。"}</p>}
      </div>
      <div className="r-row"><select value={selected} aria-label="选择武器" onChange={e => setSelected(e.target.value)}>
        <option value="">选择武器</option>{options.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
        <button className="r-primary" disabled={!selected} onClick={async () => {
          if (await update({ plans: [...plans, { weapon: selected, slots: Array(4).fill(""), obtained: Array(4).fill(false) }] })) setSelected("");
        }}><Plus size={16} />添加武器</button></div>
      <p className="r-note">候选列表仅显示正式服图鉴中可收集、与当前武器和槽位匹配的传说插件。</p>
    </section>
    {plans.map(p => {
      const weapon = catalog.weapons.find(w => w.id === p.weapon);
      return <section className="r-card" key={p.weapon}>
        <Heading icon={Swords} title={weapon?.name ?? p.weapon}>
          {removing === p.weapon ? <div className="r-row">
            <button className="r-more" onClick={() => setRemoving("")}>取消</button>
            <button className="r-danger" onClick={() => {
              void update({ plans: plans.filter(item => item !== p) });
              setRemoving("");
            }}>确认移除</button></div> :
            <button className="r-mark" aria-label="移除武器" onClick={() => setRemoving(p.weapon)}><Trash2 size={16} /></button>}
        </Heading>
        {weapon && <div className="r-plan">
          <Link className="r-gun" href={weapon.href} aria-label={"查看" + weapon.name}><Picture path={weapon.icon} /></Link>
          <div className="r-halves">{p.slots.map((id, i) => {
            const plugin = catalog.plugins.find(c => c.id === id);
            const list = candidates(catalog, weapon, i + 1);
            return <div className="r-slot" key={i}>
              <span className="r-socket">{plugin?.icon ? <Picture path={plugin.icon} /> : i + 1}</span>
              <select aria-label={weapon.name + " 槽位 " + (i + 1)} value={id} onChange={e => change(p, i, e.target.value)}>
                <option value="">槽位 {i + 1} · 未选择</option>
                {id && !list.some(c => c.id === id) && <option value={id}>{plugin?.name ?? id}（历史）</option>}
                {list.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
              </select>
              <button className="r-mark" disabled={!id} aria-pressed={p.obtained[i]} aria-label={"槽位 " + (i + 1) + " 已获得"} onClick={() => change(p, i)}>
                {p.obtained[i] ? <Check size={18} /> : <Circle size={17} />}
              </button>
            </div>;
          })}</div>
        </div>}
      </section>;
    })}
  </div>;
}
