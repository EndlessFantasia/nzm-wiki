"""Read-only cross-check of the reviewed TD identities and 陷阱数据 worksheet."""
import argparse
import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
TABLES = ROOT / "refs/Exports/NZM/Content/DataTables/TowerDefense"
# In TowerId order. Each entry maps the worksheet columns, not the values.
COLUMNS = {
    "减速": "R:slow", "地刺": "V:damage W:interval",
    "火墙": "D:combined F:damage H:fire I:cooldown",
    "聚能炮": "AD:damage AE:cooldown", "修理站": "F:hp G:rate",
    "岗哨机枪": "H:hp I:burst J:interval", "防空导弹": "H:hp I:hits J:interval",
    "自修复磁暴塔": "B:hp C:damage D:interval E:repair",
    "破坏者": "K:hp L:total M:interval", "高能激光": "B:scan C:cooldown",
    "激光发射器": "AF:hits AG:cooldown", "诱捕": "AB:hp AC:damage",
    "小型弹板": "AC:damage AD:interval", "巨型弹板": "AA:damage AB:interval",
    "天启": "Q:hp R:damage S:interval", "天网": "J:damage K:interval L:pair M:quad N:cooldown",
    "狂风": "O:hits P:duration Q:interval", "电击": "T:slow U:damage",
    "毒刺": "X:damage Y:dot Z:interval", "歼灭者": "N:hp O:total P:interval",
    "战防炮": "T:hp V:burst W:interval X:salvo Y:charge", "暴风之眼": "K:damage L:cooldown",
    "智能枪塔": "Z:hp AA:multiplier", "浮游雷": "B:damage C:interval",
    "激光箭": "AE:damage AF:interval", "火焰炮台": "D:hp E:hits F:dot G:cooldown",
    "泡泡陷阱": "P:damage Q:interval", "净水大炮": "M:hp N:damage O:interval",
}


def rows(name):
    return json.loads((TABLES / (name + ".json")).read_text(encoding="utf-8-sig"))[0]["Rows"]


def check(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label}: site={actual!r}, source={expected!r}")


def identities(evidence):
    ids = {v["TowerId"]: v["RowName"] for v in rows("TowerDefenseIDToParamKeyTable").values()}
    params = rows("TowerDefenseTrapParamTable")
    positions = {"GROUND": "地面", "WALL": "墙壁", "CEILING": "天花板"}
    conflicts = {}
    for tower_id, name in enumerate(COLUMNS, 1):
        path = ROOT / "data/traps" / (name + ".mdx")
        page = yaml.safe_load(path.read_text(encoding="utf-8").split("---", 2)[1])
        profile = page["profile"]
        param = params[ids[tower_id]]
        check(name, page["title"], name)
        check(name + " TowerId", profile["tower"], tower_id)
        check(name + " position", page["position"], positions[param["PlaceTypeRestrict"].split("::")[-1]])
        side = param["ConfigGridNum"]
        check(name + " area", page["area"], f"{side}x{side}")
        check(name + " limit", profile.get("limit", 0), param["PlaceLimitCount"])
        has_sheet_hp = ":hp" in COLUMNS[name]
        check(name + " HP source", profile.get("hpSource"), None if has_sheet_hp else "配置")
        if evidence is not None:
            actor = evidence[ids[tower_id]]
            check(name + " preset", actor["towerIds"], [tower_id])
            for i in range(4):
                key = f"{actor['towerKey']}_{i + 1}01"
                hp = profile["hp"]
                check(name + " " + key, hp[i] if isinstance(hp, list) else hp, actor["levels"][key]["MaxHealth"])
        if page["price"] != param["CoinCost"]:
            conflicts[name] = (page["price"], param["CoinCost"])
        yield page
    # Explicitly reviewed worksheet overrides. A changed discrepancy needs review.
    check("price differences", conflicts, {"地刺": (400, 600), "毒刺": (400, 600), "泡泡陷阱": (400, 500)})


def as_cell(profile, index, field):
    def at(v):
        return v[index] if isinstance(v, list) else v

    model = {k: at(v) for k, v in profile["model"].items()}
    if field == "hp":
        return at(profile["hp"])
    if field == "rate":
        return f"{model['rate']}/S"
    if field == "repair":
        return f"{at(profile['hp']) * model['heal'] / model['tick']:g}/S"
    if field == "scan":
        return f"{model['beams']}*{model['damage']}*{model['hits']}"
    if field == "hits":
        return f"{model['damage']}*{model['hits']}"
    if field == "total":
        return model["damage"] * model["hits"]
    if field == "salvo":
        return f"{model['missile']}*{model['count']}"
    if field == "burst":
        return f"{model['damage']}*{1 / model['interval']:g}"
    if field == "combined":
        return model["damage"] + model["tick"]
    if field == "fire":
        # Two standalone burn ticks in addition to the two combined numbers.
        return f"{model['tick']}*{model['ticks'] - 2}"
    if field == "dot":
        return f"{model['tick']}*{model['ticks']}"
    if field in ("pair", "quad"):
        return model["damage"] * model[field]
    return model[field]


def check_sheet(pages, path):
    from openpyxl import load_workbook

    book = load_workbook(path, read_only=True, data_only=False)
    try:
        sheet = book["陷阱数据"]
        cells = {c.coordinate: c.value for row in sheet.iter_rows(max_row=24, max_col=33)
                 for c in row if c.value is not None}
    finally:
        book.close()
    checked = set()

    def compare(cell, actual, expected):
        check(f"{name} {cell}", actual, expected)
        checked.add(cell)

    for page in pages:
        name = page["title"]
        profile = page["profile"]
        first, start = re.match(r"([A-Z]+)([0-9]+):", profile["source"]).groups()
        start = int(start)
        title = first + str(start)
        compare(title, page["price"], int(cells[title].split("/")[1]))
        reach = first + str(start + 6)
        if reach in cells:
            compare(reach, page.get("range"), float(cells[reach].removesuffix("格")))
        for i in range(4):
            for part in COLUMNS[name].split():
                column, key = part.split(":")
                cell = column + str(start + 2 + i)
                value = cells[cell]
                # The source contains these two literal typos.
                if cell == "P3" and value == "w":
                    value = None
                if cell == "AA3" and value == "85%%":
                    value = 0.85
                compare(cell, as_cell(profile, i, key), value)
    check("reviewed cells", len(checked), 348)
    print(f"{len(checked)} cells checked in 陷阱数据 ({len(pages) * 4} level rows).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", type=Path, help="Local 未来测评.xlsx (read only)")
    parser.add_argument("--audit", type=Path, help="JSON output of scripts/audit-trap-sources.py")
    args = parser.parse_args()
    evidence = None
    if args.audit:
        evidence = {r["paramKey"]: r for r in json.loads(args.audit.read_text(encoding="utf-8-sig"))}
    catalog = list(identities(evidence))
    print(f"{len(catalog)} tower identities, placements, sizes, limits and price differences verified.")
    if evidence is not None:
        print(f"{len(catalog) * 4} MaxHealth rows checked through the spawn presets and TowerKeys.")
    if args.workbook:
        check_sheet(catalog, args.workbook)
