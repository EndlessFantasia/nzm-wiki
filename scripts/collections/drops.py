"""Generate the public drop catalog from the local live-server export."""

import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "refs/Exports/NZM/Content"
OUTPUT = ROOT / "data/collections/drops.json"
ICONS = ROOT / "public/webp/collections/drops"


def rows(path):
    source = CONTENT / "DataTables" / (path + ".json")
    return json.loads(source.read_text(encoding="utf-8-sig"))[0]["Rows"]


def text(field):
    return (field.get("LocalizedString") or field.get("SourceString") or "").strip()


def entrance_rewards(entrances, settlements):
    """Use map selection lists. Open entrance rows alone also include test and retired maps."""
    selected = set()
    for mode in rows("LuaDataTable/HunterModeinfoTable").values():
        selected.update(mode["dungeonid_list"].split(";"))
    # Only the higher difficulties set is_history_open. Require the same map identity
    # and an actual settlement request for the retired lower difficulties as well.
    history_maps = {(a["map_id"], text(a["map_name"])) for a in entrances.values()
                    if text(a["mode_type"]) == "僵尸猎场" and a["is_history_open"]}
    historical = set()
    for key, entry in entrances.items():
        if key in selected or text(entry["mode_type"]) != "僵尸猎场":
            continue
        if (entry["map_id"], text(entry["map_name"])) not in history_maps:
            continue
        if entry["reward_id"] not in settlements[key]:
            continue
        if entry["is_history_open"] or text(entry["dungeon_difficulty_des"]) in {"普通", "困难"}:
            historical.add(key)
    for mode in rows("LuaDataTable/ExcessiveHunterModeinfo").values():
        selected.update(pair.split(":")[0] for pair in mode["dungeonid_list"].split(";"))
    for mode in rows("TimeTravelHunt/STH_MapSelectTable").values():
        if not mode["MapBlock"]:
            selected.update(mode["DungeonList"].split(";"))
    for table, field in [("HappyDefenseMapTable", "JTDDungeonId"), ("SurvivalMapTable", "SurvivalDungeonId")]:
        for mode in rows("LuaDataTable/" + table).values():
            # The array export can contain only the first ID.
            selected.update(mode[field]["SourceString"].split("|"))
    for key, entry in entrances.items():
        if text(entry["mode_type"]) in {"灯塔保卫战", "挑战副本"} and entry["is_history_open"]:
            selected.add(key)

    overrides = {}
    challenges = rows("LuaDataTable/TDChallengeDropUpShowTable")
    for mode in rows("LuaDataTable/TDMapListTable").values():
        if mode["Shield"] or "训练" in text(mode["Description"]):
            continue
        selected.update(mode["DiffDungeonId"].split("|"))
        challenge = mode["ChallengeDungeonId"]
        if not challenge:
            continue
        selected.add(challenge)
        rewards = {level["RewardChangeId"] for level in challenges[challenge]["RewardChangeId"]}
        overrides[challenge] = sorted(rewards)
        # Some free-challenge entrances reuse Space Station's reward on unrelated maps.
        free = mode["FreeChallengeDungeonId"]
        if free and entrances[free]["reward_id"] in rewards:
            selected.add(free)

    for key in sorted(selected | historical):
        entry = entrances[key]
        if not entry["is_open"] or entry["is_hidden"] or not entry["is_cook"]:
            continue
        rewards = set(overrides.get(key, [entry["reward_id"]]))
        rewards.update(settlements[key])
        for reward in sorted(rewards):
            if reward:
                yield entry, reward, False, key in historical
        if entry["first_reward_id"]:
            yield entry, entry["first_reward_id"], True, key in historical


