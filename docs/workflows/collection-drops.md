# 正式服地图收藏掉落

在仓库根目录使用 Python 3.10+ 和 Pillow（需支持 WebP）。生成器只读正式服 `refs/Exports/NZM/Content` 和站内首领阶段映射。页面和测试可直接使用已生成文件。

```powershell
python scripts/collections/drops.py --write
python scripts/collections/drops.py
pnpm exec tsx --test scripts/collections/drops.test.ts
```

默认命令按字节检查 JSON，并逐张比对 WebP 与原始 NormalIcon 的尺寸、RGBA 像素。写入时保留原尺寸和透明度。测试检查多余图片，生成器不会自动删除文件。

## 页面字段

`data/collections/drops.json` 为物品数组，主键 `id` 是实际奖励的 CommonItemID 字符串。按同一条 `sources[]` 记录的 `map`、`difficulty`、`boss` 联合查询。空字符串表示缺证，不能解读为适用所有难度或所有首领。相同地图和难度可能有多个独立结算，如精绝古城困难的渡鸦剑。

- `sources[].historical?: boolean` 仅对历史入口写入 `true`，在役来源排在前面。筛选在役时逐来源排除历史记录，不能整件物品剔除。比如轮椅同时有原版大都会和大都会×灵笼记录。
- 角色用角色的 CommonItemID 关联。武器涂装可匹配 `drop.id === skin.itemId` 或 `drop.id === skin.visualItemId`。后者来自 `WeaponSkinConnect.WeaponVisualSkinID`，阳燧巡天为 `20801030039`，光轨边境为 `20801160020`。按真实掉落 ID 读取 `access`。不要将同系列的原皮、挂饰或同名陷阱一起关联。
- [陷阱涂装](collection-trap-skins.md)用 `TowerSkinItemID` 对应奖励物品，链接到 `/traps/skins?item=<物品 ID>`。陷阱本体单独按物品 ID 关联对应详情。武器挂饰「歼灭者」与同名塔防陷阱分开处理。
- `access` 包括结算包、首通提示和 CommonItem 的其他获取途径。地图查询只用 `sources`。物品描述缺失时取 `NarrativeDesc`，品质来自 `CommonItemDataTable.Quality → ItemQualityTable`，不从奖励包名称推断。

## 取证与排除

1. 猎场以 `HunterModeinfoTable.dungeonid_list` 为当前入口。对已移出的猎场入口，要求同地图 ID 与名称有 `is_history_open` 记录，且入口奖励有对应的普通结算请求和预览。普通、困难的该标记常为假，只有同图历史与结算同时成立时才补录。当前历史范围包括原版大都会、销金之城，以及丛林魅影、精绝古城、昆仑神宫的超限。帅杰克角色 `10001000052` 出现在 `301009008/301009012/301009016/309005004`。该阶段有多个首领，故留空。
2. 塔防、欢乐防线、生存战、原点猎场、时空追猎按各自选图表取入口，灯塔保卫战和挑战副本取有开放记录的可见入口。塔防挑战按 `TDChallengeDropUpShowTable` 核对各档奖励。蔷薇庄园、失落游轮、银河战舰的自由挑战沿用了空间站奖励 ID，缺少独立证据，跳过这三个自由挑战入口。
3. 查 `NewEntranceInfoTable.reward_id / first_reward_id`、猎场 `RewardRequestInfoTable` 的普通结算和 `DropIDTable.DropPreviewInfo`。可展示的枪械、陷阱与收藏卡包通过 `TreasureBoxRuleTable.AwardID` 回查一层，卡牌还要匹配同地图的 `SeasonCollectionGroupConfig.CollectionCard`。收录收藏卡不表示其旧赛季效果仍生效。预览中的数量不换算成概率。
4. 猎场按副本与奖励 ID 找结算序号，对应 `quest_id → HunterIntraquestTable.OrderID → MonsterPlanID → HunterIntraMonsterTable`。与该难度 `DungeonMonsterTipsTable.boss_ids` 取交集，多阶段只用同地图 `data/enemies/lc/boss/health-sources.json` 中已有的阶段映射展开。塔防要求同副本同奖励的 `TowerDefenseRewardTable.bIsKillBoss`。仅唯一首领名称写入，隐藏区域另留空。这里的 Boss 指结算阶段首领，不能推断个人击杀专属掉率。
5. 201 物品先查 `WeaponSkinConnect.WeaponVisualSkinType`，非零归武器涂装，缺行须由 `CollectionTable` 的武器或近战武器分类确认。208 外观须命中非原皮的视觉 ID；挂饰另分。仅有获取文案的物品（如圣骑传说、恒星终章）不建立来源。排除局内道具、限时物品、随机插件、资源与通用货币。

入口与奖励是当前正式服导表中的静态证据，不能保证实时轮换、服务器开关或实际掉率。换季后需复核历史入口、自由挑战冲突及抽取包变化。
