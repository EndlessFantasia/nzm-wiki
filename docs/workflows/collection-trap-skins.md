# 陷阱涂装图鉴

在仓库根目录运行，需要 Python 3.10+、支持 WebP 的 Pillow 和正式服 `refs/Exports/NZM/Content`。生成器只读游戏导表和已有陷阱页面、原皮图标。站点只消费生成的 JSON 和图片。

```powershell
python -B scripts/collections/trap-skins.py --write
python -B scripts/collections/trap-skins.py
pnpm exec tsx --test scripts/collections/trap-skins.test.ts
```

默认执行只读复查，逐字节核对 JSON，并将每张 WebP 解码后与 NormalIcon 原图逐像素比较 RGBA。写入模式只更新 `data/collections/trap-skins.json` 和 `public/webp/collections/trap-skins/<406 ID>.webp`。多余图片会报错，需人工查明原因。专项测试只读仓库文件，可在没有 refs 的环境运行。

## 界面标签约定

位置筛选沿用陷阱图鉴的 `data/traps/<短名>.mdx` 中的 `position`。默认先按涂装品质，再按地面、墙壁、天花板和陷阱名称排序。「按系列」只在同品质内分组。

`tags` 是有序数组，生成和展示时均保留顺序。

- `tags[0]` 必填，固定为 `TowerSkinTable.Description` 核实的正式系列名。
- `tags.slice(1)` 只放 `TagInfo.TagUI === "Collaboration"` 的联动标签，按 `CommonTagIDs` 原顺序去重。无联动时仅保留系列名，不追加空字符串、品质或编辑分类。

例如狂风陷阱-深空探索为 `["深空探索"]`，战防炮-离子密藏为 `["离子密藏", "无主之地联动"]`。

## 身份和获取依据

1. 从 `Tower/TDTowerSkinItemTable` 取非零且可选的 `TowerSkinItemID`。按该 406 ID 查 `System/Items/CommonItemDataTable`，要求已打包、类型为 4/6/1、非局内物品。排除占位、测试、绑定和 `TimelimitedItemTable` 中的时限副本。例如同名的减速陷阱-薛定谔只保留永久物品 `40601000001`，排除 1800 秒版本 `40601009001`。
2. 按 `BelongedTowerID` 查 `LuaDataTable/TDTowerTechDataTable`。由 `TowerSkinListId` 回到 `Tower/TowerSkinListTable`，核对默认行所属陷阱和已列出的皮肤槽位。用科技表的 `ToweItemId`（原字段拼写）取基础 403 物品，再核对 CommonItem 和 `CollectionSystem/CollectionTable` 的 501 分类。涂装若在收藏表中，分类必须为 502。不要用进阶分支 ID 或名称代替物品 ID。
3. 用 `TowerDefense/TowerDefenseIDToParamKeyTable.RowName` 对照科技表 `TowerCostInGame`、局内 `TowerDefenseInGameSkinConfigTable.TrapParamKey` 和 `TowerDefenseTrapParamTable.FriendlyName`。检查实装蓝图路径与同一游戏内 ID 的 `Tower/TowerSkinTable` 模型记录。电击陷阱-冲刺工匠的模型行 `190001.SkinName` 误指减速，局内配置与科技表均为 `TD_Electric_190`，故归电击。短名由已确认的原皮名称映射到真实 MDX 文件，原图复用 `/webp/icons/traps/<短名>.webp`。
4. 获取途径取 CommonItem 的 `Access`，缺失时仅按同一物品 ID 回查 `SeasonTables/SeasonSettleRewardShowTable`。S4 结算奖励行 31、32 支持自修复磁暴塔和小型弹板的安全通道涂装。CommonItem 中的活动或赛季渠道只说明曾配置过该途径，不保证当前仍可获取。商业展示窗口按 `CommercialTimeTable` 核对，复查日固定为 2026-12-28，刷新导表时同步复核脚本中的 `AS_OF`。展示窗口与物品使用期限分别判定。
5. 显示名、描述和品质用 CommonItem、`ItemQualityTable`，要求模型备注、品质和图标吻合。系列取模型表 `Description` 的明确涂装名，去除零宽空格和末尾的「-涂装」，再与物品名交叉校验。联动标签取 `CommonTagIDs → TagInfo.TagDesc`。本批没有仅按共同后缀归纳的编辑分类。收藏表有 7 条旧名称，涉及离子密藏、暗星、星宇奇航、腥荭余烬，按 ID 核验并保留物品与模型表一致的名称。

## 正式服核验结果

85 条非默认皮肤记录中，22 条不可选。岗哨机枪-深空探索虽可选，但没有可核实的获取途径，暂缓收录。其余 62 款覆盖 27 个站内陷阱和 26 个系列。56 款有 502 收藏记录，40 款列在编号槽位。旧表缺行时仍要求选中同一原皮、模型与局内参数吻合且有获取依据。天网-冰雪、两款街头涂鸦、火焰发射器-深空探索和两款安全通道没有 502 记录，其中前四款的获取依据只具体到「参与活动获得」。

| 涂装物品 ID | 现名 | 站内短名 | 基础物品 ID |
| --- | --- | --- | --- |
| 40601000031 | 防空导弹-蔷薇 | 防空导弹 | 40305080042 |
| 40601000043 | 狂风陷阱-深空探索 | 狂风 | 40305080028 |
| 40601000044 | 歼灭者-深空探索 | 歼灭者 | 40305080023 |
| 40601000058 | 修理站-星海 | 修理站 | 40305080038 |

这四款与 [地图掉落](collection-drops.md) 的 406 ID、名称、品质、获取途径和图像一致。原皮掉落反查只用 `trapItemId`，例如歼灭者对应 `40305080023`，不要关联同名武器挂饰。死亡光线只有基础物品，未找到符合条件的涂装和站内 MDX。
