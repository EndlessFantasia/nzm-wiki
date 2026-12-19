import { useEffect, useEffectEvent, useState } from "react";
import Image from "next/image";
import { amount, coinPerMinute, type Loadout, type Match, type MatchDetail } from "@/lib/records/model";
import { type Roster } from "@/lib/records/query";
import { queryPartner, queryRoster } from "@/lib/records/sync";
import { Gear, Metrics, usePanel } from "./shared";

export function WeaponGroups({ loadout }: { loadout: Loadout }) {
  const { catalog } = usePanel();
  return <div className="r-stack-sm">
    {loadout.map((weapon, i) => {
      const id = String(weapon.id);
      const item = catalog.weapons.find(w => w.id === id || w.skins.includes(id));
      return <div key={i} className="r-weapon-group">
        <div className="r-wrap">
          {!item && weapon.name ? <b>{weapon.name}</b> : <Gear item={item} id={id} />}
        </div>
        <div className="r-wrap">
          {weapon.plugins.map((plugin, j) => {
            const perk = catalog.plugins.find(p => p.id === String(plugin.id));
            return !perk && plugin.name
              ? <span key={j} className="r-badge">{plugin.name}</span>
              : <Gear key={j} item={perk} id={String(plugin.id)} />;
          })}
          {!weapon.plugins.length && <small>未记录插件</small>}
        </div>
      </div>;
    })}
    {!loadout.length && <small>未记录配装</small>}
  </div>;
}

type Player = NonNullable<MatchDetail["players"]>[number];

export function PlayerBattle({ player, seconds }: { player: Player; seconds: number }) {
  const { library } = usePanel();
  const { battle } = player;
  if (!battle) return null;
  return <>
    <Metrics columns={4} items={[
      ["积分", amount(battle.score, library.prefs.scoreUnits.detail ?? library.prefs.compactScores)],
      ["击杀 / 死亡 / 助攻", `${battle.kills} / ${battle.deaths} / ${battle.assists}`],
      ["小怪伤害", amount(battle.mobDamage)],
      ["分均经济 (万)", coinPerMinute(player.coin, battle.durationSec ?? seconds)],
    ]} />
    <WeaponGroups loadout={battle.loadout} />
  </>;
}

export function useRoster(source: Match | string) {
  const { online, account, library } = usePanel();
  const [visible, setVisible] = useState(false);
  const [roster, setRoster] = useState<Roster>();
  const [failed, setFailed] = useState(false);
  const enabled = online && !library.prefs.hideAccount && (typeof source === "string" || !!source.detail?.players);
  const load = useEffectEvent((signal: AbortSignal) => typeof source === "string"
    ? queryPartner(account, source, signal) : queryRoster(account, source, signal));
  useEffect(() => {
    if (!visible || !enabled || failed) return;
    const controller = new AbortController();
    void load(controller.signal).then(result => {
      if (!controller.signal.aborted) setRoster(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [visible, enabled, failed, account.id, account.vault, source]);
  const button = enabled && <button type="button" className="r-more" onClick={() => {
    setVisible(!visible || failed);
    setRoster(undefined);
    setFailed(false);
  }} title="仅本次查看，头像从腾讯加载，不保存队员身份">
    {!visible ? "查看昵称和头像" : failed ? "名单暂不可用，点击重试" : roster ? "隐藏名单" : "取消读取名单"}
  </button>;
  return { button, roster: enabled && visible ? roster : undefined };
}

export function PlayerName({ person, fallback }: { person?: Roster[number]; fallback: string }) {
  return <span className="r-player-name">
    {person?.avatar && <Image src={person.avatar} alt="" width={24} height={24} unoptimized referrerPolicy="no-referrer" />}
    {person?.name ? `${person.name}${fallback === "本人" ? "（我）" : ""}` : fallback}
  </span>;
}
