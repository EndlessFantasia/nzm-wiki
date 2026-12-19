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

  return (
    <section className="r-card r-card-accent r-stack-sm">
      <Heading icon={RefreshCw} title={match ? "补查本局详情" : "本机在线同步"}>
        <span className="r-badge" data-tone="accent">
          {account.sync ? `上次同步 ${dateTime(account.sync.at)}` : "本机 Worker"}
        </span>
      </Heading>
      {!match && (
        <p style={{ fontSize: 13 }}>
          {account.name} · {account.region}：增量同步猎场、塔防与时空追猎并按房间号合并，自动补全最近五场新猎场对局详情。
        </p>
      )}
      <p className="r-note">
        解锁密码仅在当前浏览器内存解密。查询期间将 Cookie 经回环地址交由本机 Worker 转发至腾讯官方接口，不落盘、不留日志。
      </p>
      <form
        className="r-wrap"
        autoComplete="off"
        onSubmit={async (event) => {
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
            const notice = match
              ? "已保存本局详情"
              : !change.matches.length
                ? "查询成功，暂无对局"
                : added
                  ? `同步完成，新增 ${added} 场`
                  : "战绩已更新，没有新增对局";
            if ((await update(change, notice)) && !match && !controller.signal.aborted) {
              window.location.hash = "overview";
            }
          } catch (err) {
            if (!controller.signal.aborted) {
              setError(err instanceof QueryError ? err.message : "查询失败，请稍后重试。");
            }
          } finally {
            pending.current = null;
            setBusy(false);
          }
        }}
      >
        <input
          type="password"
          name="unlock"
          aria-label="查询解锁密码"
          placeholder="输入本地解锁密码"
          required
          disabled={busy}
          autoComplete="off"
          style={{ flex: "1 1 180px" }}
        />
        <button type="submit" disabled={busy} className="r-primary">
          {busy ? "查询中…" : match ? "解锁并补查详情" : "解锁并同步战绩"}
        </button>
        {busy && (
          <button type="button" className="r-btn" onClick={() => pending.current?.abort()}>
            取消
          </button>
        )}
      </form>
      {error && (
        <p role="alert" className="r-alert" style={{ marginBottom: 0 }}>
          {error}
        </p>
      )}
    </section>
  );
}
