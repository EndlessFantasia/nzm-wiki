import { useState } from "react";
import {
  ArrowUpRight, CalendarDays, CalendarRange, ChartColumn, ChevronLeft, ChevronRight, Clock3, Crosshair,
  Gift, Medal, PackageOpen, ScanLine, Swords, Trophy, UsersRound,
} from "lucide-react";
import {
  amount, clockTime, countable, dateTime, dayLabel, dayNumber, duration, groupMaps, mapArt, mapName,
  modes, monday, percent, summarize, type Match,
} from "@/lib/records/model";
import { canQuery } from "@/lib/records/sync";
import { Empty, Heading, Metrics, More, Picture, Segments, usePanel } from "./shared";
import { MatchRows } from "./Matches";
import { ActivityList, PlanPreview } from "./Play";

function ModeBreakdown({ rows }: { rows: Match[] }) {
  return <div className="r-bars">{Object.entries(modes).map(([key, label]) => {
    const total = rows.filter(m => m.mode === key).length;
    return total > 0 && <div key={key} className="r-damage">
      <span>{label}</span><div className="r-meter"><i style={{ width: percent(total, rows.length) }} /></div>
      <b>{total} 场</b><small>{percent(total, rows.length)}</small>
    </div>;
  })}</div>;
}

function Profile() {
  const { demo, account, library, today } = usePanel();
  const [mode, setMode] = useState("全部");
  const available = ["全部", ...new Set(account.matches.map(m => modes[m.mode]))];
  const rows = mode === "全部" ? account.matches : account.matches.filter(m => modes[m.mode] === mode);
  const stats = summarize(rows);
  const scene = rows.find(m => mapArt(m.mapId))?.mapId ?? 13;
  const season = rows[0]?.seasonId;
  const days = Array.from({ length: 7 }, (_, i) => today - 6 + i);
  const counts = days.map(day => rows.filter(m => dayNumber(m.eventTimeUnix) === day).length);
  const max = Math.max(1, ...counts);
  return <div className="r-scene r-hero">
    <Picture path={mapArt(scene)} priority />
    <div className="r-stack">
      <div className="r-between">
        <div className="r-identity">
          <span className="r-avatar"><ScanLine size={36} /><Crosshair size={21} /></span>
          <div>
            <a href="#accounts" className="r-nickname">{library.prefs.hideAccount ? "我的战绩" : account.name}<ChevronRight size={17} /></a>
            <small>{demo ? "演示数据" : account.region}{season && "  ·  赛季 " + season}</small>
          </div>
        </div>
        <a href="#week" className="r-week-link"><CalendarRange size={16} />战绩周报<ArrowUpRight size={14} /></a>
      </div>
      <Segments label="统计模式" value={mode} set={setMode} items={available} />
      <Metrics items={[["总场次", stats.total], ["通关率", stats.rate], ["MVP 次数", stats.mvp], ["游戏时长", duration(stats.seconds)]]} />
      <div className="r-week-strip"><span>近 7 天</span>
        {days.map((day, i) => <a key={day} href={"#day/" + dayLabel(day)} title={dayLabel(day) + " · " + counts[i] + " 场"}>
          <i style={{ height: Math.max(4, counts[i] * 100 / max) + "%" }} /><small>{day === today ? "今" : "日一二三四五六"[(day + 4) % 7]}</small>
        </a>)}
        <strong>{counts.reduce((a, b) => a + b, 0)} 场</strong>
      </div>
    </div>
  </div>;
}

