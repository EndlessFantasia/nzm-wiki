# 猎场竞速与时空追猎图鉴

两页都在「玩法 → 更多玩法」。构建、站内搜索和页面只读取仓库内数据。维护脚本从正式服 `refs/Exports/NZM/Content/` 读取选定表和图标，默认生成 JSON 和 WebP，追加 `--check` 只比对、不写文件。

```powershell
pnpm exec tsx scripts/more-games/speedrun.ts --check
pnpm exec tsx scripts/more-games/time-hunt.ts --check
pnpm exec tsx --test lib/hunting-speedrun.test.ts lib/time-hunt.test.ts lib/summons.test.ts lib/site-navigation.test.ts scripts/generate-search-index.test.ts scripts/static-export-check.test.ts
```

数据变更后按 [内容同步流程](content-sync.md) 更新派生索引。不要把读取正式服目录的脚本接入构建。

## 猎场竞速

- `/hunting-speedrun` 默认展示当期卡片。`#card-<slug>` 定位卡片，`#prop-<id>` 定位道具，`#season` 查看赛段。详情保持 `/cards/<slug>` 和现有乘区链接。旧 `/posts/hunting-speedrun` 兼容原攻略的目录编号，不再单独进入攻略列表、搜索和站点地图。
- `data/guides/hunting-speedrun.json` 保存卡片身份、人工顺序和道具文字。前 38 项的顺序用于还原旧攻略目录，新卡追加在末尾。卡面摘要见 `data/cards-data.json`，详情见 `data/cards/`。移出卡池后保留原 slug 和详情。
- `scripts/more-games/speedrun.ts` 明确选取 `NZHunterRankSeassonConfigTable` 的赛段 9，即 S4 第三赛段。按 `Season_Id` 取大小段及地图，核对全部小段的 `SmallRank_CardRange_Id` 和 `GameCard_Num`，再按 `NZHunterRankCardDrawConfigTable` 取卡片和权重。换赛段时先核对 `seasonId`，不能按表中最大 ID 自动切换。
- 当前范围 2 有 38 张卡。自爆改造由 10005 / 20336 切到同名同图的 10040 / 20420，沿用原 slug。兄弟组合、扭蛋来袭、精英治疗保留在往期。卡片乘区只按[已审定的完整链路](../architecture/multiplier-index.md)登记。
- 新增的同归于尽、弹药反噬、遗骸护盾对应词缀 20507、20508、20510。`AffixDataConfig` 的 `GPRowNameParameters` 导出为空。按效果及触发行为核对 `LieChangJingSu` 下的 MGE 1502051001、1502052001、1502054001。召唤数量来自 `SummonNum`，换弹扣血来自 `99011_1` 的 `CostHealth` 和 `HpCalScale`，护盾概率来自 `Probability`。词缀到 MGE 的中间参数仍需复核，不据此新增乘区。
- BOSS 吸血的摘要与原详情统一。`MGE_1102001801_BossHealing` 的 `ExecuteUbergraph` 在指令 438 调用 `ApplyNumericalSettlement`，`1130206107_1` 是 `CharStandardHealing`，`HpCalScale=0.05`。词缀 20333 的中间参数同样缺失，未据此推测实际冷却或折磨模式的治疗量。
- 道具限定 `IsDisplay=1`，按地图的 `dungeon_id` 连接 `HunterRankRandomPropPoolTable`。常规、领先和落后三组必须各自按道具 ID 找权重，不能按数组下标跨池对齐。权重不作概率。单人护盾的默认时长为 5 秒，但独立参数表中为 15 秒，道具的 `MGEParameterId` 为 0。实际覆盖关系尚未确认，页面不标时长。

## 时空追猎

- `/time-hunt` 对应常规玩法，独立于 [生存战](survival-codex.md)。`STH_CycleChallenge` 的支援、宝藏和任务分别取并集，确认每轮 2 周、9 种支援。页面不按本地日期推断本轮，也不把某一组支援与地图固定绑定。排除测试关、预备任务和月海火线的同名技能。投影保存在 `data/time-hunt/codex.json`。
- `#skill-<TacticalSkillId>` 按 `STH_Base[37]` 排序。金币来自 `STH_TacticalSkillConfig.Price`。沿副本入口的 `PlayerGameModeConfigID` 核对技能表选择，基础效果来自 `SkillDataConfigTable_PVE` 一级参数与 `numerical_config_composite` 的实际结算行。修复装置的固定恢复量为 0，百分比恢复系数为 0.1。升级展示文案、`STH_SkillUpgrade.ParameterXValue` 和生存战参数不用于基础效果。
- 审判者、毁灭者和焚烧者对应 `19032001_1`、`19032002_1`、`19032003_1`。旧召唤物文案的 90%、100%、8% 与当期结构化数值不一致。以[召唤伤害锁](summon-compendium.md)和正式服一级结算为准，测试校验两处一致。炮台的 `DeviceTime` 为 31 秒，显示时长与生效时长未作等同处理。
- `#treasure-<id>` 采用同一被动的首个宝藏 ID。共 55 条品质记录，聚合成 29 组。目标用 `AffectedObject` 和 `AffectedTacticalSkill`，如 2026 指向生存装置，不能用 `SkillClass`。宝藏品质与被动等级分别保存。被动由 `STHBuffParams` 经 `MGEPassiveMainTable`、`GPModularGameplayEffectTable` 校验。
- `lib/time-hunt.ts` 使用现有 Num Modifier Resolver，以 `lc`、ModifierID、被动等级和属性名选取唯一行，核对操作和系数后读取 `base`。同一等级的暴击率和暴击伤害行号不连续，不可直接拼接描述序号。非修正值参数分别来自 `DT_MGEParamConfig_Main`、`BuffConfigDatatableNew`、结算表与金币奖励参数。
- 连环轰炸使用 `190370271` 和 `STT_ChenReDaTie_1-3`，每层 30%，持续 12 秒，最多 5 层。炮塔加固的被动等级为 3，`190370171_3_0` 为语义未确定的 B2，不能从说明采用 50%。以攻代守的增伤取 `190370262`，缺少 `STT_YiGongDaiShou` 对应 Buff 行，承伤幅度和持续时间暂不标注。
- `#map-<MapId>` 只收录轮换地图已开放、未隐藏的时空追猎入口。词缀经 `DungeonAffixesTable` 连接 `AffixDataConfig`，任务按 `STH_QuestTable` 中的地图编号归组。掉落来自站内 [掉落物图鉴](collection-drops.md) 同图同难度的非历史来源，链接使用 `itemHref`。
