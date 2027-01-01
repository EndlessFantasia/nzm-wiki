"use client";

import Image from "next/image";
import Link from "next/link";
import { EmptyModeList, ModeFilters, ModeHeader, ModeLink, useModeCatalog } from "@/components/ModeCatalog";
import { getAssetPath } from "@/lib/path";
import type { TIME_HUNT_MAPS, TIME_HUNT_ROTATION, TIME_HUNT_SKILLS, TIME_HUNT_TREASURES } from "@/lib/time-hunt";

type Catalog = {
  rotation: typeof TIME_HUNT_ROTATION;
  skills: typeof TIME_HUNT_SKILLS;
  treasures: typeof TIME_HUNT_TREASURES;
  maps: typeof TIME_HUNT_MAPS;
};
type Treasure = Catalog["treasures"][number];
type Mission = Catalog["maps"][number];
const tabs = { skills: "战术支援", treasures: "宝藏", maps: "地图任务" };
const quality = ["", "普通", "高级", "尖端"];
const qualityColor = ["", "text-foreground-secondary", "text-sky-300", "text-violet-300"];
const skillRow = "grid items-center gap-x-4 @min-[48rem]:grid-cols-[10rem_minmax(0,1fr)_4rem_11.5rem] @min-[62rem]:grid-cols-[12rem_minmax(0,1fr)_5rem_14rem]";
const tableHeading = "bg-surface-2 px-3 py-2 text-sm font-medium text-foreground-secondary";

