import { useState, type ReactNode } from "react";
import {
  BookOpen, Check, ChevronRight, CircleHelp, CircleUserRound, Database, Download, ExternalLink,
  FileJson, FolderOpen, KeyRound, Palette, Plus, Settings2, ShieldCheck, Trash2, UsersRound,
} from "lucide-react";
import { account as newAccount, checkPassword, sealCredential } from "@/lib/records/local";
import { QueryError } from "@/lib/records/query";
import { canQuery, sessionFor } from "@/lib/records/sync";
import { dateTime, mergeMatches, parseMatches, type Match } from "@/lib/records/model";
import { Choice, Heading, Metrics, More, Picture, Toggle, usePanel } from "./shared";
import { QueryForm } from "./QueryForm";

function Confirm({ label, text, run }: { label: string; text: string; run: () => Promise<boolean> }) {
  const [ask, setAsk] = useState(false);
  return ask ? <div className="r-stack">
    <p>{text}</p><div className="r-wrap">
      <button className="r-btn" onClick={() => setAsk(false)}>取消</button>
      <button className="r-danger" onClick={async () => { if (await run()) setAsk(false); }}>确认{label}</button>
    </div>
  </div> : <button className="r-danger" onClick={() => setAsk(true)}><Trash2 size={15} />{label}</button>;
}

function NameFields({ name, setName, region, setRegion }: {
  name: string; setName: (s: string) => void; region: string; setRegion: (s: string) => void;
}) {
  return <div className="r-row">
    <input aria-label="账号备注" type="text" maxLength={24} placeholder="账号备注" value={name} onChange={e => setName(e.target.value)} />
    <Choice label="区服" value={region} options={["QQ 区", "微信区", "其他区服"]} onChange={setRegion} />
  </div>;
}

function LocalCredential() {
  const { account, update } = usePanel();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const vault = account.vault;
  return <section className="r-card r-stack">
    <Heading icon={KeyRound} title="本地凭证"><span className="r-note">{vault ? "已加密保存" : "未保存"}</span></Heading>
    <p>Cookie 仅在此浏览器中加密保存，不参与导出。{canQuery()
      ? "请使用本人小程序的完整 Cookie。保存不会联网，查询时需再次解锁。"
      : "此站点只读本地战绩，无需填写 Cookie。"}</p>
    <details key={vault ? "saved" : "new"} open={canQuery() && !vault}>
      <summary className="r-more">{vault ? "验证本地解锁密码" : "本地加密保存 Cookie"}<ChevronRight size={16} /></summary>
      <form className="r-stack" autoComplete="off" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const value = (form.elements.namedItem("secret") as HTMLInputElement | null)?.value.trim();
        const pass = (form.elements.namedItem("pass") as HTMLInputElement).value;
        if (!vault && !value) return setStatus("凭证内容为空。");
        if (!vault && pass !== (form.elements.namedItem("confirm") as HTMLInputElement).value) return setStatus("两次输入的解锁密码不一致。");
        setBusy(true);
        setStatus("");
        try {
          if (vault) {
            await checkPassword(vault, pass);
            setStatus("解锁密码正确，凭证仍处于加密状态。");
          } else if (value) {
            const raw = canQuery() ? (await sessionFor(account, value)).cookie : value;
            if (await update({ vault: await sealCredential(raw, pass) })) {
              setStatus("已加密保存在此浏览器中。");
              if (canQuery()) window.scrollTo({ top: 0, behavior: "instant" });
            }
          }
        } catch (error) {
          setStatus(error instanceof QueryError ? error.message :
            vault ? "解锁失败，请检查本地密码。" : "加密失败，请使用支持 Web Crypto 的安全连接。");
        } finally {
          form.reset();
          setBusy(false);
        }
      }}>
        {!vault && <input aria-label="Cookie" type="password" name="secret" required maxLength={16384} autoComplete="off" placeholder="Cookie（仅存本地）" />}
        <input type="password" aria-label="本地解锁密码" name="pass" required minLength={10} autoComplete="new-password" placeholder="独立的本地解锁密码，至少 10 位" />
        {!vault && <input type="password" aria-label="确认解锁密码" name="confirm" autoComplete="new-password" required placeholder="再次输入解锁密码" />}
        <button disabled={busy} className="r-btn" type="submit">{busy ? "处理中…" : vault ? "验证密码" : "加密保存"}</button>
      </form>
    </details>
    {status && <p role="status">{status}</p>}
    {vault && <Confirm label="移除凭证" text="只删除本地凭证，保留战绩和配装计划。" run={() => {
      setStatus("");
      return update({ vault: undefined }, "本地凭证已删除");
    }} />}
  </section>;
}

