# Boss 血量计算链路

> 状态：active

首领图鉴支持“英雄”、“炼狱”、“折磨”和“超限”四套血量。四者使用相同计算公式，但入口、任务计划和难度倍率必须按地图与难度分别发现，不能跨模式复用。

```text
最终血量 = Math.round(
  HunterBaseMonsterTable.Health
  × HunterIntraMonsterTable.Health
  × MonsterAttrTypeConfig.MaxHealth
)
```

## 自动导入

导入器已实现英雄、炼狱、折磨和超限。四种难度均按入口、任务计划和倍率动态查询，并分别写入对应的 `health` 字段。

默认命令只输出 dry-run，不修改 MDX：

```text
pnpm exec tsx scripts/import-boss-health.ts
pnpm exec tsx scripts/import-boss-health.ts --map 昆仑神宫
pnpm exec tsx scripts/import-boss-health.ts --map 昆仑神宫 --difficulty heroic
pnpm exec tsx scripts/import-boss-health.ts --map all --difficulty all --write
```

参数：

| 参数 | 可选值 | 默认值 |
| --- | --- | --- |
| `--map` | `LC_MAPS` 中的地图正式名称或 `all` | `all` |
| `--difficulty` | `heroic`、`inferno`、`torment`、`overlimit`、`all` | `all` |
| `--write` | 执行结构化 frontmatter 写入 | 不写入 |

Agent Command 为 `/import-boss-health [地图名|all]`，定义同步保存在 `.claude/commands/` 与 `.codex/commands/`。命令必须先审阅 dry-run，无阻塞后才能写入。

本链路只读取 `refs/Exports/NZM/Content/DataTables/` 下的 JSON 数据表，不读取或依赖本地 XLSX。

销金之城、原版大都会已从当前 `HunterModeinfoTable` 移除。保留图鉴和既有血量，全量或单图导入均跳过这两张旧地图。来源清单与页面阶段数仍参与校验，共用的金牌打手由联动地图核验。

## 入口发现

导入器按下列关系动态查询，不固化入口 ID、任务 ID、怪物等级或难度倍率：

```text
HunterModeinfoTable
  -> 按 map_name 找地图的 dungeonid_list
NewEntranceInfoTable
  -> 按 dungeon_difficulty_des 找“英雄”、“炼狱”、“折磨”或“超限”入口
  -> 读取 quest_id、attribute_type、dungeon_monster_level
HunterIntraquestTable
  -> DungeonID = quest_id
  -> 收集 MonsterPlanID
HunterIntraMonsterTable
  -> MonsterPlanID + 来源 ID
  -> 读取计划 Health
MonsterUniqueIDTable
  -> 来源 ID
  -> 读取怪物真实 MonsterType
HunterBaseMonsterTable
  -> 来源 ID
  -> 读取基础 Health
MonsterAttrTypeConfig
  -> AttributeType + MonsterType + MonsterLevel
  -> 读取 MaxHealth
```

经典九图的英雄、炼狱和折磨入口关系如下：

| 难度 | `attribute_type` | `dungeon_monster_level` | `quest_id` 关系 | `MaxHealth` 查询结果 |
| --- | --- | --- | --- | --- |
| 英雄 | `250` | `3` | 独立任务计划 | 所有 Boss 类型的 `MaxHealth` 均为 `750` |
| 炼狱 | `250` | `4` | 独立于英雄；与折磨共用任务计划 | `MonsterType=3` 为 `860`，其余 Boss 类型为 `1190` |
| 折磨 | `250` | `5` 或 `6` | 与炼狱共用任务计划 | `MonsterType=3` 为 `1031`，其余 Boss 类型为 `1500` |

英雄不能复用炼狱或折磨的 `quest_id`：例如大都会英雄入口的 `quest_id=4013`，炼狱和折磨均为 `4014`。三种难度的阶段来源 ID 可以共用，但必须从各自任务计划中读取 `HunterIntraMonsterTable.Health`；该值会随计划变化。超限入口的 `dungeon_monster_level` 为 `4`，任务计划也独立。

