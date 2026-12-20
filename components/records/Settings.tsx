import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  BookOpen, Check, ChevronRight, CircleHelp, Cloud, Database, Download, ExternalLink,
  FileJson, FolderOpen, KeyRound, Palette, Plus, Settings2, ShieldCheck, Trash2,
  Upload, UsersRound,
} from "lucide-react";
import { account as newAccount, isLegacyVault, readLegacyCredential, sealCredential } from "@/lib/records/local";
import { cloudAccountPatch, type CloudStatusResponse } from "@/lib/records/cloud-sync";
import { QueryError, scanMiniProgramCookieFromHar } from "@/lib/records/query";
import { canQuery, checkCloudDevices, pullCloudAccount, pushCloudAccount, sessionFor, setCloudSyncSetting } from "@/lib/records/sync";
import {
  dateTime, dayLabel, dayNumber, exportFileName, mergeMatches, parseMatchesWithInfo,
  serializeMatchesCsv, type Match,
} from "@/lib/records/model";
import { Choice, Heading, Metrics, More, Picture, Toggle, usePanel } from "./shared";
import { QueryForm } from "./QueryForm";
import { ArchiveSettings, DisplaySettings, ScoreUnitSettings, SyncSettings } from "./ArchiveSettings";
import { OfficialAvatar } from "./ExtrasViews";

function Confirm({ label, text, run }: { label: string; text: string; run: () => Promise<boolean> }) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <div
      className="r-stack-sm"
      style={{
        padding: 12,
        borderRadius: 10,
        background: "var(--r-loss-bg)",
        border: "1px solid var(--r-loss-border)",
      }}
    >
      <p style={{ fontSize: 13, color: "#fca5a5" }}>{text}</p>
      <div className="r-wrap">
        <button type="button" className="r-btn" onClick={() => setAsk(false)}>
          取消
        </button>
        <button
          type="button"
          className="r-danger"
          onClick={async () => {
            if (await run()) setAsk(false);
          }}
        >
          确认{label}
        </button>
      </div>
    </div>
  ) : (
    <button type="button" className="r-danger" onClick={() => setAsk(true)}>
      <Trash2 size={14} />
      {label}
    </button>
  );
}

function NameFields({
  name,
  setName,
  region,
  setRegion,
}: {
  name: string;
  setName: (s: string) => void;
  region: string;
  setRegion: (s: string) => void;
}) {
  return (
    <div className="r-wrap">
      <input
        aria-label="账号备注"
        type="text"
        maxLength={24}
        placeholder="输入账号备注（如：QQ大号）"
        value={name}
        style={{ flex: "1.4 1 180px" }}
        onChange={(e) => setName(e.target.value)}
      />
      <Choice label="区服" value={region} options={["QQ 区", "微信区", "其他区服"]} onChange={setRegion} />
    </div>
  );
}

