import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { dateTime, type Match } from "@/lib/records/model";
import { QueryError } from "@/lib/records/query";
import { queryAccount } from "@/lib/records/sync";
import { Heading, usePanel } from "./shared";

export function QueryForm({ match }: { match?: Match }) {
  const { account, update } = usePanel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  return <section className="r-card r-stack r-query">
    <Heading icon={RefreshCw} title={match ? "查询本局详情" : "在线查询"}>
      <span className="r-note">{account.sync ? "上次同步 " + dateTime(account.sync.at) : "本机测试"}</span>
    </Heading>
    {!match && <p>{account.name} · {account.region}　同步猎场、塔防和时空追猎，按房间号合并。自动补充最近五场新猎场对局的详情。</p>}
    <p className="r-note">解锁密码只在浏览器内使用。本次查询会将 Cookie 交给本机 Worker，临时转发至腾讯战绩接口。</p>
    <form className="r-wrap" autoComplete="off" onSubmit={async event => {
      event.preventDefault();
      if (pending.current) return;
      const form = event.currentTarget;
      const password = (form.elements.namedItem("unlock") as HTMLInputElement).value;
      form.reset();
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      setError("");
      try {
        const change = await queryAccount(account, password, controller.signal, match);
        const added = change.matches.length - account.matches.length;
        const notice = match ? "已保存本局详情" : !change.matches.length ? "查询成功，暂无对局" :
          added ? `同步完成，新增 ${added} 场` : "战绩已更新，没有新增对局";
        if (await update(change, notice) && !match && !controller.signal.aborted) window.location.hash = "history";
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof QueryError ? err.message : "查询失败，请稍后重试。");
      } finally {
        pending.current = null;
        setBusy(false);
      }
    }}>
      <input type="password" name="unlock" aria-label="查询解锁密码" placeholder="本地解锁密码" required disabled={busy} autoComplete="off" />
      <button type="submit" disabled={busy} className="r-primary">{busy ? "查询中…" : match ? "解锁并查询详情" : "解锁并同步战绩"}</button>
      {busy && <button className="r-btn" type="button" onClick={() => pending.current?.abort()}>取消</button>}
    </form>
    {error && <p role="alert" className="r-alert">{error}</p>}
  </section>;
}
