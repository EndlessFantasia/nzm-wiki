"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import type { BuildCatalog } from "@/lib/build-catalog";
import {
  ArrowRight, Check, Copy, KeyRound, LockKeyhole, LogOut, Plus, RefreshCw, ShieldCheck, Users, X,
} from "lucide-react";
import { readLink, send, StudioError, type Command, type Dashboard, type LinkMode } from "./api";

const GuideDesk = dynamic(() => import("./GuideDesk").then((mod) => mod.GuideDesk), {
  loading: () => <p role="status">正在加载编辑器…</p>,
});

const panel = "min-w-0 rounded-panel border border-line bg-surface-2";
const input = "w-full min-w-0 rounded-control border border-line bg-surface-inset px-3 py-2.5 text-base outline-none placeholder:text-foreground-subtle hover:border-line-strong focus:border-accent sm:text-sm";
const button = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-control px-3 text-sm font-medium transition-colors outline-none focus-visible:underline disabled:cursor-wait disabled:opacity-60";
const primary = button + " bg-accent text-canvas hover:brightness-110";
const secondary = button + " border border-line bg-surface-3 hover:bg-surface-hover";
const subtle = button + " text-foreground-secondary hover:bg-surface-hover hover:text-foreground-strong";
const label = "grid min-w-0 gap-2 text-sm text-foreground-secondary";
type Run = (command: Command, notice?: string) => Promise<void>;

function AccountForm({ mode, run, cancel, link }: {
  mode: "login" | "register" | "reset" | "password"; run: Run; cancel: () => void; link: LinkMode | null;
}) {
  const [error, setError] = useState("");
  const login = mode === "login";
  const register = mode === "register";
  const title = { login: "创作者登录", register: "接受创作邀请", reset: "重置密码", password: "修改密码" }[mode];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    const password = value("password");
    const username = value("username").trim();
    const remember = form.has("remember");
    if (!login && value("confirm") !== password) return setError("两次输入的密码不一致。");
    if (!password.trim()) return setError("密码不能全为空格。");
    setError("");
    if (login) return void run({ action: "login", username, password, remember });
    if (mode === "password") return void run({ action: "password", password, current: value("current") });
    if (!link) return;
    if (register) return void run({
      action: "register", username, nickname: value("nickname").trim(), password, remember, code: link.code,
    });
    void run({ action: "reset", code: link.code, password });
  }

  return (
    <form onSubmit={submit} className={panel + " mx-auto grid w-full max-w-[25rem] gap-5 p-6 sm:p-8"}>
      <div>
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-widest text-accent">
          <LockKeyhole size={16} /> NZM WIKI
        </div>
        <h1 className="text-2xl font-bold text-foreground-strong">{title}</h1>
      </div>
      {(login || register) && (
        <label className={label}>账号
          <input className={input} name="username" required autoComplete="username" autoCapitalize="none"
            spellCheck={false} pattern="[a-zA-Z0-9_\-]{3,32}" minLength={3} maxLength={32}
            placeholder={register ? "3–32 位字母、数字、下划线或短横线" : "输入账号"} />
        </label>
      )}
      {register && (
        <label className={label}>作者昵称
          <input className={input} name="nickname" required maxLength={24} placeholder="用于攻略署名" />
        </label>
      )}
      {mode === "password" && (
        <label className={label}>当前密码
          <input className={input} type="password" name="current" required autoComplete="current-password" maxLength={128} />
        </label>
      )}
      <label className={label}>{login || register ? "密码" : "新密码"}
        <input className={input} type="password" name="password" required minLength={login ? 1 : 12}
          autoComplete={login ? "current-password" : "new-password"} maxLength={128}
          placeholder={login ? "输入密码" : "至少 12 个字符"} />
      </label>
      {!login && (
        <label className={label}>确认密码
          <input className={input} type="password" name="confirm" required minLength={12}
            maxLength={128} autoComplete="new-password" placeholder="再次输入密码" />
        </label>
      )}
      {(login || register) && (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground-secondary">
          <input type="checkbox" name="remember" className="size-4 accent-accent" /> 保持登录 30 天
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <button type="submit" className={primary}>
        {login ? "登录" : register ? "创建账号并登录" : "保存新密码"} <ArrowRight size={16} />
      </button>
      {login ? (
        <p className="text-center text-xs text-foreground-muted">忘记密码请联系管理员</p>
      ) : (
        <button type="button" onClick={cancel} className={subtle}>{mode === "password" ? "取消" : "返回登录"}</button>
      )}
    </form>
  );
}

function LinkBox({ code, inviteId, dismiss }: { code: string; inviteId?: string; dismiss: () => void }) {
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const url = `${location.origin}${location.pathname}#${inviteId ? "invite" : "reset"}=${code}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      field.current?.select();
    }
  }
  return (
    <section className={panel + " space-y-3 p-4"}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-accent">{inviteId ? `作者邀请 #${inviteId.slice(0, 8)} · 24 小时有效` : "重置密码链接 · 30 分钟有效"}</h2>
        <button type="button" aria-label="关闭链接" className={subtle} onClick={dismiss}><X size={16} /></button>
      </div>
      <div className="flex min-w-0 gap-2">
        <input aria-label="一次性链接" ref={field} className={input} readOnly value={url} onFocus={(e) => e.target.select()} />
        <button className={secondary + " shrink-0"} onClick={copy}>
          {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "已复制" : "复制"}
        </button>
      </div>
      <p className="text-xs text-foreground-muted">仅显示一次，请先复制，再私发给本人。</p>
    </section>
  );
}