Boss 的 `MonsterType` 不全是 `7`，例如大都会金牌打手为 `6`。因此查询必须使用入口和怪物行的真实字段，不能用统一常量代替。

## 阶段来源

`data/enemies/lc/boss/health-sources.json` 是图鉴 slug 到游戏来源的唯一映射：

```json
{
  "幽魂骑士": {
    "map": "黑暗复活节",
    "stages": [18404071, 18404072]
  },
  "终蔫之樱": {
    "map": "樱之渊",
    "stages": [14304071, 14304071]
  }
}
```

数组顺序就是页面阶段顺序。同一个来源 ID 可以在同一 Boss 中重复，终焉之樱的两个阶段即共用同一计算值。稳定 slug 负责区分同名条目和标题别名，包括两个金牌打手、`兰斯D博士` / `兰斯·D博士`、`终蔫之樱` / `终焉之樱`。

昆仑神宫第三形态“真蛇神”的资源目录编号与实际属性 ID 不同，清单使用可贯通基础表和计划表的属性 ID `14020071`。

### 禁魔岛与朔望计划

两图使用正式服 `refs/Exports/NZM/Content/DataTables/` 的相同计算链。禁魔岛的英雄、炼狱/折磨、超限任务分别为 `4133`、`4134`、`4137`；朔望计划分别为 `4123`、`4124`、`4127`。这些 ID 仅作此次核对记录，导入器仍动态查询入口。

| 地图 | Boss | 来源 ID |
| --- | --- | --- |
| 禁魔岛 | 破邪金 | `18419171` |
| 禁魔岛 | 磁电双娇 | `18421171` |
| 禁魔岛 | 典狱长杰斯 | `18422171`、`18422172`，按形态顺序 |
| 朔望计划 | 宙之虹 | `14502071` |
| 朔望计划 | 衣之枢 | `14503071` |
| 朔望计划 | 引渡者 | `10405071` |

磁电双娇的 `18421171_RMBossTwinsBlackDP` 与 `18421172_RMBossTwinsWhiteDP` 角色蓝图均装配 `NZBossSharedHealthComponent`（`NZBossSharedHealth_GEN_VARIABLE`，`bShareDebuff: true`）。`System/Dungeon/DungeonMonsterTipsTable.json` 的 `2004133/2004134.boss_ids` 也仅列 `18421171`。因此图鉴保留单条配置血量，不将另一角色拆成第二阶段或相加。此处不推定原生共享组件的其他运行时倍率。

杰斯两形态由 `AIBehavior/DungeonAI/EnemyData/Common-RM/RMBossJessDPP1.json`、`RMBossJessDPP2.json` 的 `AISpawnProperty.AICharacterClass` 分别指向 `18422171`、`18422172` 角色；保留两项血量。骇影沿用特殊首领排除规则，不因出现在计划中而自动加入图鉴。衣之枢 `14503072` 只出现在普通难度计划，不加入英雄及以上难度的阶段清单。

新 Boss 图标取身份表 `MonsterIcon` 的真实引用。缺 PNG 但已有原始纹理时，使用 `scripts/export-boss-icons.ps1 -Slug <slug列表> -OutputRoot MD/_local/boss-icons/<批次>` 原地读取选定资产，再用 `python scripts/overlimit/decode-preview-icons.py <OutputRoot>` 解码。将审核后的 PNG 和 WebP 分别放入既有 `public/icons/enemies/lc/boss/`、`public/webp/icons/enemies/lc/boss/` 目录，不修改参考库。

### 大都会x灵笼

正式服 5286277 的英雄、炼狱、折磨、超限入口分别使用任务 4163、4164、4164、4167。按入口的 `monster_tips_id` 查询 `DungeonMonsterTipsTable`，四档的 `boss_ids` 均为 `18301061|14508071`。任务顺序为工厂的金牌打手、最终关的花萼兽。

