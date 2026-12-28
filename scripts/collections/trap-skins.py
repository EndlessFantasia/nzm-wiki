"""Build or verify trap cosmetics from the live-server tables and NormalIcon PNGs."""

import argparse
import json
import re
from collections import Counter
from datetime import datetime
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "refs/Exports/NZM/Content"
OUTPUT = ROOT / "data/collections/trap-skins.json"
ICONS = ROOT / "public/webp/collections/trap-skins"
# Fixed reference date for reproducible CommercialTimeTable checks.
AS_OF = datetime(2026, 12, 28)
SLUGS = {
    "减速陷阱": "减速", "突刺陷阱": "地刺", "火焰发射器": "火墙", "诱捕陷阱": "诱捕",
    "小型弹板陷阱": "小型弹板", "巨型弹板陷阱": "巨型弹板", "狂风陷阱": "狂风",
    "电击陷阱": "电击", "毒刺陷阱": "毒刺",
}


def rows(table):
    path = CONTENT / "DataTables" / (table + ".json")
    return json.loads(path.read_text(encoding="utf-8-sig"))[0]["Rows"]


def text(field):
    return (field.get("LocalizedString") or field.get("SourceString") or "").replace("\u200b", "").strip()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def in_window(stamp, times):
    if not stamp:
        return True
    period = times[str(stamp)]
    fmt = "%Y/%m/%d %H:%M:%S"
    return datetime.strptime(period["StartTime"], fmt) <= AS_OF < datetime.strptime(period["EndTime"], fmt)