export function Overview() {
  const { account, demo, library } = usePanel();
  const sync = account.sync;
  const recent = account.matches.filter(m => m.mode === "HUNT").slice(0, 5);
  const stats = summarize(recent);
  return <div className="r-columns">
    <div className="r-stack">
      <Profile />
      <section className="r-card">
        <Heading icon={Crosshair} title="近五场猎场表现">
          <span className="r-note">{stats.details} / {stats.total} 场有详情</span>
        </Heading>
        {recent.length ? <Metrics items={[
          ["场均 Boss 伤害", amount(stats.avgBoss)], ["场均通关时长", stats.avgWinTime],
          ["场均积分", amount(stats.avgScore, library.prefs.compactScores)], ["场均金币", amount(stats.avgCoins)],
          ["场均击杀", Math.round(stats.kills / stats.total)], ["胜场", stats.wins], ["MVP 次数", stats.mvp],
          ["实力局 / 带飞局", stats.details ? stats.strong + " / " + stats.carry : "—"],
        ]} /> : <Empty action={<More to="data">导入战绩</More>}>暂无猎场记录</Empty>}
      </section>
      <section className="r-card">
        <Heading icon={Swords} title="最近对局"><More to="history">全部战绩</More></Heading>
        <MatchRows rows={account.matches.filter(m => !library.prefs.hideMecha || m.mode !== "MECHA").slice(0, 5)} />
      </section>
    </div>
    <aside className="r-stack">
      <section className="r-card r-source">
        <Heading icon={UsersRound} title={demo ? "查看我的战绩" : "本地账号"}><More to="accounts">账号管理</More></Heading>
        <p>{demo ? canQuery() ? "当前展示示例对局。创建本地账号并保存本人的小程序 Cookie 后，可查询真实战绩。" :
          "当前展示示例对局。导入反重力安卓版的战绩 JSON 即可查看自己的数据。" :
          `已保存 ${account.matches.length} 场对局。${account.vault ? "凭证已在本地加密。" : ""}${sync ? "上次同步 " + dateTime(sync.at) : ""}`}</p>
        <div className="r-wrap">{canQuery() && <a className="r-primary" href="#accounts">查询战绩</a>}
          <a className={canQuery() ? "r-btn" : "r-primary"} href="#data">导入战绩</a><a className="r-btn" href="#welcome">使用指南</a></div>
      </section>
      {sync?.stats && <section className="r-card">
        <Heading icon={ChartColumn} title={`S${sync.season} 赛季统计`} />
        <Metrics items={[["猎场", sync.stats.hunt], ["塔防", sync.stats.tower], ["时空追猎", sync.stats.timeHunt], ["机甲战", sync.stats.mecha]]} />
        <p className="r-note">腾讯赛季汇总 · {duration(sync.stats.seconds)}。概览与简报按本地对局计算。</p>
      </section>}
      <section className="r-card">
        <Heading icon={Medal} title="配装计划"><More to="plan">管理</More></Heading>
        <PlanPreview />
      </section>
      <section className="r-card">
        <Heading icon={Gift} title="签到与福利"><More to="benefits">查看</More></Heading>
        <div className="r-between"><span>每日签到</span><span className="r-note">{demo ? "演示 · 已签到" : "未连接"}</span></div>
        <a href="#drops" className="r-item"><PackageOpen size={16} />金品掉落记录<ChevronRight size={16} /></a>
      </section>
      <section className="r-card">
        <Heading icon={CalendarDays} title="活动日历"><More to="activity">全部</More></Heading>
        <ActivityList brief />
      </section>
    </aside>
  </div>;
}

function DateControls({ day, week, set }: { day: number; week?: boolean; set: (d: number) => void }) {
  const { today } = usePanel();
  const max = week ? monday(today) : today;
  const step = week ? 7 : 1;
  return <div className="r-row r-date">
    <button className="r-mark" aria-label={week ? "上一周" : "前一天"} onClick={() => set(day - step)}><ChevronLeft size={18} /></button>
    <input aria-label="选择日期" type="date" value={dayLabel(day)} max={dayLabel(today)}
      onChange={e => {
        const d = e.currentTarget.valueAsNumber / 86400000;
        if (d > 0 && d <= today) set(week ? monday(d) : d);
      }} />
    <button className="r-mark" aria-label={week ? "下一周" : "后一天"} disabled={day >= max} onClick={() => set(day + step)}><ChevronRight size={18} /></button>
  </div>;
}

