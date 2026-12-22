# S4.5 正式服内容证据

## S4.5 近战武器

正式服 `CollectionTable` 的近战收藏 20100000061～20100000064 与 `CommonItemDataTable`、`WeaponItemConfigTable` 按 ItemID 对齐。以下按轻击 1、轻击 2、重击列出猎场和塔防各自的一级 Numerical。三把新增武器的顺序来自 `WeaponMeleeAttackConfigAsset.AttackConfig[].Value.AttackSequences[].NumericalID`。被动通过物品的 `Passive_Skill1_Detail` 连接 `MGEPassive_Weapon` 和技能表。

| 物品 | 动作配置与 Numerical | 被动核验 |
| --- | --- | --- |
| 唐刀-阿赖耶识 20113000081 | BYKTD_Melee_Attack，121300811、121300812、121300810 | MGE_1013081001_BYKTD 的 ExecuteUbergraph 在 @198、@482 传入 Modifier 121300810、121300811 |
| 冬日冰镐 20113000039 | 原连段 121300391、121300392、121300390 | 收藏名为圣诞冰镐，沿用原页面地址圣诞雪镐。补丁 5316006 更新技能描述，MGE_1013039001_SDXG 在 @163 使用 121300391，属性为 CryoDamageRatio，移除旧护盾回复说明 |
| 蚀梦 20113000091 | SHJY_Melee_Attack，121300911、121300912、121300910 | MGE_1013091001_SHJY 在 @127、@411 传入 121300910、121300911，塔防原表名为噬骸纪元 |
| 破晓链锯刀 20113000084 | PXLJ_Melee_Attack，121300841、121300842、121300840 | 1013084001 的描述给出穿透或弱点命中触发爆炸。正式包索引未找到 GP 表指向的 MGE_1013084001_PXLJ，无法核对执行参数 |

前三项的指令位置为快照 `live/20261222T160722Z-310e1a42b88c4f3da64536cf03adbe89` 中 ApplyModifiers 所在的 StatementIndex。对应 Modifier 均为一级 B1，系数为 0。唐刀和蚀梦各自的电弧伤害、暴击率基值为 0.05 和 0.015，冰镐的寒冷伤害基值为 0.05。

破晓之力在两种模式下均有候选爆炸行 `121300843_1`，但尚无执行引用。未将该行、仅见于描述的 1 米半径和 5 秒间隔写入面板。物理伤害和充能速度的 Modifier 121300840、121300841 也没有当前被动的引用证据。

## 2026-12-22 炽热烙印时长复核

正式服插件 `20703040582` 的裂空印记时长采用延长 **100%**。靶场录像中，印记约在 5.00 秒出现、23.61 秒消失，持续约 18.6 秒。13.77 秒和 17.60 秒的增益面板分别显示 1 层和 2 层过载。按「炽痕烙印」描述的基础 8 秒、假设「轨痕延续」累计延长 2 × 1.2 秒计算，延长 100% 对应 18.4 秒，延长 20% 仅对应 12 秒。录像未提供卸下插件的对照组，无法单独测出基础时长。

`MGE_1316223001.ExecuteUbergraph@316–459` 将 `GetLifeTime() × (1 + AddDuration)` 传给 `SetLifeTime`。蓝图默认值仍为 0.2，实际时长与默认值不符的原因尚未确认。`111051064` 只控制射击增伤。下方体验服初版的 20% 记录保留作历史追溯。

## 2026-12-17 正式服转正

本次以本机正式客户端 `1.0.70.439.0 / 5257983` 为准。只读取选定的正式服资产和执行快照，排除本地 Mod 和旧赛季补丁。下方初版、预载记录仅用于追溯当时的判断。