def catalog():
    skins = rows("Tower/TDTowerSkinItemTable")
    lists = rows("Tower/TowerSkinListTable")
    models = rows("Tower/TowerSkinTable")
    gameplay = rows("TowerDefense/TowerDefenseInGameSkinConfigTable")
    keys = rows("TowerDefense/TowerDefenseIDToParamKeyTable")
    params = rows("TowerDefense/TowerDefenseTrapParamTable")
    towers = rows("LuaDataTable/TDTowerTechDataTable")
    common = rows("System/Items/CommonItemDataTable")
    collections = {str(r["ItemId"]): r for r in rows("CollectionSystem/CollectionTable").values()}
    limited = rows("LuaDataTable/TimelimitedItemTable")
    times = rows("LuaDataTable/CommercialTimeTable")
    quality = rows("LuaDataTable/ItemQualityTable")
    tags = rows("TagInfo")
    rewards = {str(r["ItemID"]): r["SeasonID"] for r in rows("SeasonTables/SeasonSettleRewardShowTable").values()}
    # The numbered model slots are incomplete for later seasons. Verify every listed
    # pair, but always join through BelongedTowerID and the actual in-game parameter.
    slots = {}
    for group in lists.values():
        for field, item_id in group.items():
            if field.startswith("TowerModelItem") and item_id:
                model_id = group[field.replace("Item", "")]
                require(skins[str(model_id)]["TowerSkinItemID"] == item_id, f"Broken slot {item_id}")
                slots[str(item_id)] = group["TowerSkinListId"]

    stats = Counter()
    result = {}
    for game_id, skin in skins.items():
        key = str(skin["TowerSkinItemID"])
        if key == "0":
            continue
        if not skin["bUserSelectable"]:
            stats["not selectable"] += 1
            continue
        item = common[key]
        name = text(item["Name"])
        collection = collections.get(key, {})
        if key in limited or not item["bIsCook"] or item["DSInnerItem"] or re.search("占位|测试|绑定", name):
            stats["temporary or invalid"] += 1
            continue
        if not all(in_window(r.get("TimeStampID"), times) for r in (skin, collection)):
            stats["outside window"] += 1
            continue
        access = list(dict.fromkeys(v.strip() for v in text(item["Access"]).split("|") if v.strip()))
        if not access and key in rewards:
            access = [f"在【S{rewards[key]}赛季结算商店】可购买"]
            stats["season fallback"] += 1
        if not access:
            stats["no acquisition evidence"] += 1
            continue

        require(key not in result and key.startswith("406") and key == str(item["ItemID"]), key)
        require((item["MainType"], item["MidType"], item["SubType"]) == (4, 6, 1), key)
        require(not collection or collection["CollectionSubTypeId"] == 502, f"Wrong collection {key}")
        tower_id = str(skin["BelongedTowerID"])
        tower = towers[tower_id]
        group_id = tower["TowerSkinListId"]
        group = lists[str(group_id)]
        default = skins[str(group["RowNameDefault"])]
        require(default["TowerSkinItemID"] == 0 and default["BelongedTowerID"] == tower["TowerId"], key)
        require(key not in slots or slots[key] == group_id, f"Wrong skin group {key}")
        param = keys[tower_id]["RowName"]
        require(keys[tower_id]["TowerId"] == tower["TowerId"] == skin["BelongedTowerID"], key)
        require(param == tower["TowerCostInGame"] == gameplay[game_id]["TrapParamKey"], key)
        require(gameplay[game_id]["TowerSkinBP"]["AssetPathName"].startswith("/Game/"), key)
        require(game_id == str(skin["TowerSkinInGameID"]) == str(models[game_id]["TowerSkinId"]), key)

        # ToweItemId is spelled this way in the export. Never use Branch1ItemId.
        base_id = str(tower["ToweItemId"])
        base = common[base_id]
        require(base_id.startswith("403") and base_id == str(base["ItemID"]) and base["bIsCook"], key)
        require(base_id not in limited and collections[base_id]["CollectionSubTypeId"] == 501, key)
        base_name = text(tower["TowerName"])
        require(text(base["Name"]) == base_name, key)
        slug = SLUGS.get(base_name, base_name)
        require(text(params[param]["FriendlyName"]).removesuffix("陷阱") == base_name.removesuffix("陷阱"), key)
        require((ROOT / "data/traps" / (slug + ".mdx")).is_file(), f"Unknown trap {slug}")
        base_image = f"/webp/icons/traps/{slug}.webp"
        require((ROOT / "public" / base_image.lstrip("/")).is_file(), base_image)

        model = models[game_id]
        # 190001 has a stale SkinName. The in-game TrapParamKey and tower agree.
        stale_electric = (game_id, model["SkinName"], param) == ("190001", "TD_Decelerate_10", "TD_Electric_190")
        require(model["SkinName"] == param or stale_electric, key)
        require(text(model["Remark"]) == name and model["Quality"] == item["Quality"], key)
        series = text(model["Description"]).removesuffix("-涂装")
        require(series and name.endswith("-" + series), f"Check series {key}")
        collaborations = [tags[t]["TagDesc"] for t in item["CommonTagIDs"].split("|")
                          if t and tags[t]["TagUI"] == "Collaboration"]
        asset = item["IconPath"]["NormalIcon"]["AssetPathName"]
        require(asset == model["IconPath"]["NormalIcon"]["AssetPathName"], key)
        require(asset.startswith("/Game/UI/") and ".." not in asset, key)
        source = CONTENT / (asset.split(".")[0].removeprefix("/Game/") + ".png")
        require(source.is_file(), f"Missing NormalIcon {key}")

        row = {
            "id": key,
            "name": name,
            "trap": slug,
            "image": f"/webp/collections/trap-skins/{key}.webp",
            "baseImage": base_image,
            "rarity": text(quality[str(item["Quality"])]["QualityName"]),
            "tags": list(dict.fromkeys([series, *collaborations])),
            "access": access,
            "description": text(item["Description"]),
            "trapItemId": base_id,
        }
        if story := text(item["NarrativeDesc"]):
            row["story"] = story
        result[key] = row, source
        stats["in collection"] += bool(collection)
        stats["in model slots"] += key in slots
    print(dict(stats))
    return [result[k] for k in sorted(result)]


def verify_icon(source, target, write):
    with Image.open(source) as image:
        rgba = image.convert("RGBA")
    require(rgba.getbbox(), f"Blank icon {source.name}")

    def matches():
        with Image.open(target) as webp:
            return (webp.format == "WEBP" and webp.size == rgba.size
                    and webp.convert("RGBA").tobytes() == rgba.tobytes())

    if target.exists() and matches():
        return
    require(write, f"Missing or changed icon {target.name}")
    rgba.save(target, "WEBP", lossless=True, exact=True)
    require(matches(), f"WebP conversion changed pixels for {target.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Generate JSON and WebP. Default is read-only.")
    args = parser.parse_args()
    records = catalog()
    data = [row for row, _ in records]
    require(data, "Empty trap skin catalog")
    if args.write:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        ICONS.mkdir(parents=True, exist_ok=True)
    for row, source in records:
        verify_icon(source, ICONS / (row["id"] + ".webp"), args.write)
    expected = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if args.write:
        OUTPUT.write_bytes(expected)
    require(OUTPUT.read_bytes() == expected, "Stale trap-skins.json")
    stale = {f.stem for f in ICONS.glob("*.webp")} - {r["id"] for r in data}
    require(not stale, f"Review orphan icons: {sorted(stale)}")
    print(len(data), "skins,", len({r["trap"] for r in data}), "traps,", len({r["tags"][0] for r in data}), "series")


if __name__ == "__main__":
    main()
