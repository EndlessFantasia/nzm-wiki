# 普通塔防陷阱的数据与试算

维护范围为正式服普通塔防的 29 个 TowerId 和每个陷阱四个可升级等级。欢乐防线、JTD 和其他分支的前瞻内容各自维护。站点入口为 `/tower-defense`、`/traps`、`/traps/[slug]`、`/tower-defense/tech` 和 `/tower-defense/compare`。

## 数据分工

| 文件 | 职责 |
| --- | --- |
| `data/tower-defense/trap-events.json` | 生成预设补证、攻击动画、曲线关键帧和经核验的蓝图调用参数、偏移。只保留参与判断的内容。 |
| `data/tower-defense/traps.json` | 按 TowerId 保存摆放面、占地、造价、限放数、四级属性、技能参数及来源标识。由 `project-traps.py` 重建。 |
| `data/tower-defense/technology.json` 与 `data/num-modifier-lock.json` | 科技树身份、条件、升级费、数值引用与已审核的属性行。 |
| `data/traps/*.mdx` | 标题、别名、关键词、说明及机制正文。`profile` 只接受 `tower`、`role`、`basis`、`note`。历史视频署名只作阅读参考。 |
| `lib/trap-projection.ts`、`lib/trap-schema.ts` | 校验快照、逐级复核伤害，把说明与同一身份的数值合并。标题、文件名、TowerId 必须一致。 |
| `lib/trap-combat.ts` | 使用同一组条件计算详情、等级表和对比结果。累计花费包括建造和已升各级费用。 |

发布和搜索只读仓库内的投影与正文。位置、价格、范围、伤害、周期和来源不能在文章中覆写。普通难度为默认条件，等级表不计科技。个人输入只影响当前试算和同一标签页的对比。科技方案按赛季保存在本机。

## 身份与取值

1. 从正式服 `refs/Exports/NZM/Content/DataTables/TowerDefense/` 的 `TowerDefenseIDToParamKeyTable` 获取编号。与 `TowerDefenseTrapParamTable` 中 `TD_` 参数行双向核对。`CoinCost` 是建造费，`TrapUpgrades` 给出升级路径和费用。
2. 沿 `TrapSpawnPresetData → AISpawnProperty.AICharacterClass → TowerKey` 读取 `TowerDefenseTowerLevelConfig`。逐级核对角色的 `TowerConfigs` 及 101、201、301、401 四行。分支或编号变化时先复核。
3. 从角色的 `NZAIPassiveSkillComponent.PassiveSkillList` 确认实际挂载的技能。沿父类、弹体事件、具名结算、状态与动画通知追踪数值。某个目录下存在技能文件不能证明它参与了攻击。
4. 先查 `TD_numerical_config_composite` 的同 ID 同等级结算，再查 `numerical_config_monsterskill` 并核对 `numerical_config_composite`。本批普通伤害为 `SpellPower × HpCalScale + HpCalBase`。直伤、持续效果、导弹各走各自的结算行。发现浮动伤害、弱点、暴击或新的分支时停止沿用当前公式。
5. 属性修正逐行检查 `Attributes/AutoGenerate/numerical_modifier_config`、模式覆盖及 Lock 的原始行、操作符、等级、基值和系数。技能描述只辅助识别语义。伤害没有扣除特定敌人的抗性和减伤。
6. 范围沿用资源单位。`BoxExtent` 是组件半尺寸，展示时乘二。`AreaHalfSize` 按技能原值单列。组件球半径、等级配置范围、爆炸半径和实际命中范围分别保留，不能互相替代。

### 需要留意的身份

