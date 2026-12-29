# 塔防陷阱、挑战科技与伤害试算

适用于 `/tower-defense`、`/traps`、`/traps/[slug]`、`/tower-defense/tech` 与 `/tower-defense/compare`。正式条目、等级数据和机制说明由 `data/traps/*.mdx` 维护。站点运行和构建只使用仓库内的内容与已锁定的数值。

## 内容结构

- `lib/trap-schema.ts` 校验 frontmatter。每个正式条目的 `profile` 包含塔防身份 `tower`、主要用途 `role`、统计口径 `basis`、工作表单元格 `source`、试算提示 `note` 和计算参数 `model`。有证据时填写耐久 `hp` 和单种限放数 `limit`。表内未记录耐久时，沿 TowerKey 对照 MaxHealth 并加 `hpSource: 配置`。配置值不能用来断定敌人会攻击此陷阱。价格单位为金币，范围单位为格，时间单位为秒，比例用小数表示。
- 每级变化的字段按 1 至 4 级给出四个数。各级一致的字段在模型允许时使用单值。缺失周期用 `null`，保留单轮伤害并允许输入实测周期。带“前瞻”标签的独立条目可保留原 MDX 表格，未核验的模型不参与试算。不要用体验服数值补齐正式条目。
- `lib/trap-combat.ts` 负责生成等级表和各场景的公式。单段伤害、段数、冷却、攻击时长分别存储。整轮伤害、周期折算、累计造价和每千金币 DPS 从原始参数推导。正文解释触发、落点、刷新和限制，避免另抄一份数值表。
- 详情与对比使用同一套计算和输入组件。基础表始终按普通塔防的默认条件显示。科技方案按赛季保存在本机，最多四个独立对比条件仅保留在当前标签页。清空对比不会清除科技加点。

## 数据口径

- 正式服来源为 `refs/Exports/NZM/Content/`，只读。欢乐防线的 `JoyTowerDefense`、`JTD` 技能不能混入普通塔防。
- 本次发布基准为《未来测评.xlsx》的 **陷阱数据** 工作表。按用户最新要求，表内价格、伤害、耐久、间隔及机制记录优先于 refs；未使用其他工作表。在来源注释中记录具体单元格，文件所在个人目录不写入共享代码和文档。
- 等级攻击力不自动等于单次伤害。必须检查伤害结算系数、固定值、调用次数、临时修正、持续伤害及目标过滤。
- refs 用于补充工作表未覆盖且不冲突的机制、摆放面及属性。表格与 refs 冲突时采用表格，配置差异可留在来源注释中，不以缺失原生实现为由阻止发布表格数据。此口径仅适用于本次陷阱页面，不改变武器或插件的 Numerical 规则。
- 配置、实测记录、公式假设分别说明。表格公式采用的分母不等于独立实测周期；不能为了得到某个 DPS 随意增加后摇或隐藏增伤。
- 普通等级表不叠加科技和词缀。计算带增益结果时，先检查实测输入是否已经包含增益，防止重复计入。

## 身份与结算链

1. `DataTables/TowerDefense/TowerDefenseIDToParamKeyTable.json`：TowerId → 参数行。
2. `TowerDefenseTrapParamTable.json`：参数行 → 建造价格、摆放面、TrapSpawnPresetData。
3. `AIBehavior/ZhanQiBehavior/EnemyPreset/`：生成预设 → AICharacterClass。
4. 角色默认对象的 `TowerKey` → `TowerDefenseTowerLevelConfig.json` 对应四级的 SpellPower、MaxHealth。
5. 角色技能、父类、弹体事件 → 实际调用的 SettlementID、ModifierID、Buff 名称。
6. `DataTables/numerical_config_monsterskill.json`、`Attributes/AutoGenerate/numerical_modifier_config.json` 和 Buff 表 → 结算系数及修正。
7. 技能执行链、动画通知、周期定时器、过滤和结束回调 → 命中次数、持续伤害刷新及完整周期。

名称不等于身份。例如火墙对应源表“火焰发射器”，地刺对应“突刺陷阱”；激光箭与浮游雷的资源目录都出现 `17727031`，必须结合角色的 TowerKey 区分。

## 可重复提取

基础映射、候选属性与等级表对照可在本地运行。后两条校验使用 PyYAML，指定工作簿时还需要 openpyxl。工作簿路径由维护者在本机提供，无需复制到仓库。

