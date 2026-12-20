import { useRef, useState } from "react";
import { Archive as ArchiveIcon, ChevronRight, Clock3, Download, Upload } from "lucide-react";
import { createArchive, parseArchive, restoreArchive, type Archive } from "@/lib/records/archive";
import { dateTime } from "@/lib/records/model";
import type { Preferences } from "@/lib/records/local";
import { Choice, Heading, Toggle, usePanel } from "./shared";

export function ArchiveSettings() {
  const { library, save } = usePanel();
  const picker = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Archive>();
  const [prefs, setPrefs] = useState(true);
  const [error, setError] = useState("");
  const count = library.accounts.filter(a => a.id !== "demo").length;

  function download() {
    try {
      const content = JSON.stringify(createArchive(library));
      const link = document.createElement("a");
      const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
      link.href = url;
      link.download = `nzm-archive-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
    } catch {
      setError("档案数据校验未通过，请检查账号与配装记录。");
    }
  }

  async function read(file: File) {
    setError("");
    setPending(undefined);
    if (file.size > 128 * 1024 * 1024) return setError("档案文件超过 128 MB。");
    try {
      setPending(parseArchive(await file.text()));
    } catch {
      setError("请选择本面板导出的完整档案 JSON。历史战绩文件请用上方入口。");
    }
  }

  return <section className="r-card r-stack" style={{ gridColumn: "1 / -1" }}>
    <Heading icon={ArchiveIcon} title="完整档案备份" />
    <p className="r-note">包含全部非演示账号的备注、战绩、收藏、置顶、配装计划、官方统计、周报、活动和收集品缓存，以及面板偏好。文件不含 Cookie、密钥和队员名单。请妥善保管。</p>
    <div className="r-wrap">
      <button type="button" className="r-btn" disabled={!count} onClick={download}><Download size={15} />备份全部档案</button>
      <button type="button" className="r-btn" onClick={() => picker.current?.click()}><Upload size={15} />恢复档案</button>
      <input ref={picker} type="file" aria-label="选择档案备份" hidden accept=".json,application/json" onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void read(file);
      }} />
    </div>
    {pending && <div className="r-formula-box">
      <b>{dateTime(pending.at)} · {pending.accounts.length} 个账号 · {pending.accounts.reduce((n, a) => n + a.matches.length, 0)} 场</b>
      <p>恢复后会新增独立账号，已有档案保持不变。需要在线查询时请为恢复的账号重新保存凭证。</p>
      <Toggle label="同时恢复面板偏好" hint="保留本机清理期限，避免误删现有战绩" checked={prefs} toggle={() => setPrefs(!prefs)} />
      <div className="r-wrap">
        <button type="button" className="r-primary" onClick={async () => {
          if (await save(current => restoreArchive(current, pending, prefs), "已恢复档案")) {
            setPending(undefined);
            window.location.hash = "overview";
          }
        }}>确认恢复为新账号</button>
        <button type="button" className="r-btn" onClick={() => setPending(undefined)}>取消</button>
      </div>
    </div>}
    {error && <p className="r-alert" role="alert">{error}</p>}
  </section>;
}

const themes = { dark: "深色", light: "浅色", black: "纯黑", system: "跟随系统" } as const;
const units = { overview: "概览近五场", history: "历史战绩", detail: "对局详情" } as const;
export function DisplaySettings() {
  const { library: { prefs }, setPrefs } = usePanel();
  return <div className="r-setting-group">
    <div className="r-setting-row">
      <span>面板主题</span>
      <Choice label="面板主题" value={themes[prefs.theme]} options={Object.values(themes)}
        onChange={v => void setPrefs({ theme: (Object.keys(themes) as Preferences["theme"][]).find(k => themes[k] === v) })} />
    </div>
    <div className="r-setting-row">
      <span>界面缩放</span>
      <Choice label="界面缩放" value={`${prefs.scale}%`} options={["85%", "90%", "100%", "110%", "115%", "125%"]}
        onChange={v => void setPrefs({ scale: parseInt(v) })} />
    </div>
  </div>;
}

export function ScoreUnitSettings() {
  const { library: { prefs }, setPrefs } = usePanel();
  const customCount = (Object.keys(units) as (keyof typeof units)[]).filter(
    key => prefs.scoreUnits[key] !== undefined,
  ).length;
  return <details className="r-fold">
    <summary>
      <span className="r-fold-label">
        <ChevronRight size={14} className="r-fold-caret" />
        分页面设置积分单位
      </span>
      <small className="r-fold-meta">
        {customCount > 0 ? `已自定义 ${customCount} 项` : "全部跟随全局"}
      </small>
    </summary>
    <div className="r-fold-body">
      {(Object.keys(units) as (keyof typeof units)[]).map(key =>
        <div key={key} className="r-setting-row">
          <span>{units[key]}</span>
          <Choice label={`${units[key]}积分单位`} value={prefs.scoreUnits[key] === undefined ? "跟随全局" : prefs.scoreUnits[key] ? "万 / 亿" : "完整积分"}
            options={["跟随全局", "万 / 亿", "完整积分"]} onChange={v => void setPrefs({
              scoreUnits: { ...prefs.scoreUnits, [key]: v === "跟随全局" ? undefined : v === "万 / 亿" },
            })} />
        </div>)}
    </div>
  </details>;
}

export function SyncSettings() {
  const { library: { prefs }, setPrefs, paused, togglePause } = usePanel();
  const [months, setMonths] = useState(prefs.retentionMonths);
  return <section className="r-card r-stack-sm">
    <Heading icon={Clock3} title="同步与本地保留" />
    <div className="r-setting-list">
      <Toggle label="临时暂停联网" hint="暂停自动同步和详情补查，刷新页面后恢复" checked={paused} toggle={togglePause} />
      <div className="r-setting-row">
        <span>自动刷新</span>
        <Choice label="自动刷新" value={prefs.refreshMinutes ? `${prefs.refreshMinutes} 分钟` : "仅打开或切换时"}
          options={["仅打开或切换时", "5 分钟", "10 分钟", "15 分钟", "30 分钟", "60 分钟"]}
          onChange={v => void setPrefs({ refreshMinutes: parseInt(v) || 0 })} />
      </div>
      <div className="r-setting-row">
        <span>战绩保留</span>
        <Choice label="战绩保留" value={months ? `${months} 个月` : "永久"}
          options={["永久", "3 个月", "6 个月", "9 个月"]} onChange={v => setMonths(parseInt(v) || 0)} />
      </div>
    </div>
    <small>页面可见时定时刷新。各账号在下次同步成功时清理超期战绩，保留收藏、置顶和日期未知的对局。</small>
    {months !== prefs.retentionMonths && <div className="r-wrap">
      <button type="button" className="r-primary" onClick={() => void setPrefs({ retentionMonths: months })}>
        {months ? `确认仅保留近 ${months} 个月` : "确认永久保留"}
      </button>
      <button type="button" className="r-btn" onClick={() => setMonths(prefs.retentionMonths)}>取消</button>
    </div>}
  </section>;
}
