import { useEffect, useEffectEvent, useState } from "react";
import { CalendarRange, RefreshCw } from "lucide-react";
import { dateTime, duration, percent } from "@/lib/records/model";
import { QueryError } from "@/lib/records/query";
import { queryOfficial } from "@/lib/records/sync";
import { Heading, Metrics, usePanel } from "./shared";
import { PlayerName, useRoster } from "./MatchExtras";

export function OfficialWeek({ date }: { date: string }) {
  const { account, online, update, demo } = usePanel();
  const { roster, button } = useRoster(date);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState("");
  const saved = account.weeks?.find(w => w.date === date);
  const load = useEffectEvent(async (signal: AbortSignal) => {
    setStatus("正在查询官方周报…");
    try {
      const result = await queryOfficial(account, signal, date);
      if (signal.aborted || result.action !== "weekly") return;
      const { report } = result;
      const count = Object.keys(report.parts).length;
      const merged = { ...report, parts: { ...saved?.parts, ...report.parts } };
      const weeks = [merged, ...(account.weeks ?? []).filter(w => w.date !== date)];
      const ok = await update({ weeks }, "", account);
      if (!signal.aborted) setStatus(!ok ? "未保存，请重试。" :
        count < 6 ? `本次取得 ${count}/6 项，缺失项目沿用同周缓存。` : "");
    } catch (err) {
      if (!signal.aborted) setStatus(err instanceof QueryError && err.code !== "unavailable"
        ? err.message : "这一周暂未取得官方数据。");
    }
  });
  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [date, retry, online, account.sync]);

  if (demo || (!saved && !online)) return null;
  const { overview, hunt, tower, partner, keyword, items } = saved?.parts ?? {};
  const games = partner?.games ?? 0;
  const bond = games >= 41 ? "生死与共" : games >= 21 ? "形影相随" : games >= 11 ? "渐入佳境" : "一见如故";
  return (
    <section className="r-card r-stack">
      <Heading icon={CalendarRange} title="腾讯官方周报">
        <div className="r-wrap">
          {keyword?.keyword && <span className="r-badge" data-tone="accent">{keyword.keyword}</span>}
          {saved && <small>更新于 {dateTime(saved.at)}</small>}
          {online && <button type="button" className="r-more" onClick={() => setRetry(n => n + 1)}>
            <RefreshCw size={14} />重新拉取
          </button>}
        </div>
      </Heading>
      {online && status && <p className="r-note" role="status">{status}</p>}
      {overview && <Metrics columns={3} items={[
        ["游戏时长", duration(overview.seconds)],
        ["赛季等级", `Lv.${overview.start} → ${overview.end}`],
        ["猎场 / 塔防 / 排位", `${overview.hunt} / ${overview.tower} / ${overview.rank}`],
      ]} />}
      <div className="r-halves">
        {[hunt, tower].map((part, i) => part && (
          <div className="r-stack-sm r-week-part" key={i}>
            <b>{i ? "塔防" : "猎场"} · {part.wins} / {part.games} 场通关</b>
            <small>累计 {duration(part.seconds)}</small>
            {part.map && <p>{part.map.name} · {part.map.wins} / {part.map.games} 场通关<br />
              总用时 {duration(part.map.seconds)} · 最快 {duration(part.map.fastest)}</p>}
            {"weapons" in part ? <>
              <small>常用主武器</small>
              {part.weapons.map((w, j) => <div key={j} className="r-between"><span>{w.name}</span><b>{duration(w.seconds)}</b></div>)}
            </> : <>
              <small>部署陷阱 {part.placed} 次</small>
              {part.traps.map((t, j) => <div key={j} className="r-between"><span>{t.name}</span><b>{t.count} 次</b></div>)}
            </>}
          </div>
        ))}
        {items && <div className="r-stack-sm r-week-part">
          <b>钛金宝箱 · {items.chests} 次</b>
          {items.drops.length > 0 && <small>欧皇时刻</small>}
          {items.drops.map((d, i) => <div key={i}>{d.name} · {d.map}<small>{d.time}</small></div>)}
          {items.fragments.length > 0 && <small>传说武器碎片进度</small>}
          {items.fragments.map((f, i) => <div className="r-between" key={i}>
            <span>{f.name}</span><span>{f.start} → {f.end} / {f.required}</span>
          </div>)}
        </div>}
        {(partner !== undefined || keyword?.eggs.length) ? <div className="r-stack-sm r-week-part">
          {partner ? <>
            <div className="r-between">
              <b>最佳搭档{games > 0 && ` · ${bond}`}</b>
              {games > 0 && button}
            </div>
            {roster && <PlayerName person={roster[0]} fallback="搭档" />}
            <p>组队 {partner.games} 场 · 占全部对局 {percent(partner.games, partner.totalGames)}</p>
            <p>共同游戏 {duration(partner.seconds)} · 占在线时长 {percent(partner.seconds, partner.totalSeconds)}</p>
          </> : partner === null && <small>本周没有固定搭档记录</small>}
          {!!keyword?.eggs.length && <small>本周彩蛋</small>}
          {keyword?.eggs.map((e, i) => <div key={i}><b>{e.title}</b><p>{e.description}</p></div>)}
        </div> : null}
      </div>
    </section>
  );
}
