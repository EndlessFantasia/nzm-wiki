"use client";

import Image from "next/image";
import { useState } from "react";
import type { BuildCatalog } from "@/lib/build-catalog";
import { MAX_LOADOUT_CODE_LENGTH, type BuildDocument } from "@/lib/build-document";
import { defaultTalent } from "@/lib/online-build";
import { getAssetPath } from "@/lib/path";
import { getSpentTalentPoints } from "@/lib/season-talent-builder";
import { getThemeStyle, type S4TalentId } from "@/components/season-talents/s4/TalentGrid";
import { GuideTalentTree } from "./GuideTalentTree";
import { changeWeapon, ImageSelect, INPUT_CLASS, LoadoutEditor, TEXTAREA_CLASS, WeaponIcon } from "./LoadoutEditor";

const section = "min-w-0 space-y-4 rounded-panel border border-line bg-surface-2 p-4 sm:p-5";
const field = "grid min-w-0 gap-2 text-sm text-foreground-secondary";

type Props = { catalog: BuildCatalog; doc: BuildDocument; change: (doc: BuildDocument) => void };

function TalentFields({ catalog, doc, change }: Props) {
  const talent = doc.talent;
  const tree = catalog.trees.find((t) => t.id === talent.tree)!;
  const { levels } = talent;
  const spent = getSpentTalentPoints(levels);
  const update = (patch: Partial<BuildDocument["talent"]>) => change({ ...doc, talent: { ...talent, ...patch } });
  return (
    <section className={`${section} @container`} style={getThemeStyle(tree.id as S4TalentId)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">赛季天赋</h2>
        <span aria-live="polite" className="text-sm tabular-nums text-accent">
          {spent} / {tree.pointLimit} 点 · 剩余 {tree.pointLimit - spent} 点
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={field}>
          <label htmlFor="tree">天赋树</label>
          <ImageSelect id="tree" label="天赋树" value={tree.id}
            options={catalog.trees.map((t) => ({ value: t.id, label: t.name, image: t.icon }))}
            onChange={(id) => {
              if (id === tree.id || !window.confirm("切换天赋树将重置加点和光暗被动，确认切换？")) return;
              update(defaultTalent(catalog.trees.find((t) => t.id === id)!));
            }} />
        </div>
        {(["light", "dark"] as const).map((energy) => {
          const label = energy === "light" ? "光能被动" : "暗能被动";
          const selected = tree[energy].find((p) => p.id === talent[energy]);
          return (
            <div key={energy} className={field}>
              <label htmlFor={energy}>{label}</label>
              <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-2">
                {selected && <Image src={getAssetPath(selected.icon)} alt="" width={44} height={44} />}
                <ImageSelect id={energy} label={label} value={talent[energy]}
                  options={tree[energy].map((p) => ({ value: p.id, label: p.name, image: p.icon }))}
                  onChange={(id) => update({ [energy]: id })} />
              </div>
            </div>
          );
        })}
      </div>
      <details open className="border-t border-line pt-4">
        <summary className="cursor-pointer text-sm font-medium text-foreground-secondary outline-none focus-visible:underline">
          分配天赋点数 · 已选 {Object.keys(levels).length} 个节点
        </summary>
        <p className="my-3 text-xs leading-5 text-foreground-muted">
          点击节点调整等级。切换互斥节点会继承等级，降低前置等级会移除失效的后续加点。
        </p>
        <GuideTalentTree key={tree.id} tree={tree} levels={levels} onChange={(levels) => update({ levels })} />
      </details>
    </section>
  );
}

export function BuildFields({ catalog, doc, change }: Props) {
  const [tags, setTags] = useState(doc.tags.join("，"));
  const melee = catalog.weapons.filter((w) => w.useType === "近战武器");
  const equipped = melee.find((w) => w.slug === doc.weapons.melee);
  return (
    <>
      <section className={section}>
        <h2 className="text-lg font-semibold">攻略信息</h2>
        <label className={field}>攻略标题
          <input className={INPUT_CLASS} required maxLength={80} value={doc.title} placeholder="这套搭配适合什么打法？"
            onChange={(e) => change({ ...doc, title: e.target.value })} />
        </label>
        <label className={field}>摘要
          <textarea className={TEXTAREA_CLASS} rows={2} value={doc.summary} maxLength={240} placeholder="简述核心思路和适用场景，发布前必填"
            onChange={(e) => change({ ...doc, summary: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={field}>搭配来源
            <input className={INPUT_CLASS} value={doc.source} maxLength={80} placeholder="可选，保留原作者或团队署名"
              onChange={(e) => change({ ...doc, source: e.target.value })} />
          </label>
          <label className={field}>标签
            <input className={INPUT_CLASS} value={tags} maxLength={150} placeholder="用逗号分隔，最多 8 个"
              onChange={(e) => {
                setTags(e.target.value);
                change({ ...doc, tags: [...new Set(e.target.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean))] });
              }} />
          </label>
        </div>
      </section>
      <section className={section}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="shrink-0 text-lg font-semibold">武器与插件</h2>
          <label className="flex min-w-0 items-center gap-3 text-sm text-foreground-secondary sm:w-full sm:max-w-md">
            <span className="shrink-0">背包改枪码</span>
            <input className={`${INPUT_CLASS} min-w-0 flex-1`} autoComplete="off" spellCheck={false}
              maxLength={MAX_LOADOUT_CODE_LENGTH} placeholder="粘贴游戏内改枪码（选填）"
              value={doc.loadoutCode ?? ""} onChange={(e) => change({ ...doc, loadoutCode: e.target.value })} />
          </label>
        </div>
        <div className="grid divide-y divide-line lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {(["primary", "secondary"] as const).map((role) => (
            <LoadoutEditor key={role} role={role} catalog={catalog} source={doc}
              onWeaponChange={(key, slug) => change(changeWeapon(doc, catalog, key, slug))}
              onPerkChange={(key, slot, slug) => change({ ...doc, perks: {
                ...doc.perks, [key]: { ...doc.perks[key], [slot]: slug },
              } })} />
          ))}
        </div>
        <div className="flex items-center gap-3 border-t border-line pt-4">
          {equipped && <WeaponIcon weapon={equipped} />}
          <div className="min-w-0 flex-1">
            <label className="mb-1 block text-xs text-foreground-muted" htmlFor="weapon-melee">近战武器</label>
            <ImageSelect id="weapon-melee" label="近战武器" value={doc.weapons.melee}
              options={melee.map((w) => ({ value: w.slug, label: w.title, image: w.icon }))}
              onChange={(slug) => change(changeWeapon(doc, catalog, "melee", slug))} />
          </div>
        </div>
      </section>
      <TalentFields catalog={catalog} doc={doc} change={change} />
      <section className={section}>
        <label className={field}>攻略正文
          <textarea className={TEXTAREA_CLASS} rows={12} maxLength={20000} value={doc.content}
            onChange={(e) => change({ ...doc, content: e.target.value })}
            placeholder={"## 输出手法\n\n- 开局准备\n- 技能释放顺序"} />
        </label>
        <p className="text-xs leading-5 text-foreground-muted">用「## 」开头添加小标题，「- 」开头添加列表项。支持换行，最多 20000 字。</p>
      </section>
    </>
  );
}
