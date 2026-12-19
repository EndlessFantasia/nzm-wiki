import { RefreshCw } from "lucide-react";
import { dateTime, type Match } from "@/lib/records/model";
import { Heading, usePanel } from "./shared";

export function QueryForm({ match }: { match?: Match }) {
  const { account, syncing, refresh, details, paused, togglePause } = usePanel();
  if (paused) return <button type="button" className="r-btn" onClick={togglePause}>已暂停联网，点击继续同步</button>;
  const waiting = match && details.waiting;
  return (
    <section className="r-card r-card-accent r-stack-sm">
      <Heading icon={RefreshCw} title={match ? match.detail ? "补查全队评分" : "补查本局详情" : "自动同步战绩"}>
        <span className="r-badge" data-tone="accent">
          {account.sync ? `上次同步 ${dateTime(account.sync.at)}` : "本机 Worker"}
        </span>
      </Heading>
      {!match && (
        <p style={{ fontSize: 13 }}>
          打开面板或切换账号会自动同步战绩，并查询最近五场新猎场对局的详情。浏览历史时，每轮再顺序补查最多六场已结束的猎场对局。
        </p>
      )}
      <div className="r-wrap">
        <button type="button" disabled={!!waiting || syncing} className="r-primary"
          onClick={() => match && !details.syncError ? details.load(match) : refresh()}>
          {waiting ? "正在补查…" : syncing ? "同步中…" : details.syncError ? "重试同步" : match ? "补查详情" : "立即同步"}
        </button>
        {match && details.cancel && (
          <button className="r-btn" type="button" onClick={details.cancel}>取消</button>
        )}
      </div>
      {match && !waiting && (details.syncError || details.error || details.missed) && (
        <p role="alert" className="r-note">{details.syncError || details.error || "本局暂未提供完整详情，可稍后重试。"}</p>
      )}
    </section>
  );
}