- 正式入口为 `/s4-5`，旧 `/preview` 保留锚点并指向相同内容。平衡表按 S4 正式服、体验服初版、S4.5 正式服排列。五把武器的换弹结束至可开火间隔按正式表复核。原服没有的项目保留空值。
- 插件由 `data/perks` 提供，版本页列出 16 个新增和 4 个调整的 ItemID。18 个收集开关已开放，命中蓄能和锁定倾泻未开放。另有 15 个证据不完整的条目继续保留草稿。没有据此推断上线日期。
- 弱点汲弹的 `MGE_1313213001.CustomCD_Hit` 由初版 0.5 秒改为 0.7 秒。弹仓倾泻的 `MGE_1313214001` 在 @1887 比较 TriggerTime，在 @2086 提交 CustomCD，@751、@801 按弹匣容量和 ExtraAddAmmoRatio 回填。复数回填和专注充能的 MGEAddBuff 第五个实参改为 false，未据此推断额外效果。
- 四维势 `SKT_SWSNEWActiveSkill` 在 @12949、@12981 计算并传入持续时间，基础 9 秒，光暗雷击 15 秒。正式版 `MGE_1001049000_SWSNEW` 的 @1821、@2192、@2425 分别通过 CreateAsyncAddScopedModifier 消费三个加成字段。极寒领域的光环、直击和爆炸沿用独立引用，当前技能和属性均走正式 Lock。
- 裂空焦点由正式表和 live 快照复核，保留原天赋树路由。超限 177 张、灯塔 195 张，两者分别解析相应玩法的卡片和羁绊。地图轮换使用正式客户端配置，实际开放时间仍由服务器决定。

## 2026-12-17 平衡调整复核

复核范围为版本页原有 29 项。正式值沿插件、技能、天赋或武器身份核到相应调用和配置，历史体验服初版保留原快照。下列偏移为正式服 Kismet 的 StatementIndex。证据限定为客户端静态配置，未测量局内最终伤害或计时。

### 撤下两项

- **玄凌飞刃 · 致命链接**。猎场 `DataTables/numerical_config_composite.json` 的 `121900102_1.HpCalScale` 从 0.15 变成 1，结算类型为 IndirectDamage。`SK_DeadlyLink@120` 添加 Kuwu_bootst，`MGE_1019010001_KUWU@395` 检查该 Buff，@842 调用 AddInfectedCharacter 并直接指定 Kuwu_DeadlyLink。`DataTables/AlwaysCook/DT_InfectionConfig.json` 的 `Kuwu_DeadlyLink.DamageShareRatio` 为 0.15。同表的 0.75 属于灯塔卡片 Buff_Rogue_1317139001。未核到原生结算如何组合两项参数，不能把 HpCalScale 当作传导比例或声称增加 85 个百分点。
- **致命骨矛**。ItemID 20703040545 → 1312054004，@1088/1122 检查 120600172 和 120600171，@1204 传入 120600174。S4 补丁 5010687 的 Modifier 表与切换前备份的 SHA-256 一致，`120600174_1_0.BaseValue` 已为 0.7，S4.5 同为 0.7。旧 Wiki Lock 的 0.4 不代表 S4 末期配置。保留插件详情的 70%，从本次版本调整名单移除。

### 保留 27 项

插件均经 `WeaponModItemData.PassiveSkill_ID` 和 `MGEPassive_BD` 对齐 MGE。下表“层数”只指进入该次调用的层数。取 Modifier 时同时检查属性、B1、等级、BaseValue 或 CoefValue。