function SkillList({ skills, treasures }: Pick<Catalog, "skills" | "treasures">) {
  return (
    <div className="space-y-6">
      {[...new Set(skills.map(s => s.group))].map(group => (
        <section key={group}>
          <div className={`${skillRow} ${tableHeading}`}>
            <h2 className="font-semibold text-foreground-strong">{group}</h2>
            <span className="hidden @min-[48rem]:block">基础效果与关联宝藏</span>
            <span className="hidden @min-[48rem]:block">冷却时间</span>
            <span className="hidden @min-[48rem]:block">购买花费（第 1–4 次）</span>
          </div>
          {group === "无人机" && <p className="border-b border-line-subtle px-3 py-2 text-xs text-foreground-muted">同一时间只能有一架无人机跟随。</p>}
          {skills.filter(skill => skill.group === group).map(skill => (
            <article id={`skill-${skill.id}`} key={skill.id}
              className={`${skillRow} scroll-mt-20 gap-y-2 border-b border-line-subtle px-1 py-4 text-sm hover:bg-surface-1 @min-[48rem]:px-3`}>
              <h3 className="flex items-center gap-3 text-base font-semibold text-foreground-strong">
                <Image src={getAssetPath(skill.icon)} width={64} height={64} alt="" className="size-11 shrink-0 object-contain @min-[48rem]:size-14 @min-[62rem]:size-16" />
                {skill.name}
              </h3>
              <div className="leading-6 text-foreground-secondary @max-[48rem]:col-span-2">
                <p>{skill.effect}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 text-[13px]">
                  {skill.summonHref && <Link href={skill.summonHref} className="text-accent-prose outline-none hover:underline focus-visible:underline">炮台详解</Link>}
                  {treasures.filter(t => t.skillIds.includes(skill.id)).map(t =>
                    <ModeLink key={t.id} to={`treasure-${t.id}`}>{t.name}</ModeLink>)}
                </div>
              </div>
              <span className="whitespace-nowrap tabular-nums @max-[48rem]:col-start-2 @max-[48rem]:row-start-1 @max-[48rem]:text-right">
                <span className="text-foreground-muted @min-[48rem]:hidden">冷却 </span>{skill.cooldown} 秒
              </span>
              <span className="flex flex-wrap items-center gap-x-1 text-sm tabular-nums @max-[48rem]:col-span-2">
                <span className="mr-1 text-foreground-muted @min-[48rem]:hidden">战术金币</span>
                {skill.prices.map((price, index) =>
                  <span key={index} className="whitespace-nowrap">
                    {index > 0 && <span className="mr-1 text-foreground-subtle">/</span>}{price}
                  </span>)}
              </span>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}

function TreasureHeading({ treasure, skills }: { treasure: Treasure; skills: Catalog["skills"] }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 @min-[46rem]:block">
      <h3 className="font-semibold text-foreground-strong">{treasure.name}</h3>
      <div className="flex flex-wrap gap-x-2 text-xs leading-5 text-foreground-muted @min-[46rem]:mt-1">
        {treasure.skillIds.length === 0 || treasure.target === treasure.group
          ? treasure.target
          : skills.filter(skill => treasure.skillIds.includes(skill.id)).map(skill =>
            <ModeLink to={`skill-${skill.id}`} key={skill.id}>{skill.name}</ModeLink>)}
      </div>
    </div>
  );
}

const compare = "grid grid-cols-3 gap-x-1 gap-y-2 @min-[46rem]:grid-cols-[11rem_repeat(3,minmax(0,1fr))] @min-[46rem]:items-center @min-[46rem]:gap-x-3";
const single = "grid gap-x-3 gap-y-1 @min-[46rem]:grid-cols-[11rem_5rem_minmax(0,1fr)] @min-[46rem]:items-center";

function TreasureList({ treasures, skills }: Pick<Catalog, "skills" | "treasures">) {
  const tiers = treasures.filter(t => t.tiers.length > 1);
  const others = treasures.filter(t => t.tiers.length === 1);
  return (
    <div className="space-y-6 text-sm">
      {tiers.length > 0 && <section>
        <div className={`${compare} ${tableHeading}`}>
          <h2 className="font-semibold text-foreground-strong @max-[46rem]:col-span-3">多品质宝藏</h2>
          {quality.slice(1).map((label, i) =>
            <span key={label} className={`hidden @min-[46rem]:block ${qualityColor[i + 1]}`}>{label}</span>)}
        </div>
        {tiers.map(t => (
          <article key={t.id} id={`treasure-${t.id}`}
            className={`${compare} scroll-mt-20 border-b border-line-subtle px-2 py-3 hover:bg-surface-1 sm:px-3`}>
            <div className="@max-[46rem]:col-span-3"><TreasureHeading treasure={t} skills={skills} /></div>
            {t.tiers.map(tier => (
              <div key={tier.id} id={tier.id === t.id ? undefined : `treasure-${tier.id}`}
                className="text-xs leading-5 text-foreground-secondary tabular-nums @min-[22rem]:text-sm @min-[46rem]:leading-6">
                <span className={`block text-xs @min-[46rem]:hidden ${qualityColor[tier.quality]}`}>{quality[tier.quality]}</span>
                {tier.effect.split("，").map((part, i) =>
                  <span key={part} className="@max-[46rem]:block">{i > 0 && <span className="@max-[46rem]:hidden">，</span>}{part}</span>)}
                {tier.limit < 999 && <span className="block shrink-0 text-xs text-foreground-muted">上限 {tier.limit} 次</span>}
              </div>
            ))}
          </article>
        ))}
      </section>}
      {others.length > 0 && <section>
        <div className={`${single} ${tableHeading}`}>
          <h2 className="font-semibold text-foreground-strong">专属效果宝藏</h2>
          <span className="hidden @min-[46rem]:block">品质</span>
          <span className="hidden @min-[46rem]:block">效果</span>
        </div>
        {others.map(t => {
          const [tier] = t.tiers;
          return (
            <article key={t.id} id={`treasure-${t.id}`}
              className={`${single} scroll-mt-20 border-b border-line-subtle px-2 py-3 hover:bg-surface-1 sm:px-3`}>
              <TreasureHeading treasure={t} skills={skills} />
              <span className={`@max-[46rem]:col-start-2 @max-[46rem]:row-start-1 @max-[46rem]:text-right ${qualityColor[tier.quality]}`}>{quality[tier.quality]}</span>
              <p className="leading-6 text-foreground-secondary @max-[46rem]:col-span-2">{tier.effect}</p>
            </article>
          );
        })}
      </section>}
    </div>
  );
}

function MapEntry({ map, skills }: { map: Mission; skills: Catalog["skills"] }) {
  const challenge = map.tasks.find(task => task.recommended.length);
  const tasks = map.tasks.filter(task => !task.recommended.length);
  const taskGroups = new Set(tasks.map(task => task.stars + "-" + task.gold));
  const affixes = new Set(map.difficulties.map(d => d.affixes.join("、")));
  const sources = new Set(map.items.map(item => item.difficulty));
  return (
    <section id={`map-${map.id}`} className="scroll-mt-20 border-b border-line py-6 first:pt-1">
      <div className="grid gap-4 @min-[48rem]:grid-cols-[32%_1fr] @min-[48rem]:gap-6">
        <div>
          {map.image && <Image src={getAssetPath(map.image)} alt={map.name} width={480} height={270} className="aspect-video w-full rounded-control object-cover" />}
          <h2 className="mt-3 flex items-baseline gap-3 text-xl font-semibold">{map.name}
            <span className="text-sm font-normal text-foreground-muted">{map.players.join("–")} 人</span>
          </h2>
          <p className="mt-1 text-sm leading-6 text-foreground-secondary">{map.goal}</p>
        </div>
        <div className="text-sm leading-6">
          {challenge && <div className="mb-3">
            <h3 className="flex items-center gap-2 font-semibold text-foreground-strong">
              <span className="rounded-badge bg-surface-3 px-1.5 py-0.5 text-xs font-normal text-accent">最终目标</span>
              {challenge.name}
            </h3>
            <div className="mt-1 flex flex-wrap gap-x-3"><span className="text-foreground-muted">推荐支援</span>
              {challenge.recommended.map(id => <ModeLink key={id} to={`skill-${id}`}>{skills.find(s => s.id === id)?.name}</ModeLink>)}
            </div>
          </div>}
          <dl className="divide-y divide-line-subtle border-y border-line-subtle">
            {[...taskGroups].map(key => {
              const rows = tasks.filter(task => task.stars + "-" + task.gold === key);
              const [{ stars, gold }] = rows;
              return <div key={key} className="grid grid-cols-[5rem_1fr] gap-3 py-2 sm:grid-cols-[8.5rem_1fr]">
                <dt className="text-foreground-muted">
                  {stars ? `${stars} 星${gold ? "任务" : "事件"}` : "其他事件"}
                  {gold > 0 && <span className="block text-xs text-accent">{gold} 战术金币</span>}
                </dt>
                <dd className="text-foreground-secondary">{rows.map(task => task.name).join("、")}</dd>
              </div>;
            })}
          </dl>
          <h3 className="mt-3 mb-1 font-semibold">难度词缀</h3>
          {[...affixes].map(names => (
            <p key={names} className="flex flex-wrap gap-x-3 text-foreground-secondary">
              <span className="text-foreground-muted">{map.difficulties.filter(d => d.affixes.join("、") === names).map(d => d.name).join("、")}</span>{names}
            </p>
          ))}
        </div>
      </div>
      {map.items.length > 0 && <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer py-2 font-medium text-foreground-secondary outline-none hover:text-foreground-strong focus-visible:underline">地图掉落（{map.items.length}）</summary>
        {[...sources].map(source => (
          <div key={source} className="mt-2 border-t border-line-subtle pt-2">
            <h3 className="mb-1 text-foreground-muted">{source}</h3>
            <div className="flex flex-wrap gap-x-4 leading-8">{map.items.filter(item => item.difficulty === source).map(item =>
              <Link key={item.href} prefetch={false} href={item.href} className="text-accent-prose outline-none hover:underline focus-visible:underline">{item.name}</Link>)}
            </div>
          </div>
        ))}
      </details>}
    </section>
  );
}

export default function TimeHuntCatalog({ skills, treasures, maps, rotation }: Catalog) {
  const { hash, query, group, matches, filter } = useModeCatalog();
  const panel = hash === "treasures" || hash.startsWith("treasure-") ? "treasures"
    : hash === "maps" || hash.startsWith("map-") ? "maps" : "skills";
  const groups = [...new Set(skills.map(s => s.group))];
  if (panel === "treasures") groups.unshift("角色");
  const active = groups.includes(group) ? group : "";
  const visibleSkills = skills.filter(s => (!active || active === s.group) &&
    matches(s.name, s.id, s.group, s.effect, ...treasures.filter(t => t.skillIds.includes(s.id)).map(t => t.name)));
  const visibleTreasures = treasures.filter(t => (!active || active === t.group) &&
    matches(t.name, t.group, t.target, ...skills.filter(s => t.skillIds.includes(s.id)).map(s => s.name),
      ...t.tiers.flatMap(tier => [tier.id, tier.effect, quality[tier.quality]])));
  return (
    <div className="@container">
      <ModeHeader title="时空追猎图鉴" tabs={tabs} panel={panel}
        note={panel === "skills" ? `每 ${rotation.weeks} 周轮换，每轮 ${rotation.skillCount} 种` : undefined} />
      {panel !== "maps" && <ModeFilters groups={groups} active={active} query={query}
        placeholder={panel === "skills" ? "搜索支援、效果或宝藏" : "搜索宝藏、效果或适用支援"}
        onChange={next => filter(panel, next)} />}
      {((panel === "skills" && !visibleSkills.length) || (panel === "treasures" && !visibleTreasures.length)) &&
        <EmptyModeList reset={() => filter(panel, { query: "", group: "" })} />}
      <section hidden={panel !== "skills"} aria-label={tabs.skills}>
        <SkillList skills={visibleSkills} treasures={treasures} />
      </section>
      <section hidden={panel !== "treasures"} aria-label={tabs.treasures}>
        <TreasureList skills={skills} treasures={visibleTreasures} />
      </section>
      <section hidden={panel !== "maps"} aria-label={tabs.maps}>
        {maps.map(map => <MapEntry key={map.id} map={map} skills={skills} />)}
      </section>
    </div>
  );
}
