import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getReleasePreview, formatPreviewBalance, formatPreviewDelta, type PreviewBalance } from "@/lib/release-preview";
import { getLighthouseCatalog } from "@/lib/lighthouse";
import { OVERLIMIT_QUALITY_STYLES } from "@/components/OverlimitCardMeta";
import bondArtwork from "@/data/lighthouse/bond-artwork.json";
import { getAssetPath } from "@/lib/path";

export function generateMetadata(): Metadata {
  return { title: "S4.5 更新内容", description: "S4.5 正式服更新，包含裂空焦点天赋、四维势、插件、灯塔保卫战与平衡调整。", alternates: { canonical: "/s4-5" } };
}

const linkClass = "text-amber-300 hover:underline focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4";
const tileClass = "rounded-card border border-line-subtle bg-surface-2/50 transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4";

function SectionHeader({ id, title, href, action }: { id: string; title: string; href?: string; action?: string }) {
  return <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
    <h2 id={id} className="scroll-mt-[calc(var(--site-header-height)+1.5rem)] text-2xl font-semibold text-foreground-strong">{title}</h2>
    {href && <Link className={`${linkClass} inline-flex min-h-11 items-center text-sm`} href={href}>{action} →</Link>}
  </div>;
}

function ChangeChip({ children, tone }: { children: ReactNode; tone: "new" | "changed" }) {
  return <span className={`shrink-0 rounded-badge border px-1.5 py-0.5 text-[11px] leading-none ${tone === "new" ? "border-amber-400/40 text-amber-300" : "border-sky-400/40 text-sky-300"}`}>{children}</span>;
}

const balanceStages = [
  { key: "before", title: "S4 正式服", tone: "text-foreground-secondary" },
  { key: "initial", title: "体验服初版", tone: "text-sky-200/80" },
  { key: "after", title: "S4.5 正式服", tone: "text-amber-200 md:bg-amber-400/[0.035]" },
] as const;

function BalanceDelta({ change }: { change: PreviewBalance }) {
  const tone = change.before === null ? "text-sky-300"
    : change.after === change.before ? "text-foreground-muted"
    : change.after > change.before ? "text-emerald-300" : "text-rose-300";
  return <span className={`whitespace-nowrap text-xs tabular-nums ${tone}`}>{formatPreviewDelta(change)}</span>;
}