| 项目 | 正式版执行依据 |
| --- | --- |
| 弱点汲弹 | 20703040579 → 1313213001。@1560 检查印记，@882 检查命中冷却，@365 提交 CustomCD_Hit 0.7 秒，@478 回弹。汲取状态额外回弹另走 @122。 |
| 光暗冥河、纯白之光 | 20703040544 → 1312054003，@861/907 取层并保存，@370 检查技能激活，@409/446 按层传入 120600173，系数 0.5。20703040540 → 1312080001，@1055 对命中事件应用 1400090107，基础值 1。S4 两者已有配置，收集开关均为 0。 |
| 层流冷焰 | 5101401 → SKT_ColdFlameMissile@1087/1246 → MGE_510140101@2460、MGE_510140102@1503，均发射 BP_ColdFlameMissile。@2527/2568 读取 Damage 并执行范围结算，对应塔防 1410140101，系数 0.2。 |
| 光暗雷击（4 项） | 20703040781 → 1312081002。强化投射物 BP_SWSNEWActiveSkill_Strengthening 按 HasMGE1312081002 分支选择 MainDamage1312081002、AOEDamage1312081002。GetMainDamageSpecHandle@46 和主图 @1044/1120 读取对应结算。120199495、120199496 分别为主目标、溅射，猎场 0.65、0.50，塔防 0.55、0.40。 |
| 极寒领域（5 项） | 20703040537 → 1312078003@561 换为 5104301。PVE 充能 20 秒。SKT_Coldfield@1055/1122/1561 用 AbilityDuration 20 秒生成 ColdField，DT_EffectZone_Combine 的 DetectConfig.Settlements 指向 120300174，猎场系数 0.8。@1786 添加 Weapon_20003000017_1，MGE_1003017001_JHBS@507/2013 检查它，@652/2071 应用 120300176 直击、120300175 爆炸，均为 +130%。 |
| 光暗死神（4 项） | 20703040551 → 1312071002。@4479/4605 按时长映射和当前光能量层数添加 SSLS_Lightbuff。Buff 上限 3、时长 15 秒，GPModifyIDs 中 1410210103 为每层射速 +17%。@896/938/1007/1044 按暗能量映射传入 130044411，技能伤害系数每层 3。光能量的层数上限不用于推算暗能量。 |
| 极寒冰神 | 武器 20003000017 模式 0 → BP_JHBS_CommonWeaponBullet 的 Damage 120300170。塔防 EnableWeaknessDamage 开启，WeaknessDamageAddScale 为 0.5。AOEDamage 120300171 为爆炸，未混入。 |
| 破隙增幅（3 级）、轨痕延续 | S4 没有天赋树 40004。4040301 各级 → 1319055004，@397 要求命中弱点，@420 传入 111031069 和 MGELevel，分别为 1.5%、2%、2.5%。4040602 → 1319055003，BP_TabooEyes_WoundActor_S5@880 检查该天赋，@492/538/580 取过载新增层数乘 1.2 秒，@658/746 加入印记剩余时长。 |
| 换弹结束至可开火间隔（5 项） | 按 WeaponPrototypeConfig 的 PrototypeID、Mode 0 → ASCTypeID → WeaponFeelParamTable.WeaponFeelParamID，核对 WeaponChangeClipEndToFireTime。精绝兽神 200、幽冥毒皇 223、死神猎手 239、炼狱蝎王 339、夜影之逝 342。塔防稀疏表没有这五行，页面只标基础配置，未推断塔防覆盖或其他开火模式。 |

## 2026-12-14 预载复核

本节记录预载相对初版的更新，优先于下方历史记录。以下数据均来自预载已通过校验的索引，未读到的内容不据此下线。正式 S4 继续使用当前版 Lock。

