"""Project the small subset of animation / callback evidence missing from ordinary exports."""
import argparse
import hashlib
import json
from pathlib import Path

from trap_sources import (CONTENT, DATA, DEATH_PRESET, asset, default, montage, objects,
                          parent, passive_skills, publish, read, require, tower_actors)

# These names select the normal abilities, never a similarly named JTD or skin.
SCRIPTS = {
    2: "GA_TrapSpike", 3: "GA_FlameTurret", 4: "GA_PlasmaShoot", 6: "GA_TrapSentryGun_Shoot",
    8: "GA_MagneticStormTower",
    9: "GA_DestoryerTurrent_Shoot", 10: "GA_LaserTrap_Attack", 11: "GA_LaserStorm",
    12: "GA_DummyBoom", 13: "GA_SpringBoardSmall", 14: "GA_SpringBoardBig",
    15: "GA_LaserCannon", 16: "GA_SkyNetAttack", 17: "GA_TrapStorm",
    19: "GA_TrapStinger", 20: "GA_Mortar_Shoot", 21: "GA_TrapSentryGun91_Shoot",
    22: "GA_StormEyeShoot", 23: "GA_TrapGunTower",
    25: "GA_TrapLaserArrow", 26: "GA_TrapFlameTower", 28: "GA_WaterCannon_AutoShoot", 29: "GA_DeathRay",
}
CALLBACKS = {**SCRIPTS, "recovery": "GA_PassiveRecoverHealth_Base"}
MELEE = "AbilityType.NPC.MeleeAttack.Normal"
SKILL = "AI.Boss.Skill."
ANIMATIONS = {2: MELEE, 8: MELEE, 9: SKILL + "1", 10: SKILL + "1", 19: MELEE, 20: SKILL + "1", 28: SKILL + "1"}
RAYS = (15, 29)


def select(death_ray):
    actors = {n: actor for n, _, _, _, actor, _ in tower_actors({"deathRayActor": death_ray})}
    blueprints = {}
    for n, name in SCRIPTS.items():
        blueprints[n], = (path for path in passive_skills(actors[n]) if path.endswith("/" + name))
    health, = (path for path in passive_skills(actors[8]) if path.endswith("/GA_PassiveRecoverHealth"))
    blueprints["recovery"] = parent(health)
    require(blueprints["recovery"].endswith("/" + CALLBACKS["recovery"]), health)
    require(default(objects(blueprints[28]))["ShootAnimTag"]["TagName"] == ANIMATIONS[28], "Water cannon montage")
    animations = {str(n): montage(actors[n], tag) for n, tag in ANIMATIONS.items()}
    animations["back"] = montage(actors[10], SKILL + "2")
    curves = {str(n): asset(default(objects(blueprints[n]))["LaserDamageCurve"]) for n in RAYS}
    return blueprints, animations, curves


def scripts(paths, selected):
    files = {}
    for folder in paths:
        manifest = read(folder / "manifest.json")
        require(manifest["status"] == "exported" and manifest["dataset"] in ("live", "unknown"), folder)
        for item in manifest["files"]:
            key = asset(item["asset"])
            if key not in selected.values():
                continue
            path = (folder / item["path"]).resolve()
            require(path.is_relative_to(folder.resolve()), key)
            require(hashlib.sha256(path.read_bytes()).hexdigest() == item["sha256"].lower(), key)
            require(key not in files, f"Ambiguous bytecode: {key}")
            files[key] = path
    output = {}
    for n, key in selected.items():
        require(key in files, f"Missing bytecode: {key}")
        obj = read(files[key])
        require(default(obj) == default(objects(key)), f"Class default mismatch: {key}")
        output[n] = {x["Name"]: x["ScriptBytecode"] for x in obj
                     if x["Type"] == "Function" and x.get("ScriptBytecode")}
    return output


def member(token):
    variable = token["Variable"]
    if "Property" in variable:
        return variable["Property"]["Name"]
    name, = variable["Path"]
    return name