- 火墙对应“火焰发射器”，地刺对应“突刺陷阱”。狂风预设对应 `TD_TrapStorm`，角色默认参数名继承了 `TD_LaserStorm_110`。使用预设、技能和等级键核对。
- 死亡光线为 `TD_DeathRay_360`，其 `Tower_DeathRay` 预设指向 `BP_AIChar_17735031_DeathRay`，角色属性编号为 `17737031`，技能使用 `1773703101_1`。本地导出缺这一份预设时可使用同一正式服预设的定向采集记录。其他预设缺失直接报错。
- 战防炮第四级升级路径与角色配置都指向 401。唯一的 `TD_TrapSentryGun91_401` 行内 `UpgradeKey` 为 402，没有独立的 402 行。暂用 401 行进行条件试算，保留冲突标记。若出现另一行或路径变化，需要重新核对。

## 日常校验

从仓库根目录执行。Python 侧只需标准库。正式服导出、字节码库和补充采集均只供维护时使用。

```powershell
# 普通检出和 CI 均可执行
pnpm test:traps

# 有正式服导出时重新投影并逐字节核对，不写站点内容
python -B scripts/tower-defense/check-traps.py

# 独立沿生成预设核对 29 个角色、价格、等级键、耐久和攻击力
python -B scripts/audit-trap-sources.py --output MD/_local/trap-audit/identities.json
python -B scripts/tower-defense/check-traps.py --audit MD/_local/trap-audit/identities.json
```

第一条测试检查四级向量、结算、图标、正文、科技门槛、条件试算与搜索。第二条复算科技树与全部陷阱，使用已提交的事件投影。它不验证本地原始字节码。涉及新包、动画、技能执行流、状态覆盖或预设变更时，继续执行完整核验。

## 定向更新原始证据

先读 [Toolkit 接入](nzm-toolkit.md) 和 [字节码参考库](kismet-evidence.md)。只原地读取正式服目标资产。手工核对数据集、容器和默认对象。相同技能在不同快照里重复出现时，只传本轮采用的那一份。工具版本、来源环境或默认值冲突时，先查清差异。

```powershell
# 从当前角色和技能引用得到所需资产清单
$selection = python -B scripts/tower-defense/trap_events.py --list | ConvertFrom-Json
$selection.support
$selection.scripts
```

当前清单包含一个生成预设、八段攻击动画、两条曲线及 24 个技能。普通 JSON 的输出目录须包含 `NZM/Content/`，在其下保留虚拟路径，并用 `.json` 替换 `.uasset`。如果从零恢复且本地缺少死亡光线的预设，先定向导出 `NZM/Content/AIBehavior/ZhanQiBehavior/EnemyPreset/Tower_DeathRay.uasset`，再给 `--list` 传入 `--support <导出目录>/NZM/Content`。

以下命令使用项目固定工具版本，普通导出接口接收去掉扩展名的虚拟路径。使用其他已核对的工具版本时按对应接口传参。不要把本机历史容器排除项作为新版本的通用规则。

```powershell
. ./scripts/nzm-toolkit-path.ps1
$toolkit = Get-NzmToolkitRoot
$dest = "MD/_local/trap-audit/" + [guid]::NewGuid().ToString("N")
$keys = $selection.support -replace '\.uasset$', ''
& (Join-Path $toolkit 'tools/dump-json.ps1') -Workspace $PWD.Path -Assets $keys -Output $dest
& ./scripts/inspect-nzm-bytecode.ps1 -Assets $selection.scripts -Dataset unknown -SourceLabel '普通塔防技能复核'
```

将本次产生的快照目录传入 `--snapshots`，可指定多个互补目录。`unknown` 只表示原始采集尚未标注环境。必须另行确认正式服来源，再检查清单 SHA-256、角色和技能默认值、执行分支、参数和回调入口。工具输出路径、完整蓝图、原始快照和本地审计 JSON 不入库。

```powershell
$support = "$dest/NZM/Content"
$snapshots = @('kismet/unknown/<本次快照目录>')
python -B scripts/tower-defense/check-traps.py --support $support --snapshots @snapshots
```