```powershell
python scripts/audit-trap-sources.py --output MD/_local/trap-audit/refs-identities.json
python -B scripts/tower-defense/check-traps.py
python -B scripts/tower-defense/check-traps.py --audit MD/_local/trap-audit/refs-identities.json --workbook '<本地工作簿路径>'
```

审计脚本仅输出候选证据，遇到缺失的生成预设时保留 `missingPreset` 记录。目录下的技能可能包含皮肤、欢乐防线变体或不执行的默认字段。出现某个引用不代表运行时一定使用它。遗漏字段也可能从父类继承，不能当成零。

校验脚本检查 28 个 TowerId 对应的摆放面、占地、限放数及造价差异。指定 `--audit` 后按预设与角色身份链检查 112 行耐久。指定工作簿后，逐项核对 112 行等级数据及价格、射程，共 348 个单元格。地刺、毒刺与泡泡陷阱按表内 400 金币，配置分别为 600、600、500。歼灭者一级周期 P3 的 `w` 作为缺失处理，智能枪塔一级 AA3 的 `85%%` 按 85% 读取。校验不会改写 MDX。

需要执行顺序时，使用已安装的 FModel CLI 程序集读取蓝图字节码：

```powershell
& scripts/inspect-nzm-bytecode.ps1 -Assets @(
  'NZM/Content/AIBehavior/ZhanQiBehavior/17708031_DestroyerTurret/Ability/GA_DestoryerTurrent_Shoot.uasset'
)
python scripts/summarize-nzm-bytecode.py '<返回的 JSON 路径>' --function ExecuteUbergraph
```

该脚本需要兼容现有 .NET 程序集的 PowerShell 环境和本地 FModel 游戏配置，支持 `-AssemblyPath`、`-ProfilePath`。不构建或修改 FModel，不打印或保存凭据，输出进入被忽略的 `kismet/<环境>/<快照>/`。环境用 `-Dataset` 声明，默认 `unknown`，详见[字节码参考库规范](kismet-evidence.md)。

新增导出必须核对相关默认值与 refs 是否一致，再用于补足原有证据。字节码摘要保留语句偏移，但不是完整反编译器；分支跳转、回调入口和函数参数需结合原始 JSON 确认。原生 C++ 函数没有蓝图实现时，明确记录该函数边界，不能把“已读字节码”等同于“所有机制已还原”。

## 已核实的计算示例

- 破坏者：等级攻击力 × 结算系数 1 × 同位置两次 AOE。两次调用由执行流确认，而非把 Numerical 系数改成 2。
- 歼灭者：沿 −245、0、+245 三个落点循环结算，三次均命中才计算三份伤害。
- 自修复磁暴塔：父类每 0.5 秒按最大耐久 3% 恢复，持续速率为 6%/秒；启动时还有立即结算。
- 火墙：调用 AddBuffByName 时将持续时间覆盖为 2 秒，不能只读取 Buff 表的默认 4 秒。
- 高能激光：三发射点独立检测；完整循环包含等级冷却、3 秒蓄力和正反扫描动画。每束实际命中数仍受位置及边界计时影响。
- 智能枪塔：170000014—170000017 修正链得到 85% / 100% / 120% / 150%；当前页面按指定工作表发布 85% / 100% / 120% / 145%，配置值仅作来源对照。

工作表位置记录在 `profile.source`，补充配置和字节码证据保留在 MDX 注释中。正文优先呈现玩家需要的伤害、周期与使用方式。原表自带的存疑、缺失值及公式假设应简短说明。DPS 可按表内伤害和周期推算，不能冒充新增实测，也不能凭空补出表中没有的最高倍率或恢复调度。

## 挑战科技

通关任意塔防地图的炼狱难度后解锁。只在挑战难度配置词缀后生效，说明见 `HelpHintConfigTable` 的 `100000804`。常规页面默认选择普通塔防。