export default function ReleasePreviewPage() {
  const preview = getReleasePreview();
  if (!preview) notFound();
  const perks = preview.perks;
  const newPerkCount = perks.filter(entry => entry.change === "new").length;
  const lighthouse = getLighthouseCatalog();
  const newCardIds = new Set(lighthouse.newCardIds);
  const newCards = lighthouse.cards.filter(card => newCardIds.has(card.id));
  const newBonds = Object.entries(bondArtwork).map(([name, artwork]) => ({
    name, ...artwork, counts: lighthouse.bonds?.find(bond => bond.name === name)?.effects.map(effect => effect.count) ?? [],
  }));
  const stats = [
    { href: "#talents", label: "裂空焦点", value: preview.talent.tree.nodes.length, unit: "天赋节点" },
    { href: "#perks", label: "插件", value: perks.length, unit: `${newPerkCount} 新增 · ${perks.length - newPerkCount} 调整` },
    { href: "#lighthouse", label: "灯塔保卫战", value: newCards.length, unit: `新卡 · ${newBonds.length} 新羁绊` },
    { href: "#weapons", label: "新武器", value: preview.weapons.length, unit: "把" },
    { href: "#balance", label: "平衡调整", value: preview.balance.length, unit: "项数值" },
  ];

  return <div className="mx-auto max-w-6xl space-y-12 py-6">
    <header className="space-y-5">
      <h1 className="text-3xl font-bold text-foreground-strong">{preview.label}</h1>
      <nav aria-label="版本内容" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(stat => <a key={stat.href} href={stat.href} className={`${tileClass} px-4 py-3`}>
          <span className="block text-xs text-foreground-muted">{stat.label}</span>
          <span className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-foreground-strong">{stat.value}</span>
            <span className="truncate text-xs text-foreground-subtle">{stat.unit}</span>
          </span>
        </a>)}
      </nav>
    </header>

    <section aria-labelledby="hotfix" className="space-y-4">
      <SectionHeader id="hotfix" title="12 月 18 日正式服热更新" />
      <ul className="grid gap-x-8 md:grid-cols-2">
        {preview.hotfix.map(({ name, href, detail }) => <li key={name} className="border-t border-line-subtle">
          <Link href={href} className="group flex min-h-11 items-baseline gap-3 py-3 text-sm leading-6 text-foreground-secondary focus-visible:outline-none">
            <span className="shrink-0 font-medium text-amber-300 underline-offset-4 group-hover:underline group-focus-visible:underline">{name}</span>
            <span>{detail}</span>
          </Link>
        </li>)}
      </ul>
      <p className="text-sm leading-6 text-foreground-muted">
        新增活动头像「与“逆”分享美味」和名片「有“逆”的美味的时光」。新年币可在「新年送金枪」中兑换奖励，2027 年 1 月 18 日 23:59:59 失效。
      </p>
    </section>

    <section aria-labelledby="talents" className="rounded-panel border border-amber-400/20 bg-amber-400/[0.04] p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Image src={getAssetPath(preview.talent.tree.icon)} alt="" width={80} height={80} className="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20" />
          <div>
            <p className="text-xs text-amber-300/80">新天赋树</p>
            <h2 id="talents" className="mt-1 scroll-mt-[calc(var(--site-header-height)+1.5rem)] text-2xl font-semibold text-foreground-strong">{preview.talent.tree.name}</h2>
            <p className="mt-1.5 text-sm text-foreground-muted">{preview.talent.tree.subtitle}</p>
          </div>
        </div>
        <Link href="/guides/season-talents/s4/rift-focus" className={`${linkClass} inline-flex min-h-11 shrink-0 items-center`}>查看天赋树与加点 →</Link>
      </div>
      <p className="mt-4 leading-7 text-foreground-secondary">高能射线挂载裂空印记，围绕弱点命中、武器技能充能和光暗能量搭配天赋。</p>
    </section>

    <section className="space-y-5">
      <SectionHeader id="perks" title="新增与调整的插件" href="/perks" action="打开插件图鉴" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map(slot => <div key={slot} className="rounded-panel border border-line-subtle bg-surface-2/50 p-3">
          <h3 className="px-1 pb-2 text-xs text-foreground-muted">{slot} 号位</h3>
          <ul className="space-y-1">
            {perks.filter(entry => entry.perk.slot === slot).map(({ perk, change }) => <li key={perk.slug}>
              <Link href={`/perks/${perk.slug}`} className="flex min-h-11 items-center gap-3 rounded-control px-1 py-1 transition-colors hover:bg-surface-3/50 focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4">
                {perk.icon && <Image src={getAssetPath(`/webp/icons/perks/${perk.icon}.webp`)} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" />}
                <span className="min-w-0 flex-1 truncate text-sm text-foreground-secondary">{perk.name}</span>
                {perk.collectModItem === 1 ? <ChangeChip tone={change}>{change === "new" ? "新增" : "调整"}</ChangeChip>
                  : <span className="shrink-0 text-xs text-foreground-muted">未上线</span>}
              </Link>
            </li>)}
          </ul>
        </div>)}
      </div>
    </section>

    <section className="space-y-5">
      <SectionHeader id="lighthouse" title="灯塔保卫战" href="/lighthouse" action="打开灯塔保卫战图鉴" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="rounded-panel border border-line-subtle bg-surface-2/50 p-4">
          <h3 className="text-xs text-foreground-muted">新羁绊</h3>
          <ul className="mt-3 grid grid-cols-2 gap-3">
            {newBonds.map(bond => <li key={bond.name}>
              <Link href={`/lighthouse?module=bonds${bond.counts.length ? `#bond-${encodeURIComponent(bond.name)}-${bond.counts[0]}` : ""}`} className={`${tileClass} flex min-h-11 items-center gap-3 px-3 py-2.5`} style={{ borderColor: `${bond.active}40` }}>
                <Image src={getAssetPath(bond.icon)} alt="" width={36} height={36} className="h-9 w-9 shrink-0 object-contain" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium" style={{ color: bond.active }}>{bond.name}</span>
                  <span className="block text-xs tabular-nums text-foreground-subtle">{bond.counts.join(" / ")} 件</span>
                </span>
              </Link>
            </li>)}
          </ul>
        </div>
        <div className="rounded-panel border border-line-subtle bg-surface-2/50 p-4">
          <h3 className="text-xs text-foreground-muted">新卡片</h3>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {newCards.map(card => {
              const quality = OVERLIMIT_QUALITY_STYLES[card.quality] ?? OVERLIMIT_QUALITY_STYLES[4];
              return <li key={card.id}>
                <Link href={`/lighthouse/${card.id}`} title={card.name} className={`flex flex-col items-center gap-1 rounded-card border p-2 transition-colors hover:bg-surface-3/50 focus-visible:outline-none focus-visible:underline focus-visible:underline-offset-4 ${quality.border} ${quality.bg}`}>
                  <Image src={getAssetPath(card.icon)} alt="" width={56} height={56} className="h-12 w-12 object-contain" />
                  <span className="w-full truncate text-center text-xs text-foreground-secondary">{card.name}</span>
                </Link>
              </li>;
            })}
          </ul>
        </div>
      </div>
    </section>

    <section className="space-y-5">
      <SectionHeader id="weapons" title="新武器" />
      <div className="grid gap-4 md:grid-cols-2">
        {preview.weapons.map(weapon => <article key={weapon.slug} className="flex items-center gap-4 rounded-card border border-line-subtle bg-surface-2/50 p-4 only:col-span-full sm:gap-6 sm:p-5">
          <Image src={getAssetPath(`/icons/weapons/normal/${weapon.slug}.png`)} alt={weapon.name} width={240} height={120} className="h-20 w-1/3 max-w-32 shrink-0 object-contain sm:h-24 sm:w-48 sm:max-w-none" />
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-foreground-strong">{weapon.name}</h3>
            <p className="mt-1 text-sm leading-6 text-foreground-muted">{weapon.access}</p>
            <Link className={`${linkClass} inline-flex min-h-11 items-center text-sm`} href={`/weapons/${weapon.slug}`}>查看猎场 / 塔防数据 →</Link>
          </div>
        </article>)}
      </div>
    </section>

    <section aria-labelledby="balance" className="space-y-4">
      <SectionHeader id="balance" title="平衡调整" />
      <p id="balance-note" className="text-sm leading-6 text-foreground-muted">
        加减值对比 S4.5 与 S4 正式服配置，↑ ↓ 表示相对上一阶段的升降。— 表示无对应配置或当时未开放。
        光暗冥河、纯白之光在 S4 已有配置，当时未开放收集。换弹间隔取默认开火模式的基础配置。
      </p>
      <div className="overflow-hidden rounded-card border border-line-subtle">
        <table aria-describedby="balance-note" className="block w-full text-sm md:table">
          <thead className="hidden bg-surface-2/80 text-left text-xs text-foreground-muted md:table-header-group">
            <tr>
              <th scope="col" className="px-4 py-3 font-normal">对象</th>
              <th scope="col" className="px-3 py-3 font-normal">调整项</th>
              <th scope="col" className="px-3 py-3 font-normal">模式</th>
              {balanceStages.map(stage => <th key={stage.key} scope="col" className={`w-[16%] py-3 text-center font-medium ${stage.tone}`}>
                {stage.title}
              </th>)}
            </tr>
          </thead>
          <tbody className="block divide-y divide-line-subtle md:table-row-group">
            {preview.balance.map(change => <tr key={change.source} className="grid grid-cols-3 gap-y-1 px-3 py-3 hover:bg-surface-2/60 md:table-row">
              <th scope="row" className="col-span-2 text-left font-medium md:whitespace-nowrap md:px-4 md:py-3">
                <Link className={linkClass} href={change.href}>{change.target}</Link>
              </th>
              <td className="col-span-3 row-start-2 flex flex-wrap items-baseline justify-between gap-x-2 text-foreground-secondary md:table-cell md:px-3 md:py-3">
                {change.label}
                <span className="md:hidden"><BalanceDelta change={change} /></span>
              </td>
              <td className="col-start-3 row-start-1 self-center whitespace-nowrap text-right text-xs text-foreground-muted md:px-3 md:py-3 md:text-left">{change.mode}</td>
              {balanceStages.map(stage => {
                const value = change[stage.key];
                const previous = stage.key === "after" ? change.initial : change.before;
                return <td key={stage.key} className={`pt-2 text-center md:py-1.5 ${stage.tone}`}>
                  <span className="mb-1 block text-xs md:hidden">{stage.title}</span>
                  <span className={`whitespace-nowrap text-xs tabular-nums sm:text-sm ${stage.key === "after" ? "font-semibold" : ""} ${value === null ? "text-foreground-subtle" : ""}`}>
                    {formatPreviewBalance(value, change.format)}
                    {previous !== null && value !== null && value !== previous && (
                      <span className="ml-1 font-semibold">{value > previous ? "↑" : "↓"}</span>
                    )}
                  </span>
                  {stage.key === "after" && <span className="hidden leading-4 md:block"><BalanceDelta change={change} /></span>}
                </td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>
  </div>;
}
