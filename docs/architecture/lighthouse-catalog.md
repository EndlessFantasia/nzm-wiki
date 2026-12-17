# 灯塔保卫战图鉴

状态：active。

`/lighthouse` 独立展示 S4.5「灵笼·灯塔保卫战」。入口由 `NewEntranceInfoTable[2001174]` 指向 `LC02_LightTowerDefense`，使用 `RogueAffixesId=2006201`。卡池来源是 `LightTowerRoguelikeWeaponModTable`，不能用超限的 `HuntingGroundRoguelikeWeaponModTable` 代替。

2026-12-17 正式版在同一 Content 下对照灯塔与超限表。九张共用卡的措辞不同，逐项核对被动身份并固定两份文本的摘要。图标引用未变，保留已有发布图片。拾弹随行从 `MGE_1317146001` 默认对象读取 NumericalID 112044004。不屈求生的 `MGE_1317141001` 在 @728 等待 5 秒，经 @30、@35 结束免死，@68 再等待 120 秒，@123 跳回 @15 执行 ReActive。不能把默认对象的 5 秒直接当作重新激活间隔。

`data/lighthouse/catalog.json` 拥有冻结发布投影，`mode: lighthouse` 标明玩法身份。共用现有卡片、筛选和羁绊组件；页面、搜索与详情只读取该投影，不从当前超限卡池或 refs 回填。相同卡片 ID 的羁绊搭配可以不同。乘区来源使用独立的 `lighthouse-card / lighthouse-bond` 类型与显式赛季，组件传入 `sourceMode="lighthouse"` 和投影赛季，不借用超限来源。

维护入口：

```powershell
pnpm exec tsx scripts/lighthouse/project.ts --content-root <正式服Content> --against <正式服Content> --bytecode <正式服Kismet快照> --updated-at YYYY-MM-DD --write
pnpm exec tsx scripts/lighthouse/providers.ts --write
pnpm num-modifier:project
```

生成器只导入可显示的灯塔卡片及实际关联的羁绊。沿用卡须比对已审 Numerical、CDO 和已消费配置行；新卡与新羁绊由 `scripts/lighthouse/review.ts` 明确审定，数值通过 V2 表达式读取选定 Numerical。硬编码值核对指定蓝图的调用参数；CDO、Buff 参数读取同版配置。执行快照必须来自本次选定版本，不能只按文件时间选取。缺少输入时直接失败，不从其他版本补值。

`numerical.json` 保存引用行，`evidence.json` 保存来源哈希、引用和缺口。服务端抽取权重、升级概率和重抽费用尚无证据，不继承超限规则；未核验的新卡细节不填推测值。现行 Numerical 与描述冲突及未显示的参数列在 `evidence.json`。

本次维护者明确要求这8张新卡与4个新羁绊直接展示游戏内描述，不附加核验提示。8张卡片（血契狂躯、折射跳弹、破绽飞刃、天诛标记、连锁索命、拾震成环、拾弹随行、元素噬魂）采用本版灯塔表的 `OverrideDesc`；血怒、疾风连、灵能、储钱罐的12个档位沿实际 Passive → MGEId/TextID 唯一匹配 BD 描述表。`evidence.json.displayDescriptions` 冻结原文与来源，生成器重跑保持该展示选择。该明确要求仅覆盖这些内容的页面文案，既有 Numerical 选定行、配置证据和乘区关系继续独立维护；页面不显示核验提示，灯塔详情也不显示未知适用范围的提示区。

补充执行证据按完整快照 manifest 与文件哈希核验，不能与主快照重复声明同一 MGE。新增摘要中的常量使用精确函数、语句偏移、调用及参数位置检查；独立伤害系数取实际结算入口连接的 `numerical_config_composite` 行，原行冻结在 `evidence.json.damageRows`。破绽飞刃核验子类继承及无组件覆写后读取父类的 Damage 结算与弹射组件；不从飞刃名称猜 NumericalID。折射跳弹调用当前武器的模拟射击，不建立虚构的独立伤害行。

`providers.ts` 离线消费已审核的 `selections` 与羁绊档位身份，用现有 Resolver 派生伤害分面。195张卡片与全部实际羁绊档位逐项登记来源或排除；功能属性与新伤害事件不能当作伤害倍率。`getLighthouseModifierResolver()` 只读取灯塔选定行，赛季不匹配、缺行均失败，不回落正式或其他预览 Lock。来源目录、运行时投影和页面双向链接保持相同身份；`multiplier-index:check` 同时检查灯塔覆盖与来源新鲜度。属性身份可确认但动态叠层有缺口的来源仍可索引分面，不由徽章发布最终倍率。

当前保留的主要执行边界：血契狂躯与血怒生命上限的 B5 公式；血怒治疗速率/间隔的实际单位；灵能原始充能单位与额外可储存次数的换算；连锁索命调用10目标与感染配置4目标的最终优先级；元素噬魂的 Native ModifyBuffStack 类型语义和最终层数；疾风连特殊战术道具的独立伤害。灵能4件套的 `UseTime1/2` 是释放次数计数，成功结束技能且恢复可充能后按 `ChargeEnergy × 次数` 返还，不能写成释放瞬间固定返还或按使用时长返还。

新羁绊图标通过 `WeaponModSetTable.SetSimpleIcon` 定位 PaperSprite，按照 `BakedSourceUV`、`BakedSourceDimension` 从其引用的 `T_Bonds_0_0` 图集中裁出，不根据名称猜坐标。配置颜色取同条目的 `SetColor`、`InactivateSetColor` 对应 `NZSlateColorStyleInfoDataTable` 行。`bond-artwork.json` 拥有四组新羁绊的展示资源与颜色，`artwork-evidence.json` 保存源哈希、裁切与颜色行；共用卡片、筛选及羁绊组件通过此投影显示。

仅导出这张选定图集时，`scripts/export-ui-textures.ps1 -Texture2DSpriteAtlas` 显式注册其 Texture2D 序列化类型，并开启严格解析；不扩大资产选择。解码后的图集留在 `MD/_local/`。使用 `scripts/lighthouse/project-artwork.ts --content-root <Content> --atlas <已解码图集PNG> --manifest <解码器images.jsonl> --write` 核对导出哈希、裁切和透明度，生成四组 PNG／WebP 与颜色投影，然后重新运行卡池生成器同步标签图标。证据保留容器名称、ReadOrder 和原始像素载荷哈希。

验证采用 `lib/lighthouse.test.ts`、`scripts/lighthouse/providers.test.ts`、相关组件检查与生产构建，并检查 PC／移动端筛选、羁绊跳转和详情返回。