def event_data(functions):
    # Code locations belong to the verified exports. Refuse a changed control flow
    # instead of silently counting calls in mutually exclusive branches.
    entry = {2: "GetGPEffects", 8: "GetGPEffects", 19: "GetBuffs"}
    bodies = {n: {t["StatementIndex"]: t for t in items[entry.get(n, "ExecuteUbergraph_" + CALLBACKS[n])]}
              for n, items in functions.items()}
    offsets = {n: set() for n in functions}

    def node(n, offset):
        offsets[n].add(offset)
        return bodies[n][offset]

    def args(n, offset, name):
        stmt = node(n, offset)
        expr = stmt.get("Expression", stmt)
        expr = expr.get("ContextExpression", expr)
        fn = expr["Function"]
        if isinstance(fn, dict):
            fn = fn["ObjectName"].rsplit(":", 1)[-1].rstrip("'")
        require(fn == name, f"{CALLBACKS[n]} @{offset}: {fn}")
        return expr["Parameters"]

    def callback(n, offset):
        name = node(n, offset)["FunctionName"]
        return functions[n][name][0]["Parameters"][0]["Value"]

    for n, offset in [(3, 1129), (11, 336), (25, 465), (26, 268)]:
        args(n, offset, "ApplyNumericalSettlementWithHitResult")
    args(6, 597, "ApplyNumericalSettlement")
    require("FilterTickTargetActor" in json.dumps(node(25, 101)), "Arrow target filter")
    fire = args(3, 1177, "AddBuffByName")
    turret = args(26, 316, "AddBuffByName")
    require(member(fire[1]) == "CurLevelBuff" and fire[2]["Value"] == turret[2]["Value"] == 1, "Fire")
    for n in (2, 8):
        args(n, 102, "GetTowerLevelIndex")
        require(member(args(n, 130, "Array_Get")[0]) == "LevelDamageId", SCRIPTS[n])
    require("TrapStingerBuff" in json.dumps(node(19, 0)) and "GetGPEffects" not in functions[19], "Stinger buff")

    delay = args("recovery", 671, "K2_SetTimerDelegate")
    repeat = args("recovery", 3093, "K2_SetTimerDelegate")
    require(member(delay[1]) == "DelayRecoverTime" and delay[2]["Token"] == "EX_False"
            and member(repeat[1]) == "RecoverHealthPeriod" and repeat[2]["Token"] == "EX_True", "Repair timer")
    args("recovery", 3177, "ApplyRecoverHealth")
    maximum = args("recovery", 4392, "GetFloatAttributeFromAbilitySystemComponent")
    require("MaxHealth" in json.dumps(maximum[1])
            and member(args("recovery", 4519, "GetTowerTechAttributeValue")[1]) == "TowerRepairedHealAddRatioTag"
            and member(args("recovery", 4607, "Multiply_FloatFloat")[1]) == "RecoverHealthValue"
            and member(args("recovery", 4653, "Multiply_FloatFloat")[1]) ==
            "CallFunc_GetFloatAttributeFromAbilitySystemComponent_ReturnValue_1", "Repair formula")

    require(member(args(12, 780, "GetSettlementIDByEnableTowewElement")[1]) == "SettlementID", "Decoy")
    decoy = args(12, 827, "DoNZAOEAction")
    require(member(decoy[4]) == "CallFunc_GetSettlementIDByEnableTowewElement_ReturnValue", "Decoy damage")
    stuns = {}
    for n, knock, stun in [(13, 843, 1892), (14, 2546, 2869)]:
        args(n, knock, "DoKnockUpInRangeActors")
        effect = args(n, stun, "AddBuffByName")
        require(effect[1]["Value"] == "Stun" and effect[2]["Value"] == 1, "Springboard stun")
        stuns[str(n)] = {"buff": effect[1]["Value"], "duration": effect[3]["Value"]}
    require(member(args(14, 1812, "WaitDelay")[1]) == "DelayKnockTIme", "Large springboard")
    require(args(28, 602, "NotEqual_TagTag")[1]["Value"] == "AbilityType.NPC.Projectile", "Water cannon notify")
    args(28, 820, "CheckAmmoAndDoSpawnProjectile")
    require(args(28, 1790, "NZCreatePlayMontageAndWaitProxy")[3]["Value"] == 1, "Water cannon play rate")

    require(member(args(21, 403, "Array_Length")[0]) == "ProjSpawnInfos" and node(21, 1213)["CodeOffset"] == 403,
            "Sentry missile loop")
    args(21, 1118, "DoSpawnProjectile")
    args(21, 297, "SetBeginCoolDown")
    require(functions[23]["OnWeaponAmmonEmpty"][0]["Parameters"][0]["Value"] == 421, "Gun tower reload")
    args(23, 421, "SetBeginCoolDown")
    args(23, 450, "FillCurrentWeaponAmmo")

    for n, delay, cooldown in [(4, 1042, 1515), (22, 1220, 1594)]:
        require(member(args(n, delay, "WaitDelay")[1]) == "ChargeTime", SCRIPTS[n])
        args(n, cooldown, "SetBeginCoolDown")

    aoe = [args(9, p, "DoNZAOEAction") for p in (483, 980)]
    require(node(9, 446)["PushingAddress"] == 948 and node(9, 947)["Token"] == "EX_PopExecutionFlow"
            and all(member(a[2]) == "TargetLoc" for a in aoe), "Destroyer dual settlement")
    require(node(20, 523)["PushingAddress"] == 1494 and node(20, 1563)["CodeOffset"] == 479
            and node(20, 513)["Token"] == "EX_PopExecutionFlowIfNot", "Mortar loop")
    start = node(20, 456)["Expression"]["Value"]
    bound = args(20, 479, "LessEqual_IntInt")[1]["Value"]
    stride = args(20, 1494, "Add_IntInt")[1]["Value"]
    require(member(args(20, 528, "Multiply_IntFloat")[1]) == "IntervalDistance", "Mortar spacing")
    mortar = args(20, 1029, "DoNZAOEAction")
    require(member(mortar[2]) == "SpawnLoc" and all(a[3]["Value"] == mortar[3]["Value"] for a in aoe),
            "Mortar area")
    positions = list(range(start, bound + 1, stride))
    require(positions == [-1, 0, 1], "Mortar targets")

    # Only follow DealAttack's three serial callbacks, excluding the separate CustomEvent.
    require([node(17, x)["CodeOffset"] for x in (3896, 1008, 452)] == [191, 457, 15]
            and [callback(17, x) for x in (256, 522, 94)] == [943, 401, 619], "Storm callbacks")
    for p in (3882, 994, 15):
        args(17, p, "DoDamageLogic")
    storm = [args(17, p, "WaitDelay")[1]["Value"] for p in (191, 457, 29)]
    args(17, 619, "EndSkill")

    require(callback(10, 2013) == 10 and callback(10, 83) == 876 and callback(10, 1082) == 789,
            "Scan cooldown, charge and completion")
    require(member(args(10, 10, "WaitDelay")[1]) == "ChargeTime", "Scan charge")
    args(10, 1940, "WaitDelay")
    timer = args(10, 1457, "K2_SetTimerDelegate")
    require(member(timer[1]) == "TraceInterval" and timer[2]["Token"] == "EX_True"
            and callback(10, 1434) == 1546, "Scan timer")
    sockets = [args(10, p, "Trace Target")[0]["Value"] for p in (1621, 1648, 1675)]
    require(len(set(sockets)) == 3, "Scan emitters")

    ray_modifiers = {}
    for n, p in [(15, 648), (16, 391), (29, 444)]:
        hit = args(n, p, "ApplyNumericalSettlementWithHitResultAndModifier")
        source = "CallFunc_GetConnectAttackRatio_ReturnValue" if n == 16 else "K2Node_Event_DmageScale"
        require(member(hit[4]) == source, f"Ray coefficient: {n}")
        ray_modifiers[str(n)] = hit[3]["Value"]
    return {
        "fireDuration": fire[3]["Value"], "turretBuff": turret[1]["Value"], "turretDuration": turret[3]["Value"],
        "area": mortar[3]["Value"], "destroyerHits": len(aoe), "mortarOffsets": positions,
        "decoyArea": decoy[3]["Value"], "stuns": stuns,
        "scanSockets": sockets, "stormDelays": storm, "rayModifiers": ray_modifiers,
        "callbacks": {str(n): {"skill": name, "function": entry.get(n, "ExecuteUbergraph"),
                               "offsets": sorted(offsets[n])} for n, name in CALLBACKS.items()},
    }