- 裂空焦点的破隙增幅按 `111031069_1..3_0.BaseValue/B1` 取 1.5%、2%、2.5%。轨痕延续在 `BP_TabooEyes_WoundActor_S5@580` 读取 `AddTimePerBuffStack=1.2`。熔能充盈的 `111031071_1..3_0` 改为 B2，保留参数 0.05、0.06、0.07。炽痕烙印的描述写 8 秒，未据此推断基础时长。
- 四维势普通雷击与强化雷击的 `DoNZAOEAction_HandleVer` 调用分别位于 `BP_SWSNEWActiveSkill@1602` 和 `BP_SWSNEWActiveSkill_Strengthening@1120`。按 `NZAOEGlobalConfigTable` 的 1001049001、1001049002 取 500、700 厘米。新分支读取 AOEId，旧版球形检测的 300 厘米和预载未在该调用消费的 6000 厘米均不采用。光暗雷击主目标和范围系数按 `120199495_1`、`120199496_1` 分别取猎场 0.65、0.50 和塔防 0.55、0.40。减速时间见 `Weapon_20110000006_1 / _2.Duration=2`。
- 纯白之光按 `1400090107_1_0.BaseValue/B1` 取 100%。光暗死神的 `SSLS_Lightbuff` 持续 15 秒、最多 3 层，`1410210103/104` 每层射速与换弹速度分别为 17% 和 5%。`MGE_1312071002_SSLS@1922` 调用技能充能，参数 45。@1007/1044 使用暗能量层数映射及 `130044411_1_0.CoefValue=3`。映射有五档而显示分支限制为三档，故仅列每层值。
- 极寒领域 `5104301` 的 PVE 充能、BuffDuration、GP Duration 与 `SKT_Coldfield.AbilityDuration` 都是 20 秒。@1786 添加 `Weapon_20003000017_1`，`MGE_1003017001_JHBS@507/2013` 检查该 Buff，@652/2071 分别应用直击 120300176、爆炸 120300175，B1 基础值均为 1.3。猎场光环按 `120300174_1.HpCalScale` 取 0.8，预览平衡表单独列出，避免引用正式版武器的 0.6。
- 灯塔卡池 195 张。技能碎片 1315213001 改挂 1015、1016。灵能六件 `MGE_1378030600@197` 应用 `112041240_1_0`，B1 基础值为 1，初版已有此数值。疾风连六件 `MGE_1378030570@566/608` 先乘 0.02，再传给 112041210。预载仅有 `HpCalScaleAdd` 行，系数 0.01。页面依灯塔原文展示策略保留描述，撤销射击、爆炸双乘区关联。层流冷焰的塔防 `1410140101_1` 回到 0.2，与原正式服相同，三阶段对照保留初版的 0.5。

平衡表按原正式服、前瞻初版、12 月 14 日预载依次比较，三个阶段的数值分别保存为 `before`、`initial`、`after`。任意相邻阶段有变化就展示。`null` 表示该阶段尚未开放或缺少对应配置，不能填 0。例如 S4 原版没有 `SeasonTalentTypeTable:40004`，不把同 ID 的预留属性当作已发布天赋数值。

平衡表以 Wiki 已发布的正式版为基线。致命骨矛 `120600174_1_0.BaseValue` 正式 Lock 为 0.4，本地正式服参考表、初版和预载均为 0.7。该项不属于本次预载相对初版的改动。

## 初版记录

本记录保存本次审计的身份、冲突和缺口，不另设内容规范。武器、插件和赛季天赋继续使用各自现有目录、解析器与发布流程。来源为初版 client 0.0.0.102 / res 1.14.1735.0；不是正式服数值更新。

## 裂空焦点

`SeasonTalentTypeTable:40004` 明确为 `SeasonID=4 / TalentType=4`，技能目录中的 `S5` 不作为赛季身份。节点、前置、互斥组、等级和图标由现有 S4 提取器导入 `data/season-talents/s4/`，路由为 `/guides/season-talents/s4/rift-focus`。

`scripts/s4-season-talents/rift-focus.ts` 按 `MGEPassive_Season.MGEConfig.Id` 读取各等级参数，显式参数优先于 CDO。概率、金币、回弹等存在 CDO 与等级参数不同的情况，不能只读 CDO。逐项依据与所读文件哈希保存在 `data/season-talents/s4/rift-focus-evidence.json`。

属性数值采用初版选定的 Numerical 行。

| 节点 | 精确来源 | 采用结果 | 拒绝的描述 |
| --- | --- | --- | --- |
| 破隙增幅 | `1319055004.ModifierID → 111031069_1..3_0.BaseValue/B1` | 3% / 4% / 5% | 1.5% / 2% / 2.5% |
| 裂解过载 | `1319055002.BuffName → SeasonTalent_S5_JJZT001.GPModifyIDs → 111031085_1_0` | 每层10%，最多6层，持续4秒 | 每层7% |
| 过载迸发 | `1319055006.ModifierID → 111031070_1..3_0` | 5% / 10% / 15% | 不从描述推算 |
| 熔能充盈 | `1319055007.ModifierID → 111031071_1..3_0` | 5% / 6% / 7% | 不沿用正式服8% / 16% / 24% |