export function Accounts() {
  const { library, account, demo, save, update } = usePanel();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("QQ 区");
  const [alias, setAlias] = useState(account.name);
  const [server, setServer] = useState(account.region);
  const [editing, setEditing] = useState(false);
  return <div className="r-columns">
    <div className="r-stack">
      {canQuery() && !demo && account.vault && <QueryForm />}
      <section className="r-card">
        <Heading icon={UsersRound} title="本地账号"><More to="data">导入战绩</More></Heading>
        {library.accounts.map(a => <button key={a.id} className="r-item r-account" aria-pressed={a.id === account.id}
          onClick={() => save({ ...library, active: a.id }, "已切换至" + a.name)}>
          <CircleUserRound size={23} /><span>{a.name}<small>{a.region} · {a.matches.length} 场</small></span>
          {a.id === account.id ? <Check size={18} /> : <small>切换</small>}
        </button>)}
      </section>
      {!demo && <section className="r-card r-stack">
        <Heading icon={CircleUserRound} title="账号详情">
          <button className="r-more" onClick={() => setEditing(!editing)}>{editing ? "取消" : "编辑备注"}</button>
        </Heading>
        {editing ? <>
          <NameFields name={alias} region={server} setName={setAlias} setRegion={setServer} />
          <button className="r-btn" disabled={!alias.trim()} onClick={async () => {
            if (await update({ name: alias.trim(), region: server }, "已更新账号")) setEditing(false);
          }}>保存修改</button>
        </> : <p>{account.name} · {account.region}　{account.sync ? "最近同步 " + dateTime(account.sync.at) :
          account.importedAt ? "最近导入 " + dateTime(account.importedAt) : "暂无战绩记录"}</p>}
        <Confirm label="删除账号" text="此账号的战绩、标记、计划和本地凭证将一并删除。"
          run={() => save({ ...library, accounts: library.accounts.filter(a => a.id !== account.id), active: "demo" }, "账号已删除")} />
      </section>}
    </div>
    <aside className="r-stack">
      {!demo && <LocalCredential />}
      <section className="r-card r-stack">
        <Heading icon={Plus} title="添加账号" />
        {demo && canQuery() && <p>先创建本地账号，再保存本人的小程序 Cookie，即可解锁查询。</p>}
        <NameFields name={name} region={region} setName={setName} setRegion={setRegion} />
        <button className="r-primary" disabled={!name.trim()} onClick={() => {
          const next = newAccount(crypto.randomUUID(), name.trim(), region);
          void save({ ...library, accounts: [...library.accounts, next], active: next.id }, "已添加账号");
        }}>创建本地账号</button>
        <p className="r-note">备注仅用于区分账号，无需游戏密码。主站和镜像分别保存账号。</p>
      </section>
      {demo && <section className="r-card"><Heading icon={ShieldCheck} title="演示账号" /><p>示例战绩不会混入你的对局。创建本地账号后可以管理本机凭证。</p></section>}
    </aside>
  </div>;
}