确认变化后分步更新。只改正式服属性表时可以跳过未变的事件采集步骤。技能改名、执行偏移变化、新增塔或多分支升级均需先审阅脚本中的身份与模型。

```powershell
python -B scripts/tower-defense/trap_events.py --support $support --snapshots @snapshots --write
python -B scripts/tower-defense/project-tech.py --write
python -B scripts/tower-defense/project-traps.py --write
python -B scripts/tower-defense/check-traps.py --support $support --snapshots @snapshots
pnpm test:traps
git diff --check
```

## 计算示例与边界

所有 DPS 使用该场景的计入伤害除以对应时长。保留计算精度，最后统一格式化。输入的实测时间只影响试算，重置后恢复配置推算。

| 场景 | 默认计算与可调条件 |
| --- | --- |
| 破坏者、歼灭者 | 破坏者在同一位置执行两次范围结算。歼灭者在 −245、0、245 三处结算。按同一目标被覆盖的次数相乘。二者默认从动作开始计冷却，可切换到发射通知或动作结束。净水大炮也支持切换。 |
| 地刺、毒刺 | 默认计入 3 秒动作冷却和 1 秒动画。毒刺继承地刺的直伤结算，另加持续毒伤。首次附着即结算，持续时间刷新且周期不重置。连续攻击时若周期短于毒伤时长，按平均每轮跳数折算，避免重复计入跨轮尾段。 |
| 火墙、火焰炮台 | 直伤与灼烧分开。火墙在 `AddBuffByName` 覆盖为 2 秒，火焰炮台为 4 秒。火墙从喷火开始计段，在攻击终点前截止。火焰炮台的直伤频率未确定，默认一次直伤和一次完整灼烧。可以按观测值分别调整。 |
| 激光发射器、激光箭、狂风 | 发射器按起始即命中的半开窗口计段。激光箭存在 `FilterTickTargetActor`，等待首次检测后有四个检测机会，默认对单命中一次。狂风只计攻击执行流串联的三次伤害。 |
| 高能激光 | 每趟包含等级冷却、蓄力和扫描。三束分开计数。定时器以一个间隔后首次检测为假设，去程每束 10 次，回程 11 次，实际覆盖取决于位置。 |
| 天启、死亡光线 | `LaserCD` 与 `LaserDamagePeriod` 是独立字段。两份技能均未写入后者，首跳时机也未确认。原生回调传入的 `DmageScale` 不能直接取曲线值。保留单束基础伤害、光束上限与启动等待，间隔和 DPS 默认留空。仅在填齐实测间隔和倍率时试算该阶段的单束 DPS。 |
| 天网 | 射线按 `TickInterval` 计算，联动爆炸独立用各自倍率和冷却。`GetConnectAttackRatio` 的实际结果可通过倍率输入试算，不能直接乘到爆炸上。 |
| 自修复磁暴塔、修理站 | 磁暴塔父技能等待后启动恢复，立刻结算一次，循环按最大耐久的 3% 每 0.5 秒结算。`PassiveRecoverHealthRatioAdd` 与维修效率科技分开。修理站按 `LevelRepairValues` 列出单次维修，填入实测间隔才换算速率。 |
| 诱捕、弹板 | 诱捕摧毁爆炸的范围取 `NZAOEGlobalConfigTable` 中 1771203102，伤害使用另一条结算行。两种弹板的眩晕分支显式传入 0.5 秒，不能套用通用状态的默认持续时间。 |
| 暴风之眼、聚能炮 | 蓄力后发射并进入冷却。暴风之眼首目标与链式伤害分列，连接增幅逐档查修正，连锁按逐跳衰减估算。 |
| 战防炮、智能枪塔 | 战防炮按机枪持续射击与独立导弹齐射折算。智能枪塔根据 170000014 至 170000017 修正链和复制倍率交叉核对，弹匣耗尽时进入冷却。只有输入武器参数才能计算整匣 DPS。 |
| 浮游雷、泡泡陷阱 | 浮游雷默认按一枚对应一个攻击窗口，储备耗尽后可分别试算并行和依次恢复。泡泡陷阱按每级充能时长计算，不计等待破裂的空档。 |