function LocalCredential() {
  const { account, update } = usePanel();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const secretRef = useRef<HTMLInputElement>(null);
  const vault = account.vault;

  async function handleHarFile(file: File) {
    setStatus("");
    if (file.size > 64 * 1024 * 1024) {
      setStatus("HAR 文件超过 64 MB，请只导出目标抓包会话。");
      return;
    }
    const text = await file.text();
    const scan = scanMiniProgramCookieFromHar(text);
    if (!scan.looksLikeHar) {
      setStatus("未识别到有效的 HAR 结构（缺少 log.entries）。");
      return;
    }
    if (!scan.cookie) {
      setStatus(`已扫描 ${scan.entryCount} 条请求，未找到逆战未来小程序战绩 Cookie。`);
      return;
    }
    if (secretRef.current) secretRef.current.value = scan.cookie;
    setStatus(`已从 ${scan.entryCount} 条记录中填入 Cookie，请确认后保存。`);
  }

  async function storeCookie(value: string) {
    const raw = canQuery() ? (await sessionFor(account, value)).cookie : value;
    const next = await sealCredential(raw, account.id);
    if (await update({ vault: next }, "凭证已在本机加密保存")) {
      setStatus("");
      if (canQuery()) window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  const legacy = isLegacyVault(vault);
  return (
    <section className="r-card r-stack-sm">
      <Heading icon={KeyRound} title="本地加密凭证">
        <span className="r-badge" data-tone={vault && !legacy ? "win" : "unfinished"}>
          {legacy ? "待迁移" : vault ? "已加密保存" : "未保存"}
        </span>
      </Heading>
      <p style={{ fontSize: 13 }}>
        Cookie 由当前浏览器生成的密钥加密保存在本机，不随战绩导出。
        {canQuery()
          ? "保存后会查询最新战绩，是否上传云端由账号的云端设置决定。查询时由 Worker 临时转发 Cookie 至腾讯，Cookie 不会写入云端。"
          : "未保存 Cookie 时仅查看本地档案，不会发起在线查询。"}
      </p>
      <p className="r-note">能使用此浏览器个人资料的人也能查询战绩。请只在自己的设备上保存。</p>

      {legacy && (
        <form
          className="r-stack-sm"
          autoComplete="off"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const oldPassword = (form.elements.namedItem("previous") as HTMLInputElement).value;
            form.reset();
            setBusy(true);
            setStatus("");
            try {
              const raw = await readLegacyCredential(vault, oldPassword).catch(() => null);
              if (raw === null) return setStatus("旧密码不正确或原凭证已损坏。也可以直接保存新的 Cookie。");
              await storeCookie(raw);
            } catch (err) {
              setStatus(err instanceof QueryError ? err.message : "迁移失败，已保留旧凭证。");
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>此账号使用旧版加密。输入一次旧密码即可迁移，也可以直接用下方的新 Cookie 替换。</p>
          <input type="password" name="previous" required autoComplete="off" aria-label="旧版凭证密码" placeholder="原本地密码（仅本次迁移使用）" />
          <button type="submit" className="r-primary" disabled={busy}>迁移旧凭证</button>
        </form>
      )}

      <details key={vault && !legacy ? "saved" : "new"} open={canQuery() && (!vault || legacy)}>
        <summary className="r-more">
          {vault ? "更新小程序 Cookie" : "保存小程序 Cookie"}
          <ChevronRight size={15} />
        </summary>
        <form
          className="r-stack-sm"
          style={{ marginTop: 12 }}
          autoComplete="off"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const value = secretRef.current?.value.trim();
            if (!value) return setStatus("凭证内容为空。");
            setBusy(true);
            setStatus("");
            try {
              await storeCookie(value);
            } catch (err) {
              setStatus(err instanceof QueryError ? err.message : "本地加密失败，请检查浏览器安全上下文和存储权限。");
            } finally {
              form.reset();
              setBusy(false);
            }
          }}
        >
          <div className="r-wrap">
            <input
              ref={secretRef}
              aria-label="Cookie"
              type="password"
              required
              maxLength={16384}
              autoComplete="off"
              placeholder="粘贴完整小程序 Cookie"
              style={{ flex: "1 1 220px" }}
            />
            <label className="r-btn" style={{ position: "relative", overflow: "hidden" }}>
              <Upload size={14} />
              从 HAR 提取
              <input
                type="file"
                accept=".har,.json,application/json"
                style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleHarFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <button disabled={busy} className="r-primary" type="submit">
            {busy ? "处理中…" : canQuery() ? "加密保存并同步" : "本地加密保存"}
          </button>
        </form>
      </details>
      {status && (
        <p role="status" className="r-note" style={{ color: "var(--r-accent)" }}>{status}</p>
      )}
      {vault && (
        <Confirm
          label="移除凭证"
          text="删除本地密钥和凭证，停止自动同步。保留当前账号的战绩与配装计划。"
          run={() => {
            setStatus("");
            return update({ vault: undefined }, "本地凭证已移除");
          }}
        />
      )}
    </section>
  );
}

function CloudSyncSettings() {
  const { account, update } = usePanel();
  const [busy, setBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [statusError, setStatusError] = useState("");
  const legacy = isLegacyVault(account.vault);
  const available = canQuery() && !!account.vault && !legacy;
  const enabled = cloudStatus?.syncEnabled ?? false;

  useEffect(() => {
    if (!available) {
      setCloudStatus(null);
      setStatusError("");
      return;
    }
    const controller = new AbortController();
    setCloudStatus(null);
    setStatusError("");
    void checkCloudDevices(account, controller.signal).then((result) => {
      if (result.error) setStatusError(result.error.message);
      else setCloudStatus(result);
    }).catch((error) => {
      if (!controller.signal.aborted) setStatusError(error instanceof QueryError ? error.message : "无法读取云端同步设置。");
    });
    return () => controller.abort();
  }, [account, available]);

  async function toggle() {
    if (!available || !cloudStatus) return;
    setBusy(true);
    try {
      const nextEnabled = !enabled;
      const changed = await setCloudSyncSetting(account, nextEnabled, AbortSignal.timeout(60000));
      let next = changed.account;
      if (nextEnabled) {
        const pulled = await pullCloudAccount(next, AbortSignal.timeout(60000));
        if (pulled.error) throw pulled.error;
        if (pulled.changed) {
          if (!await update(cloudAccountPatch(pulled.account))) return;
          next = pulled.account;
        }
        next = (await pushCloudAccount(next, AbortSignal.timeout(60000))).account;
      }
      if (await update(cloudAccountPatch(next), nextEnabled ? "已开启云端战绩同步" : "已关闭云端战绩同步")) {
        setCloudStatus({
          action: "status",
          deviceCount: cloudStatus.deviceCount,
          syncEnabled: nextEnabled,
          revision: next.cloud?.revision ?? changed.status.revision,
          updatedAt: next.cloud?.updatedAt ?? changed.status.updatedAt,
          hasCloudData: changed.status.hasCloudData,
        });
      }
    } catch (error) {
      setStatusError(error instanceof QueryError ? error.message : "云端同步设置保存失败。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="r-card r-stack-sm">
      <Heading icon={Cloud} title="云端战绩同步">
        <span className="r-badge" data-tone={enabled ? "win" : "unfinished"}>
          {!cloudStatus ? "读取中…" : enabled ? "已开启" : "本地优先"}
        </span>
      </Heading>
      <p style={{ fontSize: 13 }}>
        {!cloudStatus
          ? statusError || "正在读取云端账号设置。"
          : enabled
          ? "已开启后，登录会合并云端战绩，刷新或导入战绩后会自动上传。Cookie 和本地密钥始终只保存在当前浏览器。"
          : "默认只保存在当前浏览器。检测到同一账号在多个设备使用时，面板会提醒你开启同步。"}
      </p>
      {available ? (
        <button type="button" className={enabled ? "r-btn" : "r-primary"} disabled={busy || !cloudStatus} onClick={() => void toggle()}>
          {busy ? "保存中…" : enabled ? "关闭云端同步" : "开启云端同步"}
        </button>
      ) : (
        <p className="r-note">
          {!canQuery() ? "当前站点只支持本地导入，无法连接在线查询。" : legacy ? "请先迁移旧版凭证，再管理云端同步。" : "保存 Cookie 后即可管理云端同步。"}
        </p>
      )}
    </section>
  );
}

export function Accounts() {
  const { library, account, demo, save, update } = usePanel();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("QQ 区");
  const [alias, setAlias] = useState(account.name);
  const [server, setServer] = useState(account.region);
  const [editing, setEditing] = useState(false);

  return (
    <div className="r-columns">
      <div className="r-stack">
        {canQuery() && !demo && account.vault && !isLegacyVault(account.vault) && <QueryForm />}

        <section className="r-card">
          <Heading icon={UsersRound} title="本地账号档案">
            <More to="data">导入战绩</More>
          </Heading>
          {library.accounts.map((a) => {
            const active = a.id === account.id;
            const detailCount = a.matches.filter((m) => m.detail).length;
            return (
              <button
                key={a.id}
                type="button"
                className="r-item"
                aria-pressed={active}
                onClick={() => {
                  if (!active) void save({ ...library, active: a.id }, `已切换至 ${a.name}`);
                }}
              >
                <OfficialAvatar
                  url={a.extras?.profile?.avatarUrl}
                  label={a.extras?.profile?.nickname || a.name}
                  size={32}
                  radius={9}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: 14, color: active ? "var(--r-accent)" : undefined }}>
                    {a.name}
                  </b>
                  <small>
                    {a.region} · {a.matches.length} 场（{detailCount} 场含详情）
                    {a.vault ? " · 已保存加密凭证" : ""}
                  </small>
                </span>
                {active ? (
                  <span className="r-badge" data-tone="accent">
                    <Check size={12} />
                    当前
                  </span>
                ) : (
                  <small>切换</small>
                )}
              </button>
            );
          })}
        </section>

        {!demo && (
          <section className="r-card r-stack-sm">
            <Heading icon={UsersRound} title="当前账号信息">
              <button type="button" className="r-ghost" onClick={() => setEditing((v) => !v)}>
                {editing ? "取消编辑" : "编辑备注"}
              </button>
            </Heading>
            {editing ? (
              <div className="r-stack-sm">
                <NameFields name={alias} region={server} setName={setAlias} setRegion={setServer} />
                <button
                  type="button"
                  className="r-primary"
                  disabled={!alias.trim()}
                  onClick={async () => {
                    if (await update({ name: alias.trim(), region: server }, "账号信息已更新")) {
                      setEditing(false);
                    }
                  }}
                >
                  保存修改
                </button>
              </div>
            ) : (
              <p style={{ fontSize: 13.5 }}>
                {account.name} · {account.region}
                <small style={{ marginTop: 4 }}>
                  {account.sync
                    ? `最近在线同步：${dateTime(account.sync.at)}（S${account.sync.season}）`
                    : account.importedAt
                      ? `最近文件导入：${dateTime(account.importedAt)}`
                      : "尚未导入或同步任何战绩"}
                </small>
              </p>
            )}
            <Confirm
              label="删除此账号"
              text="删除后将永久移除该账号的全部战绩、收藏、置顶、配装计划和本地凭证。"
              run={() =>
                save(
                  { ...library, accounts: library.accounts.filter((a) => a.id !== account.id), active: "demo" },
                  "账号已删除",
                )
              }
            />
          </section>
        )}
      </div>

      <aside className="r-stack">
        {!demo && <LocalCredential />}
        {!demo && <CloudSyncSettings />}

        <section className="r-card r-stack-sm">
          <Heading icon={Plus} title="新建本地账号" />
          {demo && canQuery() && (
            <p style={{ fontSize: 13 }}>创建独立账号并加密保存本人小程序 Cookie 后，即可开启在线查询，检测到多设备后再选择云端战绩同步。</p>
          )}
          <NameFields name={name} region={region} setName={setName} setRegion={setRegion} />
          <button
            type="button"
            className="r-primary"
            disabled={!name.trim()}
            onClick={() => {
              const next = newAccount(crypto.randomUUID(), name.trim(), region);
              setName("");
              void save({ ...library, accounts: [...library.accounts, next], active: next.id }, `已创建账号 ${next.name}`);
            }}
          >
            <Plus size={15} />
            创建并切换
          </button>
          <p className="r-note">每个账号完全隔离保存战绩、收藏、置顶和配装计划，无需游戏密码。</p>
        </section>

        {demo && (
          <section className="r-card r-stack-sm">
            <Heading icon={ShieldCheck} title="关于演示账号" />
            <p style={{ fontSize: 13 }}>
              演示账号仅用于体验界面与交互，示例对局不会写入真实账号档案。你可以直接导入 JSON 自动创建个人账号，或在上方手动创建。
            </p>
          </section>
        )}
      </aside>
    </div>
  );
}

function downloadMatches(rows: Match[], csv: boolean) {
  const content = csv ? serializeMatchesCsv(rows) : JSON.stringify(rows, null, 2);
  const url = URL.createObjectURL(new Blob([content], { type: csv ? "text/csv;charset=utf-8" : "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(csv);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Data() {
  const { account, demo, library, save, update } = usePanel();
  const [pending, setPending] = useState<{ matches: Match[]; format: "android" | "pc"; parsedCount: number } | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("我的账号");
  const [region, setRegion] = useState("QQ 区");
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const rows = account.matches;
  const detailCount = rows.filter((m) => m.detail).length;

  async function readFile(file: File) {
    setPending(null);
    setError("");
    setReading(true);
    try {
      if (!file.name.toLowerCase().endsWith(".json") || file.size > 32 * 1024 * 1024) {
        throw new Error("仅支持不超过 32 MB 的 .json 战绩文件，请勿选择含凭证的整包备份。");
      }
      const parsed = parseMatchesWithInfo(await file.text());
      const deduped = mergeMatches([], parsed.matches);
      setPending({ matches: deduped, format: parsed.format, parsedCount: parsed.parsedCount });
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "JSON 语法解析失败，请确认文件完整无截断。"
          : e instanceof Error
            ? e.message
            : "无法读取文件。",
      );
    } finally {
      setReading(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void readFile(file);
  }

  async function commit() {
    if (!pending) return;
    const target = demo ? newAccount(crypto.randomUUID(), name.trim(), region) : account;
    const merged = mergeMatches(target.matches, pending.matches);
    const added = merged.length - target.matches.length;
    const next = { ...target, matches: merged, importedAt: Math.floor(Date.now() / 1000) };
    if (
      await save(
        {
          ...library,
          active: next.id,
          accounts: demo ? [...library.accounts, next] : library.accounts.map((a) => (a.id === target.id ? next : a)),
        },
        `导入完成，新增 ${added} 场（共 ${merged.length} 场）`,
      )
    ) {
      if (!demo && canQuery() && next.vault && !isLegacyVault(next.vault)) {
        try {
          const status = await checkCloudDevices(next, AbortSignal.timeout(60000));
          if (!status.error && status.syncEnabled) {
            const pushed = await pushCloudAccount(next, AbortSignal.timeout(60000));
            if (!await update(cloudAccountPatch(pushed.account), "", next)) {
              setError("本机已完成导入，但云端状态写回失败。刷新后会再次尝试同步。");
              setPending(null);
              return;
            }
          }
        } catch (error) {
          setError(`本机已完成导入，但云端同步失败。${error instanceof QueryError ? error.message : "稍后刷新重试。"}`);
          setPending(null);
          return;
        }
      }
      setPending(null);
      window.location.hash = "overview";
    }
  }

  const previewNewCount = pending
    ? demo
      ? pending.matches.length
      : mergeMatches(account.matches, pending.matches).length - account.matches.length
    : 0;
  const previewDetailCount = pending ? pending.matches.filter((m) => m.detail).length : 0;
  const previewOldest = pending?.matches.at(-1)?.eventTimeUnix;
  const previewNewest = pending?.matches[0]?.eventTimeUnix;

  return (
    <div className="r-columns">
      <section className="r-card r-stack">
        <Heading icon={FolderOpen} title="导入历史战绩" />
        <p style={{ fontSize: 13 }}>
          同时兼容两种导出格式，浏览器本地解析，默认不上传：
          <br />
          1. <b>反重力 Android 版</b>：「设置 → 导出历史战绩为纯文本格式（JSON）」（含单局 Boss 伤害与配装详情）。
          <br />
          2. <b>反重力 PC 版</b>：导出的 <code className="r-mono">nzm_matches.json</code> 对局文件。
        </p>

        <label
          className="r-file"
          data-drag={dragging || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            type="file"
            accept=".json,application/json"
            disabled={reading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void readFile(file);
              e.target.value = "";
            }}
          />
          <FileJson size={30} />
          <strong>{reading ? "正在解析文件…" : "拖拽或点击选择战绩 JSON"}</strong>
          <small>支持 Android 导出 JSON & PC 端 nzm_matches.json · 最大 32 MB</small>
        </label>

        {error && (
          <p className="r-alert" role="alert">
            {error}
          </p>
        )}

        {pending && (
          <div className="r-formula-box">
            <div className="r-between">
              <strong style={{ color: "var(--r-text)" }}>识别结果</strong>
              <span className="r-badge" data-tone="accent">
                {pending.format === "android" ? "反重力 Android 格式" : "反重力 PC 端格式"}
              </span>
            </div>
            <Metrics
              columns={4}
              items={[
                ["识别独立对局", `${pending.matches.length} 场`],
                ["预计新增", `+${previewNewCount} 场`],
                ["包含详情", `${previewDetailCount} 场`],
                [
                  "时间跨度",
                  previewOldest && previewNewest
                    ? `${dayLabel(dayNumber(previewOldest)).slice(5)} ~ ${dayLabel(dayNumber(previewNewest)).slice(5)}`
                    : "—",
                ],
              ]}
            />
            {demo ? (
              <div className="r-stack-sm">
                <small>首次导入将为你创建一个独立的本地账号（不覆盖演示账号）：</small>
                <NameFields name={name} region={region} setName={setName} setRegion={setRegion} />
              </div>
            ) : (
              <p className="r-note">
                将按房间号合并至「{account.name} · {account.region}」，已缓存的单局详情不会被空值覆盖。
              </p>
            )}
            <div className="r-wrap">
              <button type="button" className="r-primary" disabled={demo && !name.trim()} onClick={commit}>
                确认导入
              </button>
              <button type="button" className="r-btn" onClick={() => setPending(null)}>
                取消
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="r-card r-stack">
        <Heading icon={Database} title={demo ? "演示账号数据" : `${account.name} · 导出与维护`}>
          <More to="accounts">切换账号</More>
        </Heading>
        <Metrics
          columns={2}
          items={[
            ["已保存对局", `${rows.length} 场`],
            ["含单局详情", `${detailCount} 场`],
            ["收藏 / 置顶", `${account.favorites.length} / ${account.pinned.length}`],
            ["规划武器", `${account.plans.length} 把`],
          ]}
        />
        <p style={{ fontSize: 13 }}>
          JSON 可用于跨浏览器备份，包含已缓存的对局、官方补充数据、活动收集品和匿名队员名次、伤害与金币，不含 Cookie、密钥或临时队员身份。
        </p>
        <div className="r-wrap">
          <button type="button" className="r-btn" disabled={!rows.length} onClick={() => downloadMatches(rows, false)}>
            <Download size={15} />
            导出 JSON
          </button>
          <button type="button" className="r-btn" disabled={!rows.length} onClick={() => downloadMatches(rows, true)}>
            <Download size={15} />
            导出 CSV
          </button>
        </div>
        {!demo && rows.length > 0 && (
          <Confirm
            label="清空战绩"
            text="将清空当前账号的全部对局、收藏和置顶记录。保留配装和凭证，下次同步会重新拉取近期对局。"
            run={() =>
              update(
                { matches: [], favorites: [], pinned: [], importedAt: undefined, sync: undefined, summary: undefined, weeks: undefined, official: undefined },
                "已清空当前账号战绩",
              )
            }
          />
        )}
      </section>
      <ArchiveSettings />
    </div>
  );
}

function Option({ children, href }: { children: ReactNode; href: string }) {
  return (
    <a className="r-item" href={href}>
      {children}
      <ChevronRight size={15} style={{ color: "var(--r-muted)" }} />
    </a>
  );
}

const ACCENT_LABELS = {
  amber: "琥珀",
  mint: "青绿",
  blue: "天蓝",
  pink: "樱粉",
  violet: "紫藤",
  coral: "珊瑚",
} as const;

export function Settings() {
  const { library, setPrefs, account, demo } = usePanel();
  const prefs = library.prefs;

  function toggle(key: "hideAccount" | "compactScores" | "hideMecha" | "dense") {
    void setPrefs({ [key]: !prefs[key] });
  }

  return (
    <div className="r-halves">
      <section className="r-card r-stack-sm">
        <Heading icon={Palette} title="外观与显示偏好" />
        <div className="r-stack-sm" style={{ paddingBottom: 4 }}>
          <small>强调色主题</small>
          <div className="r-wrap">
            {(Object.keys(ACCENT_LABELS) as (keyof typeof ACCENT_LABELS)[]).map((accent) => (
              <button
                key={accent}
                type="button"
                data-accent={accent}
                className="r-swatch"
                aria-pressed={prefs.accent === accent}
                onClick={() => setPrefs({ accent })}
              >
                <i />
                {ACCENT_LABELS[accent]}
              </button>
            ))}
          </div>
        </div>
        <div className="r-setting-list">
          <DisplaySettings />
          <Toggle
            label="紧凑对局列表"
            hint="压缩列表行距与缩略图高度，单屏显示更多战绩"
            checked={prefs.dense}
            toggle={() => toggle("dense")}
          />
          <div className="r-setting-unit-block">
            <Toggle
              label="简写积分单位"
              hint="将百万/千万积分显示为「万 / 亿」，关闭则显示完整千分位"
              checked={prefs.compactScores}
              toggle={() => toggle("compactScores")}
            />
            <ScoreUnitSettings />
          </div>
          <Toggle
            label="隐藏概览账号昵称"
            hint="截图或分享战绩时隐藏账号备注"
            checked={prefs.hideAccount}
            toggle={() => toggle("hideAccount")}
          />
          <Toggle
            label="列表隐藏机甲战"
            hint="在最近对局与历史战绩中过滤机甲战"
            checked={prefs.hideMecha}
            toggle={() => toggle("hideMecha")}
          />
        </div>
      </section>

      <SyncSettings />
      <section className="r-card">
        <Heading icon={Settings2} title="账号、数据与说明" />
        <Option href="#accounts">
          <span>
            账号管理与本地凭证
            <small>{demo ? "当前为演示账号" : account.vault ? "已保存本地加密凭证" : "未保存凭证"}</small>
          </span>
        </Option>
        <Option href="#data">
          <span>
            导入与导出战绩
            <small>支持 Android JSON / PC nzm_matches.json 与 CSV 导出</small>
          </span>
        </Option>
        <Option href="#week">
          <span>
            战绩周报
            <small>按周一至周日汇总作战节奏与常用武器</small>
          </span>
        </Option>
        <Option href="#welcome">
          <span>
            使用指南
            <small>数据合并规则、隐私边界与在线同步说明</small>
          </span>
        </Option>
        <Option href="#about">
          <span>
            关于与开源致谢
            <small>统计口径公式（带飞局、实力局、猎场积分、综合分档位）</small>
          </span>
        </Option>
      </section>
    </div>
  );
}

export function Theme() {
  const { library, setPrefs } = usePanel();
  const { prefs } = library;
  return (
    <section className="r-card r-stack-sm">
      <Heading icon={Palette} title="战绩面板外观" />
      <div className="r-wrap">
        {(Object.keys(ACCENT_LABELS) as (keyof typeof ACCENT_LABELS)[]).map((accent) => (
          <button
            key={accent}
            type="button"
            data-accent={accent}
            className="r-swatch"
            aria-pressed={prefs.accent === accent}
            onClick={() => setPrefs({ accent })}
          >
            <i />
            {ACCENT_LABELS[accent]}
          </button>
        ))}
      </div>
      <div className="r-setting-list">
        <DisplaySettings />
        <Toggle
          label="紧凑显示对局列表"
          checked={prefs.dense}
          toggle={() => setPrefs({ dense: !prefs.dense })}
        />
        <ScoreUnitSettings />
      </div>
    </section>
  );
}

export function Welcome() {
  return (
    <section className="r-card r-stack">
      <div className="r-scene r-detail-banner">
        <Picture path="/webp/images/overlimit/maps/T_Bg_Loading_78.webp" sizes="1200px" />
        <small style={{ color: "#cfd4df" }}>逆战未来 维基</small>
        <h3>使用指南</h3>
      </div>
      <Heading icon={BookOpen} title="基本用法" />
      <p>
        打开「导入与导出」，选择反重力 Android 版导出的 JSON 或 PC 端 <code>nzm_matches.json</code> 即可导入。重复导入时按房间号合并，已有的单局详情不会被空值覆盖。
      </p>
      <p>
        每个账号独立保存战绩、置顶、收藏和配装计划。默认只保存在当前浏览器，检测到同一账号在多个设备使用时会提醒开启云同步。开启后，登录会合并云端战绩，刷新或导入战绩后自动上传。Cookie 和密钥只存在当前浏览器。清除站点数据或换浏览器前仍可导出 JSON 作为额外备份。
      </p>
      {canQuery() ? (
        <p>
          在「账号与凭证」添加本人账号并加密保存 Cookie。保存后会自动查询最新战绩。检测到多设备后可在提示或账号设置中开启云同步。浏览历史战绩时会分批补查已结束的猎场对局，包括只有伤害汇总的旧记录。移除凭证后仍能查看本地战绩。
        </p>
      ) : (
        <p>
          线上站点只读本地导入的战绩文件，无需也无法上传任何登录凭证。
        </p>
      )}
      <div className="r-wrap">
        <a className="r-primary" href="#data">
          导入战绩
        </a>
        <a className="r-btn" href="#overview">
          返回概览
        </a>
      </div>
    </section>
  );
}

export function About() {
  return (
    <section className="r-card r-stack">
      <Heading icon={CircleHelp} title="关于战绩面板与统计口径" />
      <p>
        本模块为非官方玩家数据分析工具，协议、地图赛季排序、难度归一与指标口径参考 Perpetual-Memories 维护的《反重力数据面板 Android 版》及哈曼的《NZM》。游戏素材与商标归原权利人所有。
      </p>

      <div className="r-formula-box">
        <div className="r-formula-step">
          <b>带飞局：</b>
          <span>个人 Boss 伤害 ≥ 队内最高队友 Boss 伤害 × 2，且该队友伤害 &gt; 0（同时满足时优先于实力局）。</span>
        </div>
        <div className="r-formula-step">
          <b>实力局：</b>
          <span>个人 Boss 伤害占全队 Boss 伤害 ≥ 40%。</span>
        </div>
        <div className="r-formula-step">
          <b>猎场积分：</b>
          <span>仅统计僵尸猎场通关场次，权重为 英雄 × 1、炼狱 × 2、超限 × 3、折磨 × 4。</span>
        </div>
        <div className="r-formula-step">
          <b>攻击力档位：</b>
          <span>根据本局金币查 29 档攻击力表（400 金币 25% 至 322,700 金币 1500%），档位修正效率 E = Boss 伤害 ÷ 档位倍数。</span>
        </div>
        <div className="r-formula-step">
          <b>全队综合分</b>
          <span>取本人 Boss 伤害占比与相对效率的乘积，再开平方。相对效率为个人 E 除以全队最高 E。点开任一队员可查看算式，伤害或金币为零时显示“—”。</span>
        </div>
        <div className="r-formula-step">
          <b>今日机甲战：</b>
          <span>按北京时间自然日统计，机甲战按名次展示且不计入猎场/塔防/追猎胜率与每日简报。</span>
        </div>
      </div>

      <div>
        <a
          className="r-item"
          href="https://github.com/Perpetual-Memories/antigravitypanel-android"
          rel="noreferrer"
          target="_blank"
        >
          <span>
            反重力数据面板 Android 版
            <small>MIT License · 协议、综合分、地图赛季分布与每日简报参考</small>
          </span>
          <ExternalLink size={15} />
        </a>
        <a className="r-item" href="https://github.com/HaMan412/NZM" rel="noreferrer" target="_blank">
          <span>
            哈曼 · NZM
            <small>战绩查询生态起点</small>
          </span>
          <ExternalLink size={15} />
        </a>
      </div>
      <More to="welcome">查看使用指南</More>
    </section>
  );
}
