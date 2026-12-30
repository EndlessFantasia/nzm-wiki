"""Rebuild the ordinary TD projection from live exports and verified Blueprint evidence."""
import argparse
import math

from trap_events import SCRIPTS, select
from trap_sources import (DATA, LEVELS, ROOT, TD, asset, default, objects, parent, passive_skills,
                          publish, read, require, table, tower_actors, uniform)

# Skill identities and Wiki aliases only. No authored stats or fallback values.
SKILLS = {
    **SCRIPTS, 1: "GA_TrapSlowDown", 5: "GA_TrapRepair",
    7: "GA_TowerMissile_Shoot", 18: "GA_TrapElectric",
    24: "GA_TrapMineDispenser", 27: "GA_TrapBubble",
}
ALIASES = {"突刺陷阱": "地刺", "火焰发射器": "火墙", "泡泡陷阱": "泡泡陷阱"}
POSITION = {"GROUND": "地面", "CEILING": "天花板", "WALL": "墙壁"}


def frames(duration, interval):
    # A half-open active window with an initial hit at t=0.
    return math.ceil(round(duration / interval, 7))


class Projector:
    def __init__(self):
        self.events = read(DATA / "trap-events.json")
        scripts, animations, curves = select(self.events["deathRayActor"])
        for group, paths in (("animations", animations), ("curves", curves)):
            for key, path in paths.items():
                require(self.events[group][key]["asset"] == path.rsplit("/", 1)[1], path)
        for n, path in scripts.items():
            require(self.events["callbacks"][str(n)]["skill"] == path.rsplit("/", 1)[1], path)
        self.tech = read(DATA / "technology.json")
        self.levels = table(TD + "TowerLevelConfig")
        self.buffs = table("Buff/BuffConfigDatatableNew")
        self.settlements = table("numerical_config_monsterskill")
        self.composite = table("numerical_config_composite")
        self.td = table("TD_numerical_config_composite")
        self.modifiers = objects("Attributes/AutoGenerate/numerical_modifier_config")[0]["Rows"]
        self.td_modifiers = objects("Attributes/AutoGenerate/TD_numerical_modifier_config")[0]["Rows"]
        self.lock = read(ROOT / "data/num-modifier-lock.json")["rows"]["lc"]

    def project(self):
        return {str(n): self.trap(n, *args) for n, *args in tower_actors(self.events)}

    def trap(self, n, key, params, preset, actor, cdo):
        tower = cdo["TowerKey"]
        steps = []
        for row in params["TrapUpgrades"]:
            branch, = row["PossibleBranches"]
            steps.append((branch["UpgradeKey"], branch["UpgradeCoinCost"]))
        require(steps == list(zip(LEVELS[1:], self.tech["upgrades"])) and len(steps) == 3, key)
        grades = [self.levels[f"{tower}_{level}"] for level in LEVELS]
        embedded = tuple(r["UpgradeKey"] for r in grades)
        conflict = embedded != LEVELS
        if conflict:
            require(n == 21 and tower == "TD_TrapSentryGun91" and embedded == (101, 201, 301, 402)
                    and tower + "_402" not in self.levels, f"Review changed level keys: {tower}")
        require(tuple(c["LevelKey"] for c in cdo["TowerConfigs"][:4]) == LEVELS, actor)
        power = [r["SpellPower"] for r in grades]
        name = params["FriendlyName"]["SourceString"]
        slug = ALIASES.get(name, name.removesuffix("陷阱"))
        side = params["ConfigGridNum"]
        source = dict(param=key, preset=preset.rsplit("/", 1)[1], actor=actor.rsplit("/", 1)[1],
                      towerKey=tower, npc=cdo["NPCAttributeID"], skills=[], settlements=[], modifiers=[], buffs=[])
        if conflict:
            source["levelConflict"] = dict(level=len(grades), row=LEVELS[-1], embedded=embedded[-1])
        passive = passive_skills(actor)
        used = set()

        def use(path):
            used.add(path)
            label = path.rsplit("/", 1)[1]
            if label not in source["skills"]:
                source["skills"].append(label)
            return default(objects(path))

        def ability(name):
            selected, = (path for path in passive if path.endswith("/" + name))
            return selected

        skill = ability(SKILLS[n])
        ga = use(skill)

        def settle(number):
            row = f"{number}_1"
            raw = self.td.get(row)
            if raw is None:
                raw = self.settlements[row]
                require(self.composite[row] == raw, row)
            require(raw["id"] == number and raw["Level"] == 1 and raw["HpFloatCoef"] == 0, row)
            require(not raw["bEnableCriticalDamage"] and not raw["EnableWeaknessDamage"], row)
            scale, base = raw["HpCalScale"], raw["HpCalBase"]
            item = dict(row=row, scale=scale, base=base, td=row in self.td)
            if item not in source["settlements"]:
                source["settlements"].append(item)
            return [round(p * scale + base, 8) for p in power]

        def modifier(number, attr, op, level=1, index=0, coefficient=0):
            row = f"{number}_{level}_{index}"
            require(row not in self.td_modifiers, f"Review TD override: {row}")
            raw = self.modifiers[row]
            require(raw == self.lock[row]["raw"] and raw["ID"] == number and raw["Level"] == level, row)
            require(raw["AttributeName"] == attr and raw["GPModifierOp"] == op
                    and raw["CoefValue"] == coefficient, row)
            source["modifiers"].append(row)
            return raw["BaseValue"]

        def buff(title):
            row = self.buffs[title]
            suffix = "" if str(row["LevelDuration"]) == "1" else "_" + str(row["LevelDuration"])
            require(row["BuffName"] + suffix == title, title)
            source["buffs"].append(title)
            return row

        def dot(row, duration):
            require(row["bExecOnApplied"] and row["StackPeriod"].endswith("::NeverReset")
                    and row["StackDuration"].endswith("::RefreshOnSuccessfulApplication")
                    and row["StackingType"].endswith("::AggregateByTarget")
                    and row["StackLimitCount"] == 1 and row["Period"] > 0, key)
            return dict(tick=settle(row["NumericalID"]), dotDuration=duration, tickPeriod=row["Period"])

        def area(aoe):
            row = table("NZAOEGlobalConfigTable")[str(aoe)]
            require(row["AOEId"] == aoe, key)
            source.update(areaId=aoe, blastRadius=row["AOERadius"])

        def projectile():
            path = asset(ga["ProjectileClass"])
            config = use(path)
            radial, = [o["Properties"] for o in objects(path)
                       if o["Type"].startswith("NZThrowableProjectileEvent_ApplyEffectsRadially")]
            effect, = radial["GPEffectConfigs"]
            cfg, = (v["Value"] for v in config["NamedThrowableSettlementConfig"]
                    if v["Key"] == effect["SettlementName"]["Value"])
            require(cfg["ApplyConfig"]["bApplyToEnemy"] and not cfg["Modifiers"], path)
            source["blastRadius"] = radial["ValidRadius"]
            return settle(cfg["NumericalID"])

        def shot(damage, interval, **extra):
            return dict(kind="shot", damage=damage, interval=interval, **extra)

        def identity():
            return settle(ga["SettlementID"])

        def slow():
            first, = ga["Buffs"]
            rows = [buff(first + suffix) for suffix in ("", "_2", "_3", "_4")]
            values = []
            for level, row in enumerate(rows, 1):
                mod, = row["GPModifyIDs"]
                values.append(-modifier(mod, "GPAttributeSetSpeed.SpeedScale", "B4", level))
            return dict(slow=values, slowDuration=uniform([r["Duration"] for r in rows]))

        def timing():
            animation = self.events["animations"][str(n)]
            source["montage"] = animation["asset"]
            return dict(animation=animation["length"], notify=animation["notify"])

        events = self.events
        zone = ga
        if n == 1:
            model = dict(kind="slow", check=ga["TickInterval"], **slow())
        elif n in (2, 19):
            # GA_TrapStinger overrides GetBuffs, not GA_TrapSpike's LevelDamageId.
            spike = ga
            if n == 19:
                require(parent(skill).endswith("/GA_TrapSpike") and "LevelDamageId" not in ga, skill)
                zone = spike = use(parent(skill))
            damage = settle(uniform(spike["LevelDamageId"]))
            anim = timing()
            interval = spike["AnimCD"] + anim["animation"]
            if n == 2:
                model = shot(damage, interval, cooldown=spike["AnimCD"], **anim)
            else:
                poison = buff(ga["TrapStingerBuff"])
                require(ga["FixedBuffLevel"] == 1, key)
                talent = buff("TrapStinger_Talent")
                require(all(talent[k] == poison[k] for k in (
                    "NumericalID", "Duration", "Period", "bExecOnApplied", "StackPeriod",
                    "StackDuration", "StackingType", "bMagnitudesFactorInStackCount"
                )) and not talent["bMagnitudesFactorInStackCount"]
                        and talent["StackLimitCount"] == self.tech["effects"]["1505990012"]["flat"], key)
                model = dict(kind="poison", damage=damage, interval=interval, cooldown=spike["AnimCD"],
                             **anim, **dot(poison, poison["Duration"]))
        elif n in (3, 26):
            if n == 3:
                effect = buff(uniform(ga["BuffConfig"]))
                duration = events["fireDuration"]
            else:
                effect = buff(events["turretBuff"])
                duration = events["turretDuration"]
            model = dict(kind="burn", damage=identity(), duration=ga["AttackDuration"], cooldown=ga["CD"],
                         **dot(effect, duration))
            if "TickInterval" in ga:
                model.update(spacing=ga["TickInterval"])
        elif n in (4, 22):
            cooldown = uniform(ga["CoolDownLevel"])
            charge = ga["ChargeTime"]
            require(len(ga["ProjSpawnInfos"]) == 1, key)
            if n == 4:
                model = shot(projectile(), cooldown + charge, cooldown=cooldown, charge=charge)
            else:
                bolt = use(asset(ga["ProjectileClass"]))
                link = use(ability("GA_StormEyeAddModifier"))
                factors = [1 + modifier(x, "Numerical.ExecutionCtx.ExecutionRatio", "B5", coefficient=1)
                           for x in bolt["LevelModifierIDs"]]
                mod = link["ConnectedNumModifierID"]
                tiers = sorted(row["Level"] for row in self.modifiers.values() if row["ID"] == mod)
                require(tiers == list(range(1, len(tiers) + 1)), key)
                bonuses = [modifier(mod, "GPAttributeSetGiveDamageRatio.DamageRatio", "B1", t, t - 1, 1)
                           for t in tiers]
                model = dict(kind="chain", damage=settle(bolt["SettlementID"]), interval=cooldown + charge,
                             cooldown=cooldown, charge=charge, factor=uniform(factors), jumps=bolt["ConnectTime"],
                             bonuses=bonuses)
        elif n == 5:
            model = dict(kind="repair", rate=ga["LevelRepairValues"])
        elif n == 6:
            model = shot(identity(), ga["CoolDownLevel"], hits=len(ga["ProjSpawnInfos"]))
        elif n in (7, 28):
            model = shot(projectile(), ga["CoolDownLevel"], hits=len(ga["ProjSpawnInfos"]))
            if n == 28:
                model.update(timing())
        elif n == 8:
            child = ability("GA_PassiveRecoverHealth")
            recovery = {**use(parent(child)), **use(child)}
            require(recovery["TowerRepairedHealAddRatioTag"]["AttributeName"] == "PassiveRecoverHealthRatioAdd", key)
            anim = timing()
            model = dict(kind="magnetic", damage=settle(uniform(ga["LevelDamageId"])), interval=ga["CD"],
                         heal=recovery["RecoverHealthValue"], tick=recovery["RecoverHealthPeriod"],
                         delay=recovery["DelayRecoverTime"], animCD=ga["AnimCD"], **anim)
        elif n in (9, 20):
            require(all(v == 1 for v in ga.get("AttackMontagePlayRate", [])[:4]), key)
            area(events["area"])
            hits = events["destroyerHits"] if n == 9 else len(events["mortarOffsets"])
            if n == 20:
                source["offsets"] = [x * ga["IntervalDistance"] for x in events["mortarOffsets"]]
            damage = settle(uniform([v["SkillId"] for v in ga["Damage"][:4]]))
            model = shot(damage, ga["CoolDownLevel"][:4], hits=hits, **timing())
        elif n == 10:
            def laser_id(config):
                return uniform([next(iter(v.values()))[0]["SkillId"] for v in ga[config]])
            ordinary = settle(laser_id("GEConfigs"))
            boss = settle(laser_id("GEConfigsToBoss"))
            require(ordinary == boss, "Handle separate boss settlement")
            cooldown = {int(row["Key"]): row["Value"] for row in ga["CDConfig"]}
            source["montage"] = " / ".join(events["animations"][k]["asset"] for k in ("10", "back"))
            model = dict(kind="scan", damage=ordinary, beams=len(events["scanSockets"]),
                         spacing=ga["TraceInterval"], charge=ga["ChargeTime"],
                         cooldown=[cooldown[i] for i in range(1, 5)],
                         forward=events["animations"]["10"]["length"], back=events["animations"]["back"]["length"])
        elif n == 11:
            model = shot(identity(), ga["CD"], duration=ga["AttackDuration"], spacing=ga["TickInterval"],
                         hits=frames(ga["AttackDuration"], ga["TickInterval"]))
        elif n == 12:
            area(events["decoyArea"])
            model = dict(kind="decoy", damage=identity())
        elif n in (13, 14):
            boards = ga["LevelConfigs"]
            forces = [{v["Key"].split("::")[-1]: v["Value"] for v in r["CanKnockWeightTypeForceRatioMap"]}
                      for r in boards]
            damage_id, = {v["Value"] for r in boards for v in r["CanKnockWeightTypeNumericalSettlmentIDMap"]}
            stun = events["stuns"][str(n)]
            buff(stun["buff"])
            model = shot(settle(damage_id), [r["CD"] for r in boards], knockback=[f["Light"] for f in forces],
                         stun=stun["duration"])
            if n == 14:
                require(all(f["Light"] == f["Middle"] for f in forces), key)
                model["heavy"] = [f["Heavy"] for f in forces]
                model["knockDelay"] = ga["DelayKnockTIme"]
        elif n in (15, 16, 29):
            ratio = modifier(events["rayModifiers"][str(n)], "GPAttributeSetGiveDamageRatio.DamageRatio",
                             "B1", coefficient=1)
            require(ratio == 0, "Review ray scale")
            if n == 16:
                pair, quad = [use(ability("GA_SkyNetAttackAOE_" + x)) for x in ("Pair", "Quad")]
                require(pair["SettlementID"] == quad["SettlementID"] == ga["SettlementID"]
                        and pair["CDTime"] == quad["CDTime"], key)
                model = dict(kind="network", damage=identity(), interval=ga["TickInterval"],
                             pair=pair["AOEDamageRatio"], quad=quad["AOEDamageRatio"], cooldown=pair["CDTime"],
                             duration=ga["AttackDuration"])
            else:
                source["curve"] = events["curves"][str(n)]["asset"]
                beams = ga["MaxLaserNum"]
                # LaserCD and the native LaserDamagePeriod are separate properties.
                model = dict(kind="ray", damage=identity(), charge=ga["LaserWaitSpawnTime"],
                             curve=events["curves"][str(n)]["points"], beams=beams * 4 if len(beams) == 1 else beams[:4])
                if "AttackDuration" in ga:
                    model["duration"] = ga["AttackDuration"]
        elif n == 17:
            storm = buff(ga["SlowDownBuff"])
            slow_id, = storm["GPModifyIDs"]
            speed = modifier(slow_id, "GPAttributeSetSpeed.SpeedScale", "B5")
            model = shot(identity(), ga["LevelCoolDownList"], hits=len(events["stormDelays"]),
                         spacing=events["stormDelays"][0], duration=ga["AttackDuration"],
                         speedModifier=speed, slowDuration=storm["Duration"])
            require(len(set(events["stormDelays"])) == 1, key)
        elif n == 18:
            damage_id = uniform([v["Effects"][0]["SkillId"] for v in ga["LevelEffects"]])
            model = shot(settle(damage_id), ga["TickInterval"], **slow())
        elif n == 21:
            normal = ability("GA_TrapSentryGun91_NormalShoot")
            require(parent(normal).endswith("/GA_TrapSentryGun_Shoot"), key)
            gun = {**use(parent(normal)), **use(normal)}
            model = dict(kind="missiles", damage=settle(gun["SettlementID"]), interval=uniform(gun["CoolDownLevel"]),
                         missile=projectile(), count=len(ga["ProjSpawnInfos"]), charge=uniform(ga["CoolDownLevel"]))
        elif n == 23:
            ratios = [round(1 + modifier(x, "Numerical.ExecutionCtx.ExecutionRatio", "B1", coefficient=1), 8)
                      for x in ga["LevelModifierIDs"]]
            require(ratios == ga["LevelCopyAttackRatios"], "Review copied weapon ratio")
            model = dict(kind="copy", multiplier=ratios, reload=uniform(ga["CoolDownLevel"]) + ga["ExtraReloadCDTime"])
        elif n == 24:
            model = dict(kind="mine", damage=projectile(), interval=ga["AttackDuration"],
                         cooldown=ga["CD"], slots=len(ga["ProjSpawnInfos"]), refill=ga["ChargeTime"])
        elif n == 25:
            require(ga["bTickCheckTarget"], key)
            model = shot(identity(), ga["CD"], spacing=ga["TickInterval"], delay=ga["TickDelay"],
                         duration=ga["AttackDuration"], hits=frames(ga["AttackDuration"] - ga["TickDelay"], ga["TickInterval"]))
        elif n == 27:
            model = shot(projectile(), ga["ChargeTimes"], duration=ga["AttackDuration"])
        else:
            raise ValueError(f"Unmodelled ordinary tower {tower}")

        require(passive <= used, f"Review new passive skills: {passive - used}")
        if "AreaHalfSize" in zone:
            require(zone.get("AreaShape", "").endswith("::Box") or (n == 8 and "AreaShape" not in zone), key)
            source["skillHalfSize"] = [zone["AreaHalfSize"][axis] for axis in "XYZ"]
        if "TriggerInterval" in zone:
            source["triggerInterval"] = zone["TriggerInterval"]
        components = {o["Name"].removesuffix("_GEN_VARIABLE"): o.get("Properties", {}) for o in objects(actor)}
        # The sphere component and the per-level range are distinct inputs. The
        # sentry gun actually has different values, so do not pick a winner.
        if "SphereRadius" in components.get("AttackRange", {}):
            source["radius"] = components["AttackRange"]["SphereRadius"]
            if "AttackSphereRadius" in ga:
                require(ga["AttackSphereRadius"] == source["radius"], key)
        configured = uniform([c["AttackRange"] for c in cdo["TowerConfigs"][:4]])
        if configured:
            source["levelRange"] = configured
        for component in ("RepairRange", "LaserAttackRange", "FireAttackRange", "AttackRangeBox"):
            if component not in components:
                continue
            require("box" not in source, key)
            box = components[component]["BoxExtent"]
            source["boxName"] = component
            source["box"] = [round(2 * box[axis], 4) for axis in "XYZ"]
        return dict(slug=slug, position=POSITION[params["PlaceTypeRestrict"].split("::")[-1]],
                    price=params["CoinCost"], area=f"{side}x{side}", limit=params["PlaceLimitCount"],
                    hp=[g["MaxHealth"] for g in grades], power=power, model=model, source=source)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    options = parser.parse_args()
    result = Projector().project()
    publish(DATA / "traps.json", result, options.write)
    print(f"{len(result)} ordinary traps, {len(result) * len(LEVELS)} levels verified against live exports.")