遇到原生 C++ 函数、目标过滤、动作与冷却重叠、额外倍率或计时边界没有足够证据时，在对应正文及试算提示中写明条件。新增实战记录须注明关卡、难度、科技、目标、等级、连续命中次数和观测时长。

## 挑战科技

通关任意塔防地图的炼狱难度后解锁。只在挑战难度配置词缀后生效，说明见 `HelpHintConfigTable` 的 `100000804`。常规页面默认选择普通塔防。

1. `Tower/TDTechPointTable` 与 `TowerDefense/TowerDefenseTechInGameTable` 按 PointId 关联。三路各 15 层，累计点亮门槛为 0、3、6、12、16、22、26。前置检查必须从空集合重放，防止两个未解锁的节点互相计数。科技值取自 `GlobalConsumptionTable` 的 `45210010003` 消耗项。
2. `scripts/tower-defense/project-tech.py` 追到 MGE 类默认值、父类和子效果，并逐行核对 Numerical 与已提交的 Lock。默认只校验，确认变化后加 `--write` 更新 `data/tower-defense/technology.json`。同一普通陷阱的三次升级费用从 `TrapUpgrades` 取得，当前各为 4000、7000、10000。基础建造价来自各自的参数行。
3. `lib/trap-tech-data.ts` 在服务端按引用解析操作、属性、等级和系数。客户端只接收节点、作用条件与已核验的值。不要从科技说明或其他模式反推当前数值。
4. `BP_MGE_TechForTowerBase` 的 `ExecuteUbergraph` 在 @1963 检查位置和占地，@2113、@2163 检查目标参数名单，@2493、@2545 把单一目标并入名单。@1500、@1536 给此次修正传入 0。墙壁科技还需查父类默认位置。颜色和状态都不能替代目标判断。

| 规则 | 试算与证据边界 |
| --- | --- |
| 攻击力 | 塔防 Attack 行按同类加算试算。暴风之眼连接增幅与科技暂按加算。均未扣除敌人抗性，也不推及其他 B2 属性。 |
| 地刺锐化 | `1505501060` 限 2、13、18、19、24、25、27 号目标，含浮游雷与激光箭。 |
| 异常增幅 | `1505501059` @52 查词缀 20376，@10 切换目标占地。常规四格，逆行条件改单格。`1505016011` @111、@537、@944 检查指定状态或标签，@646 添加此次修正。默认关闭，多个状态只计一次。 |
| 毒性沉积 | `1505990012` 通过子效果 `1505990112` 把毒刺状态切换为 `TrapStinger_Talent`。最多三层，默认一层。叠层上限来自状态行。`bMagnitudesFactorInStackCount` 为假，按层数线性相乘仅是可选假设。 |
| 墙垒增压、光束续能 | 作用于 AttackDurationRatio。光束续能只指向 `TD_DeathRay_360`（29），配置持续时间由 7.1 秒折算至 9.23 秒。`GA_DeathRay` 激活后等待 3 秒才调用 `StartLaserLogic`，尚未确认原生计时器是否包含这段蓄力。有效照射时长、整轮段数和含蓄力 DPS 留空。 |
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

## 发布前检查

- `pnpm test:traps` 和 `git diff --check`。新增陷阱还需核对 PNG、WebP、别名、科技目标和站内涂装关联。
- 修改索引、加载逻辑或路由时执行 `pnpm sync` 与 `pnpm build`。在无本地导出的检出目录检查搜索、站点地图、canonical 和带 basePath 的资源链接。
- 在 PC 和小屏视口检查详情的四级表、解包依据、条件输入、加入对比、科技切换和刷新恢复。基础表始终保持普通难度的默认条件。