- 金牌打手与原版大都会共用 18301061，四档血量相同，沿用同一 slug 和详情页。`order.json` 只登记一次，各地图按 MDX 的 `map` 分组。丛林魅影的同名首领为 18410071，继续独立收录。
- 花萼兽的 `BP_AIChar_14508071_BossFlowerMonsterLLP1` 与 `BP_AIChar_14508072_BossFlowerMonsterLLP2` 的 `NPCAttributeID` 分别为 14508071 和 14508072。两阶段分别计算，头像取第一阶段的 `MonsterIcon`。挑战「花萼源质」取自 `SubChallengeTaskTable` 80252。
- 地螈兽 14503051 位于 `elite_ids`。变异 Z 博士与骇影没有列入联动地图的首领提示，不能仅按任务计划行追加。

## 写入规则

- `health.heroic`、`health.inferno`、`health.torment` 和 `health.overlimit` 使用有序整数数组。
- 当前表没有该地图的超限入口时保留已有图鉴值，不从入口缺席推断历史血量失效；Boss 不在已有超限入口的对应计划中时写入 `unsupported`。
- 写入新的 `health` 后删除旧 `hp`、`hp2`，正文和其他 frontmatter 字段顺序保持不变。
- 重复执行相同范围必须不再产生文件变化。
- 超限任务中的额外怪物没有图鉴 slug 时只报告，不自动创建图鉴条目。

## 阻塞策略

以下任一情况都会阻止本次调用的全部写入：

- 来源清单缺失 slug、引用不存在的 slug，或阶段数不符；
- 英雄、炼狱或折磨入口缺失，或同一地图难度命中多个入口；
- 来源 ID 在任务计划中缺失或命中多行；
- 基础 Health、计划 Health、MonsterType 或 MaxHealth 缺失；
- `AttributeType + MonsterType + MonsterLevel` 无法唯一命中倍率。

超限没有当前入口时跳过该难度，保留既有值；有入口但 Boss 不在超限计划时写入 `unsupported`，两者均不作为阻塞错误。

## 原点猎场 Boss

原点猎场使用独立入口（`mode_type=原点猎场`）和 `Roguelike/` 数值表，不能套用常规猎场的任务计划。已核对来源 ID 维护在 `data/enemies/lc/boss/origin-health-sources.json`，线路名称与已审阅房间索引维护在 `origin-route-sources.json`；导出站点数据为 `origin-health.json` 和 `origin-routes.json`：

```text
pnpm exec tsx scripts/import-origin-boss-health.ts
pnpm exec tsx scripts/import-origin-boss-health.ts --write
pnpm exec tsx scripts/import-origin-boss-health.ts --check
```

导入器以 `RoguelikeMonsterBaseTable` 的 `2001201` 基础行、对应入口的 `RoguelikeMonsterIntraTable.Health` 与 `MonsterAttrTypeConfig.MaxHealth` 相乘并取整，另保存 `RoguelikeRoomMonsterNumericalTable` 按入口、房间序号排列的 `Health` 倍率。线路按入口 `map_id` 与该入口的怪物来源 ID 自动归属，按怪物表 `ID` 排序，要求每个已收录 Boss 的每个难度恰好归属一条线路。英雄和炼狱沿用既有线路与阶段映射；折磨当前只对幽魂骑士线配置 `3、7、10、13/14`，对应约 `19.4×、63×、68.2×、242×`。尸龙-弗莱皮仅加入折磨来源并位于该线路第三阶段。导入器检查 Boss 数、最终 Boss、阶段数、索引存在性。页面默认以各阶段基础血量乘对应倍率并取整，手动选房间时改为该房间的试算值。这是配置推算，尚未经运行时血量验证，不含战斗内额外效果。

当前来源收录原有首领，并将尸龙-弗莱皮以 `10402071` 加入折磨的幽魂骑士线。其他线路首领保留既有英雄、炼狱归属；数值行不单独证明实际出场。`18407071` 鬼舞樱变体未作为图鉴额外阶段；页面不借用常规猎场值。英雄入口只有鬼舞樱与白毛狼王；折磨入口覆盖幽魂骑士线的四位首领。缺失难度不沿用常规猎场值。