根技能 `6005501 → DA_S5_TabooEyes → SKT_S5_TabooEyes → BP_TabooEyes_S5.NumericalID=160406001`，伤害取 `160406001_1.HpCalScale=3.8`，基础冷却取 `GPActiveSkillDataTable:6005501.CooldownDuration=60`。独立伤害被动另有当前字节码引用：殉爆连锁 `MGE_1379040020@527 → 160405004_1.HpCalScale=1.6`；暗能过充 `MGE_1379040150@551 → 160405003_1.HpCalScale=6`。

索引由 `scripts/s4-season-talents/providers.ts` 按初版字节码登记40个来源身份，使用 `season=s4.5-preview` 选择证据；跳转仍进入 S4 标准天赋路由。正式服三棵树及 Num Modifier Lock 不变。

本地字节码快照：`kismet/test/20261030T075739Z-79d4d4c394c84428a496d9277f88dce5`、`kismet/test/20261030T081510Z-80dc1fd7217f4fb4b743d2648204ca7a`。快照哈希由脚本核验，不提交游戏导出。

尚未发布的参数：炽痕烙印的基础6秒只见展示描述，继承生命周期未连通，正文保留印记和弱点机制，省略该数值。Phase7不在现有可加点布局中；40点沿用S4模拟器预算，不声称是新客户端实测上限。

## 四维势

武器唯一编辑源为 `data/weapons/四维势.mdx`，LC/TD 引用经统一 `weapon-data:lock --weapon` 局部刷新，新增行保留来源哈希。未刷新其他正式武器行，也不再存在独立预览 Weapon Lock。

`WeaponPrototypeConfig:四维势_` 的 `PrototypeID=20001000049`、`ASCTypeID=419`、`NumericalID=120100490`、`ActiveSkillID=5004900`。Prototype 的资产软路径存在旧拼写，实际主体蓝图 `BP_Rifle_20001000049_null_SWSNEW.DefaultWeaponContainerTag=Weapon.Primary` 确认主武器身份。

技能证据快照为 `kismet/test/20261030T080401Z-37ee9bb0b5354b01b02a83ca3a248b18`：

- `BP_SWSNEWActiveSkill.GetMainDamageID@71..398` 读取 `SWSNEW.ActiveSkillElectricLayer`，按≤10、≤20、其余选择 `MainDamage1/2/3`，再由 `GetSettlementHandle` 取得对应 `NamedThrowableSettlementConfig`。`GetAOEHandleName` 同样选择范围结算。强化雷电独立读取相应主目标、范围条目，不能从 Numerical 编号猜关系。
- 主目标 `120100491 / 120199491 / 120199492`，范围目标 `120100492 / 120100493 / 120100494`；强化主目标 `120100496 / 120199493 / 120199494`，强化范围 `120100497 / 120100498 / 120100499`。插件光暗雷击为 `120199495 / 120199496`。全部以精确模式的 Numerical 行解析。
- 范围蓝图 `ExplodeRadius=300`、光暗分支 `AOERadius_MGE1312081002=300`，使用3米，拒绝描述的5米、10米。初始雷击 `ExecuteUbergraph_BP_SWSNEWActiveSkill@2520` 的球形检测实际消费 `ExplodeRadius`。
- `SKT_SWSNEWActiveSkill.CalacSkillDurationTime@0..418`：电势不足10层且无光暗插件时，`BaseStrengthenTime=9` 加0；10～19层加2、20～29层加4、30层以上加6。`ExecuteUbergraph@13112` 调用该函数，`@13144` 把返回值交给 `AddSkillDurationModifyBySlotType`。Native 内部调度未展开；基础9秒以 Num Skill runtime 绑定发布，不以 GP Duration 或 Buff 默认5秒代替。
- `MGE_500490003_SWSNEW_Strengthening` 的默认初始阈值14、下限9、逐次减少1。光暗分支初始13。光能强化 Buff 配置5秒。光暗雷击的独立伤害从武器V2来源引用，不复制攻击力系数。
- 光暗雷击沿用技能5004900，以标准 `skill_variants / operation:modify` 记录。`CalacSkillDurationTime@71/94` 检查 MGE1312081002，无锁定目标分支 `@108` 写入15秒，`@131`返回；基础武器的9秒与预览插件的15秒使用独立通道绑定。CD30秒来自预览GP行，并记录PVE行缺失证据，不借用正式通道。
- `MGE_1001049000_SWSNEW` 的 `AddDamageModifierID1/2/3` 指向 `120100490/491/492`，`ExecuteUbergraph@2547/2918`及第三分支对 `NumericalEffectAppliedEvent` 添加 scoped modifier。初版选定值为11%/22%/33%，正式同ID旧值5%/10%/15%不覆盖。