function downloadMatches(rows: Match[], csv: boolean) {
  let content = JSON.stringify(rows, null, 2);
  if (csv) {
    const fields = Object.keys(rows[0]).filter(k => k !== "detail") as Exclude<keyof Match, "detail">[];
    const detailFields = ["playerCount", "isRogueMatch", "coin", "bossDamage", "mobDamage", "teamBossDamage", "rivalBossDamage",
      "partitionCount", "partitionTotalSec", "weaponIds", "weaponQualities", "pluginIds", "pluginQualities"] as const;
    const quote = (value: unknown) => {
      const text = String(value ?? "");
      return '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
    };
    content = [[...fields, ...detailFields], ...rows.map(m => [
      ...fields.map(k => m[k]), ...detailFields.map(k => m.detail?.[k]),
    ])].map(row => row.map(quote).join(",")).join("\n");
  }
  const url = URL.createObjectURL(new Blob([content], { type: csv ? "text/csv" : "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "matches." + (csv ? "csv" : "json");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Data() {
  const { account, demo, library, save, update } = usePanel();
  const [pending, setPending] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("我的账号");
  const [region, setRegion] = useState("QQ 区");
  const rows = account.matches;
  const [reading, setReading] = useState(false);
  async function read(file: File) {
    setPending([]);
    setError("");
    setReading(true);
    try {
      if (!file.name.toLowerCase().endsWith(".json") || file.size > 32 * 1024 * 1024) {
        throw new Error("仅支持不超过 32 MB 的战绩 JSON，请勿选择整包备份。");
      }
      setPending(mergeMatches([], parseMatches(await file.text())));
    } catch (e) {
      setError(e instanceof SyntaxError ? "JSON 解析失败，请检查文件格式。" : e instanceof Error ? e.message : "无法读取文件。");
    } finally {
      setReading(false);
    }
  }
  async function commit() {
    const target = demo ? newAccount(crypto.randomUUID(), name.trim(), region) : account;
    const merged = mergeMatches(target.matches, pending);
    const next = { ...target, matches: merged, importedAt: Math.floor(Date.now() / 1000) };
    if (await save({ ...library, active: next.id, accounts: demo ? [...library.accounts, next] :
      library.accounts.map(a => a.id === target.id ? next : a) }, `导入成功，新增 ${merged.length - target.matches.length} 场`)) {
      setPending([]);
      window.location.hash = "history";
    }
  }
  return <div className="r-columns">
    <section className="r-card r-stack">
      <Heading icon={FolderOpen} title="导入历史战绩" />
      <p>在反重力安卓版的「设置」中选择「导出历史战绩为纯文本格式」，选择 JSON。请勿使用含登录凭证的 ZIP 备份。</p>
      <label className="r-file">
        <input type="file" accept=".json,application/json" disabled={reading} onChange={e => {
          const file = e.target.files?.[0];
          if (file) void read(file);
          e.target.value = "";
        }} />
        <FileJson size={29} /><strong>{reading ? "正在读取…" : "选择战绩 JSON"}</strong>
        <small>本地解析 · 最大 32 MB</small>
      </label>
      {error && <p className="r-alert" role="alert">{error}</p>}
      {pending.length > 0 && <>
        <p>识别出 {pending.length} 场独立对局，其中 {pending.filter(m => m.detail).length} 场有详情。</p>
        {demo ? <>
          <p>首次导入将创建独立的本地账号。</p>
          <NameFields name={name} region={region} setName={setName} setRegion={setRegion} />
        </> : <p>将合并至「{account.name} · {account.region}」。请确认对局来自同一账号，重复对局保留已有详情。</p>}
        <div className="r-row"><button className="r-primary" disabled={demo && !name.trim()} onClick={commit}>确认导入</button>
          <button className="r-btn" onClick={() => setPending([])}>取消</button></div>
      </>}
    </section>
    <section className="r-card r-stack">
      <Heading icon={Database} title={demo ? "演示账号" : account.name}><More to="accounts">切换账号</More></Heading>
      <Metrics items={[["对局", rows.length], ["收藏", account.favorites.length], ["置顶", account.pinned.length], ["配装", account.plans.length]]} />
      <p>只导出对局及已有详情，不含 Cookie、账号备注和个人计划。清除站点数据前请先导出。</p>
      <div className="r-row">
        {[false, true].map(csv => <button className="r-btn" key={String(csv)} disabled={!rows.length}
          onClick={() => downloadMatches(rows, csv)}><Download size={16} />{csv ? "CSV" : "JSON"}</button>)}
      </div>
      {!demo && rows.length > 0 && <Confirm label="清空战绩" text="清空当前账号的全部对局、收藏和置顶。配装和凭证将保留。"
        run={() => update({ matches: [], favorites: [], pinned: [], importedAt: undefined, sync: undefined }, "已清空当前账号战绩")} />}
    </section>
  </div>;
}

function Option({ children, href }: { children: ReactNode; href: string }) {
  return <a className="r-item" href={href}>{children}<ChevronRight size={16} /></a>;
}
export function Settings() {
  const { library, save, account, demo } = usePanel();
  const prefs = library.prefs;
  function toggle(key: "hideAccount" | "compactScores" | "hideMecha") {
    void save({ ...library, prefs: { ...prefs, [key]: !prefs[key] } });
  }
  return <div className="r-halves">
    <section className="r-card">
      <Heading icon={Settings2} title="显示偏好" />
      <Option href="#theme">主题设置</Option>
      <Toggle label="隐藏概览账号昵称" checked={prefs.hideAccount} toggle={() => toggle("hideAccount")} />
      <Toggle label="简写积分单位" checked={prefs.compactScores} toggle={() => toggle("compactScores")} />
      <Toggle label="战绩列表隐藏机甲战" checked={prefs.hideMecha} toggle={() => toggle("hideMecha")} />
    </section>
    <section className="r-card">
      <Heading icon={Database} title="账号与数据" />
      <Option href="#accounts">账号与本地凭证<small>{demo ? "演示账号" : account.vault ? "已加密" : "未保存"}</small></Option>
      <Option href="#data">导入、导出和清空战绩</Option>
      <Option href="#welcome">使用指南</Option>
      <Option href="#about">关于与致谢</Option>
    </section>
  </div>;
}
export function Theme() {
  const { library, save } = usePanel();
  const { prefs } = library;
  const labels = { amber: "琥珀", mint: "青绿", blue: "天蓝", pink: "樱粉" };
  return <section className="r-card">
    <Heading icon={Palette} title="战绩面板强调色" />
    <div className="r-wrap">{(Object.keys(labels) as (keyof typeof labels)[]).map(accent =>
      <button key={accent} data-accent={accent} className="r-swatch" aria-pressed={prefs.accent === accent}
        onClick={() => save({ ...library, prefs: { ...prefs, accent } })}><i />{labels[accent]}</button>)}</div>
    <Toggle label="紧凑显示对局列表" checked={prefs.dense} toggle={() => save({ ...library, prefs: { ...prefs, dense: !prefs.dense } })} />
  </section>;
}
export function Welcome() {
  return <section className="r-card r-stack">
    <div className="r-scene r-detail"><Picture path="/webp/images/overlimit/maps/T_Bg_Loading_13.webp" />
      <div><small>逆战未来维基</small><h2>从一份战绩开始</h2></div></div>
    <Heading icon={BookOpen} title="使用指南" />
    <p>先体验演示账号，或从反重力安卓版导入战绩 JSON。每个本地账号独立保存战绩、收藏和配装计划。</p>
    <p>再次导入前请核对当前账号。用房间号合并战绩，已有单局详情不会被空值覆盖。缺失的伤害与配装会显示为未记录。</p>
    <p>两个站点的浏览器存储相互独立。换站点、设备或浏览器时，可导出 JSON 迁移对局。无痕窗口关闭或清除站点数据会丢失本地记录。</p>
    {canQuery() ? <p>本机测试支持查询本人战绩。在账号管理中创建账号，保存小程序 Cookie 后输入本地密码解锁查询。首次同步前请核对已导入的战绩属于同一个人。查询时由本机 Worker 临时转发 Cookie 至腾讯，密码不会离开浏览器。</p> :
      <p>此站点只读本地战绩，无需输入真实凭证。</p>}
    <div className="r-wrap"><a className="r-primary" href="#data">导入战绩</a><a className="r-btn" href="#overview">进入概览</a></div>
  </section>;
}
export function About() {
  return <section className="r-card r-stack">
    <Heading icon={CircleHelp} title="关于战绩面板" />
    <p>非官方玩家工具。页面结构、战绩导出协议和统计规则参考 Perpetual-Memories 的反重力数据面板 Android 版。游戏素材归原权利人所有。</p>
    <p>带飞局要求个人 Boss 伤害至少为其他队友最高伤害的两倍，且该队友伤害大于零。实力局要求个人占全队 Boss 伤害至少 40%。同时满足时优先标记为带飞局。</p>
    <a className="r-item" href="https://github.com/Perpetual-Memories/antigravitypanel-android" rel="noreferrer" target="_blank">反重力 Android 版 · MIT<ExternalLink size={16} /></a>
    <a className="r-item" href="https://github.com/HaMan412/NZM" rel="noreferrer" target="_blank">哈曼 · NZM<ExternalLink size={16} /></a>
    <More to="welcome">使用指南</More>
  </section>;
}