## 猎场普通怪物导入

`scripts/import-hunter-monsters.ts` 使用同一乘算链路，按怪物身份、地图、区域与难度写入 `data/enemies/lc/monsters/`。范围为 `LC_MAPS` 中的十二张猎场地图，覆盖英雄、炼狱、折磨及有入口的超限。`import-sources.json` 保留人工标题、稳定 slug、排除原因与大都会特殊脚本补充。其他身份从各地图专属计划和入口提示表联合发现。`evidence.json` 保存地图、入口、区域证据、每个数值的来源因子及排除项。

优先使用 `HunterModeinfoTable` 当前入口。旧版已核实的原版大都会、销金之城，以及昆仑神宫、精绝古城、丛林魅影的超限入口在 `historicalEntrances` 中单列。需按 ID 回查地图和难度，布局与证据标记 `historical`。大都会与大都会x灵笼使用各自的区域和数值。

销金之城的神金开颅者缺少基础行，丛林魅影超限缺少部分计划行。`historical-health.json` 保存提交 `751cbe7a` 已核过的 35 条完整记录。仅在历史入口缺少相应行时，按入口、地图、难度、身份、区域与计划全部匹配后采用整条旧记录，并写明来源。复核时使用该条记录自己的 `base_health`，不能把旧倍率套到现役怪物上。

同一个怪物 ID 跨地图只维护一个 MDX。不同 ID 即使同名也不合并，新档案使用“名称-ID”slug，标题保持配置名称，不凭描述猜测变体机制。缺少身份、未启用烹饪或空名称的记录不发布。配置类型中包含可破坏对象，实际波次仍需单独核实。

通常按 `MonsterType` 的 3、4、5 分成普通、队长和精英。类型 6 同时用于首领与少数精英。先排除已在首领阶段表和入口 `boss_ids` 中收录的身份，再将有 `elite_ids` 证据的类型 6 归到精英。樱之渊的灰烬追猎者和大都会x灵笼的地螈兽适用此规则，计算倍率仍查类型 6。蛇神之眼已经有独立首领页，不重复创建怪物档案。

只有入口提示的地图归属在审核档案中写为“区域待核实”。列表、关卡、计数与区域搜索只采用所选难度和区域有出场依据的记录。详情页隐藏所有难度都没有依据的区域，跨难度对照中的“—”表示未确认出场，不能据此断言该处不会刷怪。区域名前后空格会被去除，不同难度的区域拆分仍按配置保留。没有超限入口的地图不生成超限血量。

头像沿身份表的 `MonsterIcon` 真实引用查找正式服 PNG，转换为站点 WebP；不能根据 ID 相近借图。缺图使用页面占位符，并记录到证据的 `gaps`。导入器在全部解析、校验及序列化通过后才写入文件。

`map-layout.json` 由同一导入器生成，保存各地图与难度的区域名称及任务 `OrderID`。列表按“地图 → 关卡 → 怪物血量”展示，关卡顺序不从怪物名称或血量反推。缺少该难度入口的地图显示暂无该难度，不能将全部怪物误标为血量待核实。

```text
pnpm exec tsx scripts/import-hunter-monsters.ts
pnpm exec tsx scripts/import-hunter-monsters.ts --write
pnpm exec tsx scripts/import-hunter-monsters.ts --check
pnpm exec tsx scripts/import-hunter-monsters.ts --audit
```

先审阅默认 dry-run，再执行写入；`--check` 只验证已提交文件与导入器输出是否一致，不能证明血量完整。`--audit` 在文件不一致或仍有未解析血量时失败。两者均重新读取正式服参考表。站点运行时只读取已提交的 MDX，不读取参考表。

只有同一入口、难度、区域和怪物 ID 已有出场依据，血量仍无法计算时，才在 `evidence.json.gaps` 写入 `kind: "missing-health"`，记录怪物 ID、地图、区域、难度、任务 ID、已查询计划 ID 及未解析原因。导入摘要分别报告血量总数、推算数、缺失数和完全无血量的怪物数。MDX 的 `source_plans` 记录该关查询的计划 ID，计划中可能没有该怪物的专属行。