def settlement_bosses(entrances, requests):
    """Identify the boss of the settlement stage, never infer one from an item's name."""
    tips = rows("System/Dungeon/DungeonMonsterTipsTable")
    monsters = rows("MonsterUniqueIDTable")
    plans = defaultdict(set)
    for monster in rows("HunterIntraMonsterTable").values():
        plans[monster["MonsterPlanID"]].add(str(monster["UniqueMonsterID"]))
    quests = defaultdict(list)
    for quest in rows("HunterIntraquestTable").values():
        quests[quest["DungeonID"], quest["OrderID"]].append(quest["MonsterPlanID"])
    stage_groups = json.loads((ROOT / "data/enemies/lc/boss/health-sources.json").read_text(encoding="utf-8"))

    def unique(entry, plan=None):
        ids = set(tips.get(entry["monster_tips_id"], {}).get("boss_ids", "").split("|")) - {""}
        if plan is not None:
            # The tips may show phase one while the reward is attached to phase two.
            for group in stage_groups.values():
                if group["map"] == text(entry["map_name"]):
                    stages = set(map(str, group["stages"]))
                    if stages & ids:
                        ids.update(stages)
            ids &= plans[plan]
        names = {monsters[key]["Name"].strip() for key in ids}
        return names.pop() if len(names) == 1 else ""

    matches = defaultdict(set)
    for request in requests:
        entry = entrances.get(str(request["DungeonId"]))
        if not entry or request["RewardSettlementId"] != 1:
            continue
        if text(entry["mode_type"]) != "僵尸猎场":
            continue
        candidates = quests[entry["quest_id"], request["OrderId"]]
        boss = unique(entry, candidates[0]) if len(candidates) == 1 else ""
        matches[entry["dungeon_id"], request["RewardId"]].add(boss)
    for step in rows("TowerDefense/TowerDefenseRewardTable").values():
        entry = entrances[str(step["DungeonID"])]
        boss = unique(entry) if step["bIsKillBoss"] else ""
        matches[step["DungeonID"], step["RewardID"]].add(boss)
    return {key: next(iter(names)) for key, names in matches.items() if len(names) == 1}


def category(item, collections, cards, weapons, visuals):
    kind = item["MainType"], item["MidType"]
    key = str(item["ItemID"])
    if kind == (2, 1):
        if key in weapons:
            return "武器涂装" if weapons[key]["WeaponVisualSkinType"] else "武器"
        if collections.get(key) in {101, 201}:
            return "武器"
        raise ValueError(f"Unclassified weapon {key}")
    if kind == (2, 8):
        if item["SubType"] == 1 and key in visuals:
            return "武器涂装"
        if item["SubType"] == 2:
            return "武器挂饰"
    if collections.get(key) == 501:
        return "陷阱"
    if key in cards:
        return "收藏卡牌"
    return {
        (1, 0): "角色", (1, 99): "角色饰品",
        (2, 3): "武器配件", (4, 6): "陷阱涂装",
    }.get(kind)