## 插件

预览编辑源位于 `data/perk-preview/slot-*/*.mdx`，冻结投影由现有 `perks:project --channel preview` 生成。预览只显示 `new` 和 `changed`，不展示未变化条目。普通插件描述恢复完整条件和参数，数值表达式与 `effect_values` 使用 Num Modifier V2；光暗雷击使用标准独立伤害引用。

`scripts/perks/review-s45.ts` 显式读取指定 Content，对 ItemID、PassiveSkill、MGE、完整描述和选定原始行建立关系。逐项依据见 `scripts/perks/s45-review.json`，通用插件字节码快照为 `kismet/test/20261030T080549Z-f4ac361088bc45e3b57a63937e72785d`。

- 弱点汲弹 `1313213001.CustomCD_Hit=0.5`，拒绝描述0.7秒；汲取8秒、5次计数和20秒冷却由对应 Buff / CDO 确认。
- 炽热烙印 `1316223001.AddDuration=0.2`，`ExecuteUbergraph@371` 加1后参与印记生命周期倍率，采用延长20%，拒绝描述100%；后续20次命中、5层、5秒及7%射击加成分别来自 CDO、Buff、Numerical。
- 雷击强化的 `最高伤害提升=3` 是 scoped modifier 的动态系数上限；`120100495_1_0.CoefValue=1.1`，因此最高330%，不能把参数3直接解释成300%。
- 3个既有插件的平衡预览独立冻结：光暗冥河每层25%→50%、致命骨矛40%→70%、纯白之光70%→150%，正式插件内容不变。
- 初版 `UI/UI_Textures/Icons/Weapon/Plugins` 的贴图整批红蓝通道互换：两边共有的483张中，传说插件金框变蓝框、史诗/稀有蓝框变金框；R/B 对调后与正式服逐像素一致（平均误差<1/765）。同批导出的肉鸽插件和武器技能图标与正式服一致，品质值、`ItemQualityTable`、`ClientQualityColorTable` 未变。维护者确认游戏内显示金色，说明运行时还原了通道。18个 `-s45` 图标已按 R/B 对调发布，其中4个与正式服同款核对一致；重新准备时向 `prepare-perk-preview.ts` 传入 `--swap-red-blue`。
- 11个只有占位描述的插件及4个只有临时机制描述的毒皇/冥河插件保留草稿。各自缺口在来源排除记录中，不把名称、旧父类配置或临时文案当作已完成效果发布。

## 反异形装置

`data/weapons/反异形装置.mdx` 为草稿，保留已确认的 Prototype、ASC 和三项独立 Numerical 引用。2026-10-30 原地搜索 `Gauntlet_20020000001` 只找到两项大厅动作和三项插件资产，未找到 Prototype 所指的武器主体蓝图。主动描述仍为占位名称，不能据 `SkillConfigTable_Weapon_PVE` 的同名参数补写机制、武器槽位或效果时长。生产目录、搜索与总览详情链接均不发布该草稿。