没有难度信息的出生预设和 `import-sources.json` 中的 `appearances` 只补充区域证据。按难度核实的波次单列在 `scripts/enemy-quest-presets.ts` 的 `DIFFICULTY_WAVES`。用入口的 `sub_mode_type` 查 `DungeonSubModeTypeDefineTable`，英雄、炼狱、折磨分别对应 `Hero`、`Hell`、`Torture_I`（4、5、6）。`dungeon_monster_level` 用于查属性倍率，不能用来选择波次。

波次需要在对应的 `DungeonDifficultyLevels` 下找到正权重预设，或先在任务蓝图中核对难度分支的 `BppQuest` 软引用，再检查目标关卡内对应的任务实例。预设沿 `AICharacterClass` 核对到 `NPCAttributeID`。例如黑暗复活节巴黎2区的折磨波次由 `BP_DarkEaster_Paris_2` 选中 `BPP_Survival_Torture_Template10`。不能用关卡文件名或另一难度的计划推断出场。

专属计划行优先，明确配置为 1 的行照常显示。仅当现役猎场怪物在该难度和区域有独立波次证据、基础值和属性倍率有效、恰好缺少该怪物的计划行时，按区域倍率 1 推算。巴黎2区折磨的巨型丧尸 `18103041` 因此显示为“18,000 推算”（12 × 1 × 1,500）。MDX 的 `estimated` 列出推算难度，`evidence.json` 第 3 版在对应记录写入 `estimated: true` 和 `spawn_source`。此规则不适用于历史入口、首领、场景道具或塔防敌人。原生 `ANZHuntingGroundDifficultySystem::RegisterQuestDifficulty` 缺行时的实际行为仍未核实。

数值沿用现有 `Math.round(base * plan * maxHealth)` 的 JavaScript 计算口径，并非实测值。半整数边界可能受浮点误差影响，例如 `0.7 * 0.75 * 860` 得到 `451.49999999999994`，当前展示为 `451`；实际游戏取整行为仍需实测确认。

## 塔防敌人与总览

`/enemies` 按独立档案汇总猎场首领、猎场怪物与塔防敌人。多阶段首领共享一个档案。卡片标题不显示怪物 ID。同组筛选结果中同名且同类的怪物可悬停查看 ID，也可在详情页查看或按 ID 搜索。猎场怪物页可以按关卡展开，同一身份在不同关卡分别显示该关血量，计数仍按身份去重。

塔防以正式服 `TDMapListTable` 开放的六张非训练地图为范围。合并普通、挑战和自由挑战入口，核对 `NewEntranceInfoTable` 的地图名与模式，再按 `DungeonMonsterTipsTable` 的三组 ID 查 `MonsterUniqueIDTable` 和 `TowerDefenseAIParamTable`。靶场预设不能证明地图归属。巨猩赛博格、巨型异形、脉冲和爆破手均有正式地图提示，已恢复收录。失落游轮的 IO量产型与空间站、20号星港的同名单位分开维护。

导入器按 slug 读取 `data/enemies/td/import-config.json` 中的人工修正，保留已有昵称、范围与机制正文。既有五个首领的关卡血量在配置中单列。缺少换算证据的战斗天使只展示 `base_hp`，不得将基础值直接减半。新条目不填写推测的速度或硬直值。

先检查默认预览的名单、地图、属性、图标和阻塞项。确认来源后使用 `--write` 更新，再执行一次默认预览确认无差异。

```powershell
pnpm exec tsx scripts/import-td-enemies.ts
pnpm exec tsx scripts/import-td-enemies.ts --write
pnpm test:enemies
pnpm sync
```

## 样例

英雄大都会金牌打手：

```text
基础 Health：720
英雄计划 Health：6.5
入口查询得到 MaxHealth：750
Math.round(720 × 6.5 × 750) = 3,510,000
```

