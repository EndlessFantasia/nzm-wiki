# 武器涂装同步

> 状态：active

涂装图鉴分为武器 `/weapons/skins` 和[陷阱](collection-trap-skins.md) `/traps/skins`，各自记忆筛选条件。武器详情页和独立图鉴共用已提交的 `data/weapon-skins.json` 和 `public/icons/weapon-skins/` 图标，页面运行时不读取 `refs/`。站内搜索和掉落物图鉴通过 `?item=<WeaponSkinItemID>` 直达外观。

## 身份链

```text
data/weapons/<slug>.mdx prototype_id
  -> WeaponSkinConnect 中 WeaponVisualSkinType = 0 的原皮行（WeaponSkinPrototypeID 相同）
  -> 同 ItemID 的其他行（涂装）
  -> CommonItemDataTable[WeaponSkinItemID]：Name、Quality、Access、Description、NarrativeDesc、CommonTagIDs、NormalIcon
  -> CommonItemDataTable[WeaponVisualSkinID]：涂装道具身份、缺失的 Access
  -> TagInfo[CommonTagIDs]：典藏、联动系列等标签
```

- `Quality` 2/3/4 对应稀有/史诗/传说，与武器 resolver 一致。
- `WeaponVisualSkinType` ≥ 2 记为特殊外观，排序靠前；含义按数据推断，未找到官方定义。
- `visualItemId` 必须命中已打包的涂装道具（主、次、子类型为 2、8、1）。例如极寒冰神的阳燧巡天在装备行 `20103000039` 没有获取途径，通过道具行 `20801030039` 回查。优先保留装备行已有的获取说明。地图掉落另外要求结算证据，见[掉落物图鉴](collection-drops.md)。
- `weapons` 仅存有武器 MDX 映射的组，按正式发布的猎场或塔防路由生成详情链接。制式枪、最佳拍档等没有 MDX 身份映射的组单列到 `standalone`，以原皮行的物品名称展示。独立图鉴可查外观和原皮，不推断武器详情地址，也不参与战绩武器映射。

## 图鉴筛选与排序

首次打开显示全部涂装。默认按涂装自身的品质、武器图鉴的枪种顺序和武器名排列，同一武器的同品质款式沿用详情页顺序。「按系列」只在同品质内分组。槽位、枪种、元素与武器图鉴共用筛选逻辑，选择只对应一个槽位的枪种时才会切换冲突的槽位。

- 已有武器页的组复用武器解析结果，优先猎场，其次塔防。无需在涂装 JSON 重复维护分类。
- `standalone` 仅在原皮行写入 `classification`。用原皮物品 ID 查 `WeaponItemConfigTable.WeaponType`，用原型 ID 查 `WeaponPrototypeConfig` 模式 0 的 `WeaponAmmoType`，再按标签取 `WeaponAmmoType.Name` 作为槽位。元素由该原型的 `NumericalID` 对应的猎场、塔防 1 级 `ElementType` 交叉核对，两表不一致时生成器报错。
- 武器类型 17 且物品展示类型为「装置枪」的组单列在装置枪槽位，不按弹药标签归为近战，也不补填枪种和元素。

## 上线判定

游戏表没有显式的上线字段。脚本只发布同时满足以下条件的涂装：

1. 涂装行可选、CommonItem 存在且已打包，名称不含「占位符」「绑定」；
2. 装备物品或关联涂装道具的 `Access` 获取途径非空；
3. NormalIcon 已导出为 PNG。

原皮不受第 2 条限制，排在列表第一位；没有任何可发布涂装的武器不输出，原皮也不单独展示。被跳过的条目及原因写入 `MD/_local/weapon-skins/report.json`。缺少 `Access` 的条目可能已上线也可能未上线，需要人工核实后再调整规则。

## 命令

```text
pnpm weapon-skins:check   # 校验已提交产物与 refs 一致，不写文件
pnpm weapon-skins:write   # 重新生成 JSON、PNG 与 WebP，并删除不再发布的图标
```

`public/icons/weapon-skins/` 与 `public/webp/icons/weapon-skins/` 由脚本独占维护，不要手工放入其他文件。