def catalog():
    entrances = rows("System/Dungeon/NewEntranceInfoTable")
    requests = [r for r in rows("RewardRequestInfoTable").values()
                if r["RewardSettlementId"] == 1 and r["ExtraDropType"] == "ERewardExtraDropType::None"]
    bosses = settlement_bosses(entrances, requests)
    drops = rows("LuaDataTable/DropIDTable")
    settlements = defaultdict(set)
    for request in requests:
        key = str(request["DungeonId"])
        if key in entrances and text(entrances[key]["mode_type"]) == "僵尸猎场":
            if drops.get(str(request["RewardId"]), {}).get("DropPreviewInfo", {}).get("Values"):
                settlements[key].add(request["RewardId"])
    boxes = rows("TreasureBoxRuleTable")
    items = rows("System/Items/CommonItemDataTable")
    qualities = rows("LuaDataTable/ItemQualityTable")
    temporary = rows("LuaDataTable/TimelimitedItemTable")
    collections = {str(r["ItemId"]): r["CollectionSubTypeId"]
                   for r in rows("CollectionSystem/CollectionTable").values()}
    weapons = rows("LuaDataTable/WeaponSkinConnect")
    visuals = {str(w["WeaponVisualSkinID"]) for w in weapons.values() if w["WeaponVisualSkinType"]}
    cards = rows("SeasonOrnament/SeasonalCollectionCardConfig")
    groups = {str(r["MapID"]): set(r["CollectionCard"].split(";"))
              for r in rows("SeasonOrnament/SeasonCollectionGroupConfig").values() if r["MapID"]}

    def preview(reward):
        row = drops[str(reward)]
        if row["DropTimeReplacementGroupID"]:
            raise ValueError(f"Review time-dependent reward {reward}")
        return {str(pair["Values"][0]) for pair in row["DropPreviewInfo"]["Values"]}

    sources = defaultdict(set)
    access = defaultdict(set)
    categories = {}
    for entry, reward, first, historical in entrance_rewards(entrances, settlements):
        location = text(entry["map_name"]).replace("大都会x灵笼", "大都会×灵笼")
        difficulty = text(entry["dungeon_difficulty_des"])
        boss = bosses.get((entry["dungeon_id"], reward), "") if not first else ""
        for parent in preview(reward):
            box = boxes.get(parent)
            pool = text(items[parent]["Name"])
            if box:
                if not box["DisPlaySubItem"] or pool == "随机插件":
                    continue
                children = preview(box["AwardID"])
            else:
                children = [parent]
            for key in children:
                item = items[key]
                kind = category(item, collections, cards, weapons, visuals)
                if not kind or key in temporary or item["DSInnerItem"] or not item["bIsCook"]:
                    continue
                if kind == "收藏卡牌" and key not in groups.get(str(entry["map_id"]), set()):
                    raise ValueError(f"Card {key} not in collection for {location}")
                if not location or not key.isdecimal() or str(item["ItemID"]) != key:
                    raise ValueError(f"Invalid source {key} in {entry['dungeon_id']}")
                # A hidden-area item in the map preview is not evidence of a boss drop.
                stage = "" if "隐藏区域" in text(item["Access"]) else boss
                categories[key] = kind
                sources[key].add((location, difficulty, stage, historical))
                if box:
                    access[key].add(f"结算奖励「{pool}」随机获得")
                if first:
                    access[key].add("首次通关奖励")

    levels = "预备 普通 困难 英雄 炼狱 折磨 超限 挑战 自由挑战".split()

    def order(source):
        location, difficulty, boss, historical = source
        return historical, location, levels.index(difficulty) if difficulty in levels else len(levels), difficulty, boss

    for key in sorted(sources):
        item = items[key]
        paths = [v.strip() for v in text(item["Access"]).split("|") if v.strip()]
        yield {
            "id": key,
            "name": text(item["Name"]),
            "rarity": text(qualities[str(item["Quality"])]["QualityName"]),
            "image": f"/webp/collections/drops/{key}.webp",
            "access": list(dict.fromkeys(sorted(access[key]) + paths)) or ["地图结算奖励"],
            "description": text(item["Description"]) or text(item["NarrativeDesc"]),
            "category": categories[key],
            "sources": [{"map": m, "boss": b, "difficulty": d, **({"historical": True} if old else {})}
                        for m, d, b, old in sorted(sources[key], key=order)],
        }, item["IconPath"]["NormalIcon"]["AssetPathName"]


def icon_path(asset):
    if not asset.startswith("/Game/UI/") or ".." in asset:
        raise ValueError(f"Invalid NormalIcon {asset}")
    return CONTENT / (asset.split(".")[0].removeprefix("/Game/") + ".png")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Write JSON and WebP. Default checks only.")
    args = parser.parse_args()
    records = list(catalog())
    data = [row for row, _ in records]
    if not data:
        raise ValueError("No drops")
    if args.write:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        ICONS.mkdir(parents=True, exist_ok=True)
    for row, asset in records:
        if not row["rarity"] or not row["name"] or re.search("占位|测试|绑定", row["name"]):
            raise ValueError(f"Review item {row['id']}")
        dest = ICONS / (row["id"] + ".webp")
        with Image.open(icon_path(asset)) as original:
            rgba = original.convert("RGBA")
        if not rgba.getbbox():
            raise ValueError(f"Empty icon {dest.name}")
        if dest.exists():
            with Image.open(dest) as webp:
                if webp.format == "WEBP" and webp.size == rgba.size and webp.convert("RGBA").tobytes() == rgba.tobytes():
                    continue
        if not args.write:
            raise ValueError(f"Missing or changed icon {dest.name}")
        rgba.save(dest, "WEBP", lossless=True, exact=True)
        with Image.open(dest) as webp:
            if webp.convert("RGBA").tobytes() != rgba.tobytes():
                raise ValueError(f"WebP conversion changed pixels for {dest.name}")
    expected = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode()
    if args.write:
        OUTPUT.write_bytes(expected)
    if OUTPUT.read_bytes() != expected:
        raise ValueError("Stale drops.json")
    sources = [s for item in data for s in item["sources"]]
    print(len(data), "items,", len(sources), "sources,", len({s["map"] for s in sources}), "maps,",
          len({s["boss"] for s in sources if s["boss"]}), "bosses")
    print(Counter(item["category"] for item in data))


if __name__ == "__main__":
    main()