def capture(directory, snapshots):
    def selected(path):
        return read(directory / (path + ".json"))

    death_ray = asset(selected(DEATH_PRESET)[0]["Properties"]["AISpawnProperty"]["AICharacterClass"])
    blueprints, animations, curves = select(death_ray)
    result = dict(deathRayActor=death_ray, animations={}, curves={})
    for key, path in animations.items():
        montage_obj, = [o["Properties"] for o in selected(path) if o["Type"] == "AnimMontage"]
        track, = montage_obj["SlotAnimTracks"]
        segment, = track["AnimTrack"]["AnimSegments"]
        require(segment["AnimPlayRate"] == segment["LoopingCount"] == montage_obj.get("RateScale", 1) == 1, path)
        entry = {"asset": path.rsplit("/", 1)[1], "length": montage_obj["SequenceLength"]}
        if key not in ("10", "back"):
            name = "ProjectileNotify" if key in ("9", "20", "28") else "AttackNotify"
            notify, = (v for v in montage_obj["Notifies"] if v["NotifyName"] == name)
            entry["notify"] = notify["LinkValue"]
            require(0 <= entry["notify"] < entry["length"], path)
        result["animations"][key] = entry
    for key, path in curves.items():
        points = selected(path)[0]["Properties"]["FloatCurve"]["Keys"]
        require(all(p["InterpMode"] == "RCIM_Linear" for p in points), path)
        result["curves"][key] = {"asset": path.rsplit("/", 1)[1],
                                 "points": [[p["Time"], round(p["Value"], 6)] for p in points]}
    result.update(event_data(scripts(snapshots, blueprints)))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--support", type=Path, help="Selected NZM/Content exports (preset, curves, montages)")
    parser.add_argument("--snapshots", nargs="+", type=Path, help="Kismet folders with manifests")
    parser.add_argument("--write", action="store_true")
    options = parser.parse_args()
    if options.list:
        preset = (options.support or CONTENT) / (DEATH_PRESET + ".json")
        actor = (asset(read(preset)[0]["Properties"]["AISpawnProperty"]["AICharacterClass"])
                 if preset.is_file() else read(DATA / "trap-events.json")["deathRayActor"])
        bp, anim, curves = select(actor)
        print(json.dumps({name: ["NZM/Content/" + key + ".uasset" for key in paths] for name, paths in [
            ("support", [DEATH_PRESET, *anim.values(), *curves.values()]), ("scripts", bp.values())]}))
    elif options.support and options.snapshots:
        data = capture(options.support, options.snapshots)
        publish(DATA / "trap-events.json", data, options.write)
        print(f"Verified {len(data['callbacks'])} skills, {len(data['animations'])} montages and both beam curves.")
    else:
        parser.error("Use --list or specify both --support and --snapshots.")