同一 Boss 的炼狱计划 Health 为 `5`，倍率为 `1190`；不能仅替换英雄倍率而沿用英雄计划 Health。

折磨昆仑神宫“？？？”：

```text
基础 Health：312
计划 Health：8
入口查询得到 MaxHealth：1500
Math.round(312 × 8 × 1500) = 3,744,000
```

超限大都会金牌打手使用实际 `MonsterType=6` 查询倍率：

```text
基础 Health：720
计划 Health：1.333
入口与类型查询得到 MaxHealth：1190
Math.round(720 × 1.333 × 1190) = 1,142,114
```

### 按关卡核对首领和场景道具

```powershell
pnpm exec tsx scripts/import-hunter-monsters.ts --check
pnpm exec tsx scripts/import-enemy-areas.ts --dry-run
pnpm exec tsx scripts/import-enemy-areas.ts --check --verify-levels
pnpm exec tsx scripts/import-enemy-areas.ts --write
pnpm test:enemies
```

先确认正式服参考表和本机安装的来源。`--verify-levels` 使用项目固定版本的 NZM Toolkit，只对 `scripts/enemy-area-sources.ts` 点名的关卡执行 `inspect`。输出留在工具自己的忽略目录。常规 `--check` 只读本地参考表、蓝图和已提交的来源清单，检查 `data/enemies/lc/area-health.json` 是否漂移。网站构建和测试只依赖已提交的数据。不要把关卡导出、私有配置或本地快照提交进仓库。

- 首领按地图、入口、任务、专属计划和阶段 ID 定位。现役值与 MDX 不一致时停止导入。历史入口找不到当期计划或复算不符时只保留旧值，标为 `archived`，缺关卡就放在“区域待核实”。鬼面将军分属城堡和铸剑池，终焉之樱两阶段即使同 ID 也分开。鬼舞樱的扇、伞和磁电双娇的黑、白各用本体 ID 算单体血量。骇影仅有计划证据，触发条件未知。
- 有 `NZHealthData` 的关卡实例优先用自身 `GPEUniqueID`，未覆写时回查蓝图。空投货箱经投放飞机的类引用核对。`BP_GPE_Unit_HealthBased_BreakableBase` 的 `InitHealthData` 调用 `LoadMonsterAttributeDataV2_WithGlobalData(Self, GPEUniqueID)`。场景编号可跨多个对象共用，不能从编号反推名称、位置或数量。无独立名称的物件用模型或机关功能简称。历史酒瓶的类已不在正式服参考库，仅保留关卡实例记录。未启用的 NPC 身份不因此发布为怪物。
- 专属计划缺行时只列已证实的基础系数，不能按 1 补倍率。康普尼信标部分关卡只有实名计划，单独标记。技能对象通过技能引用和血量属性字段核对，不能用目录名推断所属首领。绞杀藤蔓是独立 AI，枝条藤蔓取 `HealthAttributeID`。蛛丝节点的拖拽和空战形态分别取 `18803031`、`18803032`。
- `scripts/enemy-quest-presets.ts` 中的 `QUEST_PRESETS` 只补同图入口提示匹配的区域关联。`DIFFICULTY_WAVES` 另按上文核对难度。用 `--verify-levels` 复查关卡中的 `AIPropertiesArray.SpawnRatio` 或 `AIProperties.Value` 大于零，再查预设、角色类和 `NPCAttributeID`。子类未声明时才沿父类回查。任务蓝图选择实例的分支需另查对应版本的字节码。正权重仅表示可能出场。
- 杰斯石像的表内值单独保留。本地蓝图 `BP_AIChar_JessSculpture` 的 `GetBossHealthValue` 先读 `18422171` 的最大生命，缺失时再读 `18422172`。两者均无效时的常量 1000 不当作实战数值。`ExecuteUbergraph` 内四处将返回值乘 `HealthRatio=0.03` 后调用 `K2_SetMaxHealth`。更新后需按 [Kismet 证据工作流](kismet-evidence.md) 重查函数体及默认值。页面按对应阶段的配置值推算，不能说成实测。
