"""Project the reviewed live TD technology tree, without importing description values."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / 'refs/Exports/NZM/Content'
OUTPUT = ROOT / 'data/tower-defense/technology.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def rows(table):
    return read(CONTENT / 'DataTables' / (table + '.json'))[0]['Rows']


def defaults(path):
    return next(obj['Properties'] for obj in read(CONTENT / (path + '.json'))
                if obj['Name'].startswith('Default__'))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def project():
    points = rows('Tower/TDTechPointTable')
    runtime = rows('TowerDefense/TowerDefenseTechInGameTable')
    costs = rows('LuaDataTable/GlobalConsumptionTable')
    mges = rows('MGE/GPModularGameplayEffectTable')
    buffs = rows('Buff/BuffConfigDatatableNew')
    params = rows('TowerDefense/TowerDefenseTrapParamTable')
    towers = {v['RowName']: v['TowerId'] for v in rows('TowerDefense/TowerDefenseIDToParamKeyTable').values()}
    modifiers = read(CONTENT / 'Attributes/AutoGenerate/numerical_modifier_config.json')[0]['Rows']
    lock = read(ROOT / 'data/num-modifier-lock.json')['rows']['lc']
    parent = defaults('Blueprints/Affixes/MGE/TowerDefense/BP_MGE_TechForTowerBase')
    placement = {'GROUND': '地面', 'WALL': '墙壁', 'CEILING': '天花板'}
    nodes, effects = [], {}

    def effect_data(key):
        row = mges[str(key)]
        path = row['MGEClass']['AssetPathName'].split('.')[0]
        require(row['MGEId'] == int(key) and path.startswith('/Game/Blueprints/Affixes/MGE/TowerDefense/'), path)
        return defaults(path.removeprefix('/Game/'))

    require(set(points) == set(runtime) and len(points) == 45, 'Review changed TD technology pool')
    for key, point in sorted(points.items()):
        tech = runtime[key]
        require(point['PointId'] == tech['PointId'] == int(key) and point['SeasonId'] == 4, key)
        require(all(tech[f'MGERowName{i}']['Id'] == 'None' for i in (1, 2, 3)), key)
        cost = costs[str(point['UnlockCostId'])]
        item, amount = cost['ItemConsumptionList'].split(':')
        require(item == '45210010003' and not cost['CurrencyConsumptionList'], key)
        icon = point['IconPath']['AssetPathName'].split('/')[-1].split('.')[0]
        icon_id = ('atlas-' if icon.startswith('T_TowerDefenseTechnology_') else '') + icon.split('_')[-1]
        mge = tech['MGERowName']['Id']
        nodes.append(dict(id=int(key), branch=point['BranchId'], step=point['LineId'],
                          size=point['PointSize'], name=point['PointName']['SourceString'],
                          previous=point['PrePoint'], minimum=point['TotalPointNum'], cost=int(amount),
                          icon=icon_id, effect=mge))
        if mge == 'None':
            require(tech['TechEffectType'] == 'ModifyTrapCost' and tech['TechEffectValue5'] == '-50', key)
            effects[mge] = {'flat': int(tech['TechEffectValue5'])}
            continue
        require(not tech['TechEffectType'], key)
        if mge in effects:
            continue
        data = effect_data(mge)
        result = {}
        if 'ModifierIDForTower' in data:
            place = data.get('TargetPlaceType', parent['TargetPlaceType']).split('::')[-1]
            if place != 'NoneType':
                result['position'] = placement[place]
            keys = list(data.get('TargetTrapParamKeyList', []))
            if data.get('TargetTrapParamKey', 'None') != 'None':
                keys.append(data['TargetTrapParamKey'])
            if keys:
                require(all(k in params and k.startswith('TD_') for k in keys), keys)
                result['targets'] = [towers[k] for k in keys]
            if data.get('TargetGridNum'):
                result['cells'] = data['TargetGridNum']
        ids = data.get('ModifierIDForTower', data.get('ModifierID', []))
        children = [x['Id'] for x in data.get('MGERowsForTower', [])]
        if children:
            require(len(children) == 1 and not ids, mge)
            child = effect_data(children[0])
            result['child'] = int(children[0])
            if mge == '1505990012':
                require(child['BuffName'] == 'TrapStinger' and child['NewBuffName'] == 'TrapStinger_Talent', mge)
                result['flat'] = buffs[child['NewBuffName']]['StackLimitCount']
            elif mge == '1505501058':
                require(child['BuffName'] == 'TrapSlowDownBranch', mge)
                buff = buffs[child['BuffName']]
                ids = buff['GPModifyIDs']
                result['duration'] = buff['Duration']
            elif mge == '1505501059':
                result.update(affix=data['AffixID'], affixCells=data['AffixTargetGridNum'],
                              buffs=child['CheckBuffList'], tag=child['CheckTag']['TagName'])
                ids = [child['ModifierID']]
            else:
                raise ValueError(f'Unreviewed child effect {mge}')
        if ids:
            names = [f'{n}_1_0' for n in ids]
            for n, name in zip(ids, names):
                raw = modifiers[name]
                require(raw['ID'] == n and raw['Level'] == 1 and raw == lock[name]['raw'], name)
            result['rows'] = names
        require(ids or 'flat' in result, mge)
        effects[mge] = result

    # Prices come from the trap parameter rows. The three upgrade fees are common to
    # every normal tower in this season, independent of the construction cost.
    upgrades = set()
    for name, trap in params.items():
        if name.startswith('TD_'):
            require(all(len(s['PossibleBranches']) == 1 for s in trap['TrapUpgrades']), name)
            upgrades.add(tuple(s['PossibleBranches'][0]['UpgradeCoinCost'] for s in trap['TrapUpgrades']))
    require(len(upgrades) == 1 and len(next(iter(upgrades))) == 3, upgrades)
    return dict(season=4, upgrades=next(iter(upgrades)), nodes=nodes, effects=effects)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    options = parser.parse_args()
    tree = project()
    encoded = (json.dumps(tree, ensure_ascii=False, indent=2) + '\n').encode()
    if options.write:
        OUTPUT.parent.mkdir(exist_ok=True, parents=True)
        OUTPUT.write_bytes(encoded)
    require(OUTPUT.read_bytes() == encoded, 'TD technology snapshot is stale')
    print(f"{len(tree['nodes'])} nodes, {len(tree['effects'])} effects verified against live tables and Lock.")
