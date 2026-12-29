"""Read the selected ordinary TD exports. No site pages are inputs."""
import json
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "refs/Exports/NZM/Content"
DATA = ROOT / "data/tower-defense"
TD = "TowerDefense/TowerDefense"
ZQ = "AIBehavior/ZhanQiBehavior/"
DEATH_PRESET = ZQ + "EnemyPreset/Tower_DeathRay"
LEVELS = (101, 201, 301, 401)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def publish(path, data, write):
    payload = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()
    if write:
        path.write_bytes(payload)
    require(path.is_file() and path.read_bytes() == payload, f"Stale projection: {path.name}")


def asset(ref):
    if isinstance(ref, dict):
        ref = ref.get("ObjectPath") or ref["AssetPathName"]
    key = ref.partition(".")[0].removeprefix("NZM/Content/").removeprefix("/Game/")
    require(all(key.split("/")) and "\\" not in key and ":" not in key and key != "None", ref)
    return key


@cache
def objects(key):
    return read(CONTENT / (key + ".json"))


def table(name):
    return objects("DataTables/" + name)[0]["Rows"]


def default(items):
    cdo, = (obj for obj in items if obj["Name"].startswith("Default__"))
    return cdo["Properties"]


def parent(path):
    cls, = (obj for obj in objects(path) if obj["Type"] == "BlueprintGeneratedClass")
    return asset(cls["SuperStruct"])


def actor_path(preset, supplement):
    """The live export can lack this one preset. The companion capture follows its actual class."""
    path = CONTENT / (preset + ".json")
    if not path.is_file():
        require(preset == DEATH_PRESET, f"Missing spawn preset: {preset}")
        actor = asset(supplement["deathRayActor"])
        require(actor.startswith(ZQ) and actor == supplement["deathRayActor"], actor)
        return actor
    actor = asset(objects(preset)[0]["Properties"]["AISpawnProperty"]["AICharacterClass"])
    if preset == DEATH_PRESET:
        require(actor == supplement["deathRayActor"], "Refresh the Death Ray preset capture")
    return actor


def uniform(values):
    require(len(values) == 4 and all(v == values[0] for v in values), f"Expected a constant: {values}")
    return values[0]


def passive_skills(actor):
    component, = [o["Properties"] for o in objects(actor) if o["Type"] == "NZAIPassiveSkillComponent"]
    paths = {asset(ref) for ref in component["PassiveSkillList"]}
    for config in default(objects(actor))["TowerConfigs"][:len(LEVELS)]:
        require(all(asset(ref) in paths for ref in config["PassiveSkillList"]),
                f"Review level-specific skill: {actor}")
    return paths


def tower_actors(supplement):
    params = table(TD + "TrapParamTable")
    lookup = table(TD + "IDToParamKeyTable")
    rows = {v["TowerId"]: v["RowName"] for v in lookup.values()}
    require(len(rows) == len(lookup) and set(rows) == set(range(1, 30)), "Review normal TD roster")
    require(set(rows.values()) == {k for k in params if k.startswith("TD_")}, "Unmapped trap")
    keys = set()
    for number, key in sorted(rows.items()):
        param = params[key]
        preset = asset(param["TrapSpawnPresetData"])
        require(preset.startswith(ZQ + "EnemyPreset/Tower_"), key)
        actor = actor_path(preset, supplement)
        cdo = default(objects(actor))
        # TrapStorm inherits the LaserStorm parameter name, but its preset and TowerKey are distinct.
        tower = cdo["TowerKey"]
        inherited = number == 17 and tower == "TD_TrapStorm" and cdo["TrapParamKey"] == "TD_LaserStorm_110"
        require(inherited or cdo["TrapParamKey"].lower() == key.lower(), actor)
        require(tower not in keys and tower.startswith("TD_"), tower)
        keys.add(tower)
        yield number, key, param, preset, actor, cdo


def montage(actor, tag):
    folder = (CONTENT / actor).parent
    proxy, = folder.glob("BP_AnimProxy*_Data.json")
    animations = read(proxy)[0]["Properties"]["SkillAnims"]
    path, = [asset(row["SkillAnim"]) for row in animations if tag in row["AnimTags"]]
    return path
