import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { dateTime, type Match } from "@/lib/records/model";
import { QueryError } from "@/lib/records/query";
import { queryAccount } from "@/lib/records/sync";
import { Heading, usePanel } from "./shared";

export function QueryForm({ match }: { match?: Match }) {
  const { account, update, syncing, refresh } = usePanel();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function loadDetail() {
    if (!match || pending.current || syncing) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const change = await queryAccount(account, controller.signal, match);
      if (!controller.signal.aborted) await update(change, "已保存本局详情");
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof QueryError ? err.message : "查询失败，请稍后重试。");
      }
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  return (
    <section className="r-card r-card-accent r-stack-sm">
      <Heading icon={RefreshCw} title={match ? "补查本局详情" : "自动同步战绩"}>
        <span className="r-badge" data-tone="accent">
          {account.sync ? `上次同步 ${dateTime(account.sync.at)}` : "本机 Worker"}
        </span>
      </Heading>
      {!match && (
        <p style={{ fontSize: 13 }}>
          打开面板或切换到此账号时，自动同步猎场、塔防和时空追猎，并补查最近五场新猎场对局的详情。
        </p>
      )}
      <div className="r-wrap">
        <button type="button" disabled={busy || syncing} className="r-primary" onClick={match ? loadDetail : refresh}>
          {busy ? "查询中…" : syncing ? "同步中…" : match ? "补查详情" : "立即同步"}
        </button>
        {busy && (
          <button className="r-btn" type="button" onClick={() => pending.current?.abort()}>取消</button>
        )}
      </div>
      {error && <p role="alert" className="r-alert" style={{ marginBottom: 0 }}>{error}</p>}
    </section>
  );
}