function time(seconds: number) {
  return new Date(seconds * 1000).toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short", hour12: false });
}

function Members({ data, run }: { data: Dashboard; run: Run }) {
  function confirm(member: Dashboard["members"][number], action: "issueReset" | "signOut" | "setEnabled") {
    const { id, nickname, username, enabled } = member;
    const name = `${nickname}（${username}）`;
    const message = {
      issueReset: `为 ${name} 生成密码重置链接？此前的重置链接会失效。`,
      signOut: `让 ${name} 在所有设备上退出登录？`,
      setEnabled: enabled ? `停用 ${name} 并让所有设备退出登录？` : `恢复 ${name} 的登录权限？`,
    }[action];
    if (!window.confirm(message)) return;
    if (action === "setEnabled") return void run({ action, id, enabled: !enabled }, enabled ? "已停用账号" : "已恢复账号");
    void run({ action, id }, action === "signOut" ? "已退出所有设备" : `请将链接发给 ${name}`);
  }
  return (
    <>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <h2 className="flex items-center gap-2 font-semibold"><Users size={18} />攻略作者 · {data.members.length}</h2>
          <div className="flex items-center gap-2">
            <button className={subtle} aria-label="刷新列表" onClick={() => run({ action: "session" }, "列表已更新")}><RefreshCw size={16} /></button>
            <button className={primary} onClick={() => run({ action: "invite" })}><Plus size={16} />邀请作者</button>
          </div>
        </div>
        {data.members.length === 0 && <p className="border-t border-line-subtle px-5 py-8 text-sm text-foreground-muted">暂无作者。生成邀请链接后，作者可以自行设置账号和密码。</p>}
        {data.members.map((m) => (
          <div key={m.id} className="flex flex-col gap-3 border-t border-line-subtle p-4 sm:px-5 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 break-all">
                <strong>{m.nickname}</strong>
                <span className="text-sm text-foreground-muted">@{m.username}</span>
                {!m.enabled && <span className="text-xs text-red-400">已停用</span>}
              </div>
              <p className="text-xs leading-5 text-foreground-muted">最近登录 {m.lastLogin ? time(m.lastLogin) : "暂无记录"} · {m.sessions} 个有效会话</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-1">
              {!!m.enabled && <>
                <button className={subtle} onClick={() => confirm(m, "issueReset")}>重置密码</button>
                <button className={subtle} onClick={() => confirm(m, "signOut")}>强制下线</button>
              </>}
              <button className={secondary + (m.enabled ? " text-red-400" : " text-accent")} onClick={() => confirm(m, "setEnabled")}>
                {m.enabled ? "停用" : "恢复"}
              </button>
            </div>
          </div>
        ))}
      </section>
      {data.invites.length > 0 && (
        <section className={panel}>
          <h2 className="p-4 font-semibold sm:px-5">待使用的邀请 · {data.invites.length}</h2>
          {data.invites.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 border-t border-line-subtle px-4 py-2 sm:px-5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-mono text-sm">#{i.id.slice(0, 8)}</span>
                <span className="text-xs text-foreground-muted">{time(i.expires)} 到期</span>
              </div>
              <button className={subtle + " shrink-0"} onClick={() => {
                if (window.confirm("撤销后该邀请将无法使用，确认撤销？")) void run({ action: "revoke", id: i.id }, "已撤销邀请");
              }}>撤销</button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

export function Studio({ catalog }: { catalog: BuildCatalog }) {
  const [guides, setGuides] = useState(false);
  const [data, setData] = useState<Dashboard | null>(null);
  const [link, setLink] = useState<LinkMode | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    // Following a second studio link in this tab only changes the fragment.
    function openLink() {
      if (readLink(location.hash)) location.reload();
    }
    async function start() {
      const initial = readLink(location.hash);
      try {
        const session = await send(initial ? { action: "checkLink", ...initial } : { action: "session" });
        if (active) {
          setLink(initial);
          setData(session);
        }
      } catch (e) {
        if (active && !(e instanceof StudioError && e.code === "expired")) {
          setError(e instanceof StudioError ? e.message : "暂时无法连接创作者服务，请稍后重试。");
        }
      } finally {
        if (active) {
          if (initial) history.replaceState(history.state, "", location.pathname);
          setReady(true);
        }
      }
    }
    window.addEventListener("hashchange", openLink);
    void start();
    return () => {
      active = false;
      window.removeEventListener("hashchange", openLink);
    };
  }, []);

  function cancel() {
    setEditing(false);
    setLink(null);
    setError("");
    setNotice("");
  }

  const run: Run = async (command, message = "") => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await send(command);
      setData(result);
      cancel();
      if (command.action === "password" || command.action === "reset") {
        setNotice("密码已更新，请使用新密码登录。");
      } else {
        setNotice(message);
      }
    } catch (e) {
      if (e instanceof StudioError && e.code === "expired") {
        setData(null);
        cancel();
      }
      setError(e instanceof StudioError ? e.message : "无法连接创作者服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const mode = editing ? "password" : link?.mode ?? "login";
  const form = !data || editing;
  const secret = data?.invite ?? data?.reset;
  if (guides && data) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
        <GuideDesk author={data.author} catalog={catalog} close={() => setGuides(false)} />
      </main>
    );
  }
  return (
    <main className={`mx-auto flex min-h-[calc(100dvh-var(--site-header-height))] max-w-5xl flex-col px-4 py-8 sm:px-8 sm:py-12 ${form ? "justify-center" : ""}`}>
      {!ready ? <p role="status" className="text-center text-sm text-foreground-muted">正在检查登录状态…</p> : (
        <fieldset disabled={busy} aria-busy={busy} className="min-w-0 space-y-5 disabled:opacity-75">
          {(notice || error) && (
            <p role={error ? "alert" : "status"} className={`break-all text-sm ${form ? "text-center" : ""} ${error ? "text-red-400" : "text-accent"}`}>
              {error || notice}
            </p>
          )}
          {form ? (
            <AccountForm key={mode} mode={mode} link={link} run={run} cancel={cancel} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold text-foreground-strong">创作者中心</h1>
                <button className={subtle} onClick={() => run({ action: "logout" })}><LogOut size={16} />退出登录</button>
              </div>
              <section className={panel + " flex flex-wrap items-center justify-between gap-4 p-5"}>
                <div className="min-w-0">
                  <p className="mb-2 flex items-center gap-1.5 text-xs text-accent">
                    <ShieldCheck size={15} />{data.author.role === "admin" ? "管理员" : "攻略作者"}
                  </p>
                  <h2 className="break-all text-lg font-bold">{data.author.nickname}</h2>
                  <p className="mt-1 break-all text-sm text-foreground-muted">@{data.author.username}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className={secondary} onClick={() => { cancel(); setEditing(true); }}><KeyRound size={16} />修改密码</button>
                  <button className={primary} onClick={() => {
                    cancel();
                    setData({ ...data, invite: undefined, reset: undefined });
                    setGuides(true);
                  }}>管理攻略 <ArrowRight size={16} /></button>
                </div>
              </section>
              {secret && <LinkBox key={secret} code={secret} inviteId={data.inviteId}
                dismiss={() => setData({ ...data, invite: undefined, reset: undefined })} />}
              {data.author.role === "admin" && <Members data={data} run={run} />}
            </>
          )}
        </fieldset>
      )}
    </main>
  );
}