1. `Tower/TDTechPointTable` 与 `TowerDefense/TowerDefenseTechInGameTable` 按 PointId 关联。三路各 15 层，累计点亮门槛为 0、3、6、12、16、22、26。前置检查必须从空集合重放，防止两个未解锁的节点互相计数。科技值取自 `GlobalConsumptionTable` 的 `45210010003` 消耗项。
2. `scripts/tower-defense/project-tech.py` 追到 MGE 类默认值、父类和子效果，并逐行核对 Numerical 与已提交的 Lock。默认只校验，确认变化后加 `--write` 更新 `data/tower-defense/technology.json`。同一普通陷阱的三次升级费用从 `TrapUpgrades` 取得，当前各为 4000、7000、10000。基础建造价由各自 MDX 提供。
3. `lib/trap-tech-data.ts` 在服务端按引用解析操作、属性、等级和系数。客户端只接收节点、作用条件与已核验的值。不要从科技说明、旧测评的加成示例或其他模式反推当前数值。
4. `BP_MGE_TechForTowerBase` 的 `ExecuteUbergraph` 在 @1963 检查位置和占地，@2113、@2163 检查目标参数名单，@2493、@2545 把单一目标并入名单。@1500、@1536 给此次修正传入 0。墙壁科技还需查父类默认位置。颜色和状态都不能替代目标判断。

| 规则 | 试算与证据边界 |
| --- | --- |
| 攻击力 | 仅对已审阅的塔防 Attack 行采用 P30、Q30、T30 等公式的同类加算。暴风之眼连接增幅与科技暂按加算。均未扣除敌人抗性，也不推及其他 B2 属性。 |
| 地刺锐化 | `1505501060` 限 2、13、18、19、24、25、27 号目标，含浮游雷与激光箭。 |
| 异常增幅 | `1505501059` @52 查词缀 20376，@10 切换目标占地。常规四格，逆行条件改单格。`1505016011` @111、@537、@944 检查指定状态或标签，@646 添加此次修正。默认关闭，多个状态只计一次。 |
| 毒性沉积 | `1505990012` 通过子效果 `1505990112` 把毒刺状态切换为 `TrapStinger_Talent`。最多三层，默认一层。带毒重击去掉本轮直伤，上轮被提前结算的毒伤不重复计入。 |
| 墙垒增压、光束续能 | 作用于 AttackDurationRatio。延长持续时间未必改变命中段数，可输入实测段数和间隔。后者只指向 `TD_DeathRay_360`（29），缺生成预设证据，不新增页面，也不给天启或天网加成。 |
| 制空灼痕 | `1505016009` @215 判断飞行目标、@294 添加 `TrapSlowDownBranch`。采用 `170000006_1_0` 的 SpeedScale 修正参数 −0.2，持续 3 秒。没有实测最终减速幅度。 |
| 金币 | 资源精炼每点减少 50 建造费。节能模组由 `191110132_1_0` 和 `191110149_1_0` 给出每局前两次升级各省 1000。对比按每台独立优先获得优惠估算，不能合计为整套阵地的实际花费。 |

## 科技图标

六个独立图标来自正式服 `UI/UI_Textures/Icons/TowerDefenseTechnology`。另 13 个按对应 PaperSprite 的 BakedSourceUV、BakedSourceDimension 和 BakedSourceTexture 取图。当前 UV 对应 pakchunk23 的 Sprite 与 pakchunk26 的 `TexGen/T_TowerDefenseTechnology_0_0` 底图，不混用其他版本的同名 Sprite。

通过 [Toolkit](nzm-toolkit.md) 只读取目标图集与必要配套资产。当前 2048 × 2048 图集的首级 PF_BC7 数据在 .uexp 偏移 6801，长度 4194304，SHA-256 为 `e2ecd2e2ed1afa20b28b3c5c040cf74289864c68f0bd2001a4e6e7b52cdd59a3`。如使用 `scripts/decode-ui-textures.py` 解码，两个工作目录都放在 `MD/_local/` 下。图集变化时重新核对 UV、尺寸与版本。

```powershell
python -B scripts/tower-defense/project-tech.py
node scripts/tower-defense/tech-icons.mjs '<本地解码的图集.png>'
```

图标脚本默认比对 19 个 WebP，确认来源与裁切后加 `--write` 更新。站点不加载完整图集。

## 验证

运行 `pnpm test:traps`，用与 `lib/mdx-options.ts` 相同的 GFM、数学公式和 KaTeX 插件解析全部陷阱，检查 frontmatter、各等级数据、图标、科技门槛和场景运算。该测试不依赖工作簿或游戏导出。

检查详情页实际返回和渲染结果，并在 PC 与手机视口确认表格横向滚动、正文和属性卡无明显溢出。最后执行 `git diff --check`。只有路由、MDX 加载或生产构建流程改变时，才按项目验证策略追加生产构建。