export function Daily() {
  const { today, account } = usePanel();
  const initial = typeof window === "undefined" ? NaN : Date.parse(window.location.hash.slice(5)) / 86400000;
  const [day, setDay] = useState(initial > 0 && initial <= today ? initial : today);
  const rows = account.matches.filter(m => dayNumber(m.eventTimeUnix) === day && countable(m));
  const stats = summarize(rows);
  const hours = Array<number>(24).fill(0);
  rows.forEach(m => hours[Number(clockTime(m.eventTimeUnix).slice(0, 2))]++);
  const peak = Math.max(...hours);
  return <div className="r-stack">
    <section className="r-card">
      <Heading icon={CalendarDays} title="每日简报"><DateControls day={day} set={setDay} /></Heading>
      <div className="r-days">{Array.from({ length: 7 }, (_, i) => today - 6 + i).map(d => (
        <button key={d} onClick={() => setDay(d)} aria-pressed={day === d}>
          <small>{d === today ? "今天" : "周" + "日一二三四五六"[(d + 4) % 7]}</small>
          {dayLabel(d).slice(5).replace("-", "/")}
        </button>))}</div>
      <Metrics items={[["对局场次", stats.total], ["游戏时长", duration(stats.seconds)], ["通关率", stats.rate],
        ["最长连胜", stats.longest + " 场"], ["胜 / 负", stats.wins + " / " + stats.losses],
        ["MVP 次数", stats.mvp], ["实力局", stats.details ? stats.strong : "—"], ["带飞局", stats.details ? stats.carry : "—"]]} />
      <p className="r-note">仅统计猎场、塔防和时空追猎。中途退出 {rows.length - stats.wins - stats.losses} 场，不计入胜负。</p>
    </section>
    {rows.length ? <>
      <div className="r-halves">
        <section className="r-card">
          <Heading icon={Clock3} title="活跃时段"><span className="r-note">高峰 {hours.indexOf(peak)} 时 · {peak} 场</span></Heading>
          <div className="r-hours">{hours.map((v, i) =>
            <div title={i + " 时 · " + v + " 场"} key={i}>
              <i style={{ height: Math.max(3, v / peak * 100) + "%" }} data-peak={v === peak} />
              {i % 4 === 0 && <small>{String(i).padStart(2, "0")}</small>}
            </div>)}</div>
        </section>
        <section className="r-card"><Heading icon={ChartColumn} title="模式分布" /><ModeBreakdown rows={rows} /></section>
      </div>
      <section className="r-card"><Heading icon={Swords} title="对局时间线"><More to="week">战绩周报</More></Heading>
        <MatchRows rows={rows} /></section>
    </> : <Empty action={<More to="history">选择其他战绩</More>}>这一天没有可统计的对局</Empty>}
  </div>;
}

export function Weekly() {
  const { account, today, demo, catalog } = usePanel();
  const [day, setDay] = useState(monday(today) - 7);
  const [view, setView] = useState("数据概览");
  const rows = account.matches.filter(m => {
    const d = dayNumber(m.eventTimeUnix);
    return d >= day && d < day + 7 && countable(m);
  });
  const stats = summarize(rows);
  const mode = view === "猎场" ? "HUNT" : "TOWER";
  const grouped = groupMaps(rows.filter(m => m.mode === mode));
  const frequent = groupMaps(rows)[0];
  const weapons = new Map<string, number>();
  rows.forEach(m => m.detail?.weaponIds?.split("|").forEach(id => weapons.set(id, (weapons.get(id) ?? 0) + 1)));
  const top = [...weapons].sort((a, b) => b[1] - a[1])[0];
  const gun = top && catalog.weapons.find(w => w.id === top[0] || w.skins.includes(top[0]));
  return <section className="r-card r-stack">
    <Heading icon={CalendarRange} title={dayLabel(day).slice(5) + " 至 " + dayLabel(day + 6).slice(5)}>
      <DateControls day={day} week set={setDay} />
    </Heading>
    <Segments label="周报内容" items={["数据概览", "本周收获", "猎场", "塔防", "最佳搭档"]} value={view} set={setView} />
    {!rows.length ? <Empty>本周暂无对局记录</Empty> : view === "数据概览" ? <>
      <div className="r-scene r-detail"><Picture path={mapArt(frequent[0])} />
        <div><small>最常游玩的地图</small><h2>{mapName(frequent[0])}</h2>
          <p>共挑战 {frequent[1].length} 次　最快通关 {summarize(frequent[1]).fastest}</p></div>
      </div>
      <Metrics items={[["总场次", stats.total], ["游戏时长", duration(stats.seconds)], ["胜场", stats.wins], ["MVP 次数", stats.mvp]]} />
      <ModeBreakdown rows={rows} />
    </> : view === "本周收获" ? <>
      <Metrics items={[["本周积分", amount(stats.score)], ["总击杀", amount(stats.kills)], ["场均金币", amount(stats.avgCoins)], ["常用武器", gun?.name ?? "—"]]} />
      <p className="r-note">金币与武器仅统计有详情的 {stats.details} 场。战绩文件不包含奖励清单。</p>
      <More to="drops">查看掉落记录</More>
    </> : view === "最佳搭档" ? demo ?
      <div className="r-item"><Trophy size={20} />夜航 <small>共同作战 {Math.ceil(rows.length / 2)} 场</small></div> :
      <Empty>战绩文件不含搭档信息，暂时无法统计。</Empty> :
      grouped.length ? grouped.map(([map, games]) => {
        const s = summarize(games);
        return <div key={map}><h3>{mapName(map)}</h3>
          <Metrics items={[["挑战", games.length], ["通关", s.wins], ["游戏时长", duration(s.seconds)], ["最快通关", s.fastest]]} /></div>;
      }) : <Empty>本周没有{view}记录</Empty>}
  </section>;
}
