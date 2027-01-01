"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { CatalogLink } from "@/components/CatalogLink";
import { EmptyModeList, ModeFilters, ModeHeader, useModeCatalog } from "@/components/ModeCatalog";
import { restoreCatalogNavigation } from "@/lib/catalog-navigation";
import {
  ALL_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_CARDS, HUNTING_SPEEDRUN_SEASON as season,
  HUNTING_SPEEDRUN_TACTICAL_PROPS as props, PAST_SPEEDRUN_CARDS,
} from "@/lib/hunting-speedrun";
import { getLcMapImagePath } from "@/lib/lc-maps";
import { getAssetPath } from "@/lib/path";

const tabs = { cards: "竞速卡片", props: "战术道具", season: "赛段资料" };
const groups = ["增益", "减益", "往期"];
const types = { buff: "增益", debuff: "减益" };
const weights: Record<number, number> = season.cardWeights;
const header = "bg-surface-2 text-left text-xs font-medium text-foreground-muted sm:text-sm";
const cell = "px-2 py-2.5 sm:px-4";

function TacticalProps() {
  const [index, setIndex] = useState(0);
  const map = season.maps[index];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-3 text-foreground-secondary">选择地图
          <select value={index} onChange={e => setIndex(Number(e.target.value))}
            className="min-h-10 rounded-control border border-line bg-surface-2 px-3 text-foreground outline-none focus-visible:border-line-active">
            {season.maps.map((m, i) => <option key={m.name} value={i}>{m.name}</option>)}
          </select>
        </label>
        <span className="text-foreground-muted">双方进度差达到 {Math.round(map.threshold * 100)}% 时触发领先/落后道具池；同列权重越高越容易抽到。</span>
      </div>
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">{map.name}战术道具效果与抽取权重</caption>
        <thead className={header}>
          <tr>
            <th className={cell}>战术道具</th>
            <th className="hidden sm:table-cell">效果</th>
            <th className="hidden whitespace-nowrap px-2 text-center md:table-cell">释放延迟</th>
            {["常规", "领先", "落后"].map(label =>
              <th key={label} className="w-10 whitespace-nowrap text-center sm:w-20">{label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-subtle border-b border-line">
          {props.map((prop, i) => (
            <tr key={prop.id} id={`prop-${prop.id}`} className="scroll-mt-20 hover:bg-surface-1">
              <th scope="row" className={`${cell} font-medium sm:w-48`}>
                <div className="flex items-center gap-2 sm:gap-3">
                  <Image src={getAssetPath(prop.icon)} alt="" width={48} height={48} className="size-9 shrink-0 object-contain sm:size-12" />
                  <span className={prop.ally ? "text-emerald-300" : "text-foreground-strong"}>{prop.name}</span>
                </div>
                <span className="mt-1 block text-xs leading-5 font-normal text-foreground-secondary sm:hidden">{prop.description}</span>
                <span className="block text-xs leading-5 font-normal text-foreground-muted md:hidden">{prop.delay ? `延迟 ${prop.delay} 秒` : "立即生效"}</span>
              </th>
              <td className="hidden pr-2 leading-6 text-foreground-secondary sm:table-cell">{prop.description}</td>
              <td className="hidden text-center text-foreground-muted md:table-cell">{prop.delay ? `延迟 ${prop.delay} 秒` : "立即生效"}</td>
              {[map.normal, map.leading, map.behind].map((pool, col) => (
                <td key={col} className={`text-center ${pool[i] > map.normal[i] ? "font-medium text-accent" : "text-foreground-secondary"}`}>{pool[i]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function SeasonInfo() {
  const commonWeight = Math.max(...Object.values(weights));
  return (
    <>
      <h2 className="mb-3 text-xl font-semibold">竞速地图</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {season.maps.map(map => {
          const src = getLcMapImagePath(map.name);
          return <figure key={map.name}>
            {src && <Image src={getAssetPath(src)} width={384} height={216} alt={map.name} className="aspect-video w-full rounded-control object-cover" />}
            <figcaption className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
              {map.name}<span className="text-xs font-normal text-foreground-muted">{map.regions} 个区域</span>
            </figcaption>
          </figure>;
        })}
      </div>
      <h2 className="mt-7 mb-2 text-xl font-semibold">抽卡规则</h2>
      <p className="text-sm leading-7 text-foreground-secondary">
        各段位共用 {HUNTING_SPEEDRUN_CARDS.length} 张卡片，每局随机抽取 {season.handSize} 张。
        {HUNTING_SPEEDRUN_CARDS.filter(card => weights[card.cardId] !== commonWeight).map(card =>
          <span key={card.slug}>除「<CatalogLink href={`/cards/${card.slug}`} className="text-accent-prose hover:underline">{card.title}</CatalogLink>」抽取权重较低（{weights[card.cardId]}）外，</span>)}
        其余卡片权重均为 {commonWeight}（抽到概率相同）。
      </p>
      <h2 className="mt-7 mb-3 text-xl font-semibold">段位积分</h2>
      <table className="w-full text-left text-xs tabular-nums sm:text-sm">
        <thead className={header}><tr>
          {["段位", "子段位", "晋级积分", "排名要求"].map(label => <th className={cell} key={label}>{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-line-subtle border-b border-line">
          {season.ranks.map(rank => (
            <tr key={rank.name} className="hover:bg-surface-1">
              <th scope="row" className="py-1.5 pr-1 text-left font-medium sm:pl-2">
                <span className="flex items-center gap-1 whitespace-nowrap sm:gap-3">
                  <Image src={getAssetPath(rank.icon)} width={52} height={52} alt="" className="size-8 object-contain sm:size-13" />
                  {rank.name}
                </span>
              </th>
              <td className={cell}>{rank.divisions.length ? `${rank.divisions[0]} – ${rank.divisions.at(-1)}` : "—"}</td>
              <td className={cell}>{rank.points > 0 ? rank.points : "—"}</td>
              <td className={cell}>{rank.ranking > 0 ? `前 ${rank.ranking}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default function SpeedrunCatalog({ badges }: { badges: Record<string, ReactNode> }) {
  const { hash, query, group, matches, filter } = useModeCatalog();
  useEffect(() => { restoreCatalogNavigation(); }, []);
  const panel = hash === "props" || hash.startsWith("prop-") ? "props" : hash === "season" ? "season" : "cards";
  const past = PAST_SPEEDRUN_CARDS.some(card => hash === "card-" + card.slug);
  const active = past ? "往期" : groups.includes(group) ? group : "";
  const cards = active === "往期" ? PAST_SPEEDRUN_CARDS : query.trim() ? ALL_SPEEDRUN_CARDS : HUNTING_SPEEDRUN_CARDS;
  const visible = cards.filter(card => (!active || active === "往期" || active === types[card.type]) &&
    matches(card.title, card.effect, card.cardId, types[card.type]));
  return (
    <>
      <ModeHeader title="猎场竞速图鉴" tabs={tabs} panel={panel} note={season.season} />
      <section hidden={panel !== "cards"} aria-label={tabs.cards} className="@container">
        <ModeFilters groups={groups} active={active} query={query} placeholder="搜索卡名、效果或 ID"
          onChange={next => filter("cards", { group: active, ...next })} />
        {active === "往期" && <p className="mb-4 text-sm text-foreground-muted">以下卡片不在 {season.season} 的卡池中。</p>}
        {!visible.length && <EmptyModeList reset={() => filter("cards", { query: "", group: "" })} />}
        <div className="grid grid-cols-2 gap-2.5 @min-[32rem]:grid-cols-3 @min-[32rem]:gap-3 @min-[44rem]:grid-cols-4 @min-[57rem]:grid-cols-5 @min-[57rem]:gap-4">
          {visible.map((card, index) => (
            <article id={`card-${card.slug}`} key={card.slug}
              className={`group/card relative isolate flex aspect-[960/1266] min-w-0 items-end overflow-hidden rounded-card border bg-canvas ${card.type === "buff"
                ? "border-emerald-500/40 hover:border-emerald-400" : "border-red-500/40 hover:border-red-400"}`}>
              <Image src={getAssetPath(card.icon)} alt="" fill loading={index < 2 && panel === "cards" ? "eager" : "lazy"}
                sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 240px"
                className="-z-10 scale-[1.2] object-cover" />
              <CatalogLink prefetch={false} href={`/cards/${card.slug}`} aria-label={`查看${card.title}详情`}
                className="peer absolute inset-0 focus-visible:outline-none" />
              <div className="pointer-events-none w-full bg-linear-to-t from-canvas via-canvas/95 to-transparent px-2 pt-10 pb-2 peer-focus-visible:[&_h3]:underline peer-focus-visible:[&_h3]:underline-offset-4 sm:px-3 sm:pt-16 sm:pb-3">
                <h3 className="text-sm font-semibold text-foreground-strong group-hover/card:text-accent sm:text-base">
                  {card.title}
                  {!(card.cardId in weights) && <span className="ml-2 text-xs font-normal text-foreground-muted">往期</span>}
                </h3>
                <p className="mt-1 text-xs leading-[18px] text-foreground-secondary sm:leading-5 lg:text-sm">{card.effect}</p>
              </div>
              <div className="absolute top-1.5 right-1.5 rounded-badge bg-surface-1/85">{badges[card.slug]}</div>
            </article>
          ))}
        </div>
      </section>
      <section hidden={panel !== "props"} aria-label={tabs.props}><TacticalProps /></section>
      <section hidden={panel !== "season"} aria-label={tabs.season}><SeasonInfo /></section>
    </>
  );
}
