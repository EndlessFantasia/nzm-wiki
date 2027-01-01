# 正式服角色图鉴

在仓库根目录执行以下命令。第一条只检查已生成的 JSON 和 WebP，后两条需要只读的正式服 `refs/Exports/NZM/Content/`。

```powershell
pnpm exec tsx --test scripts/collections/characters.test.ts
pnpm exec tsx scripts/collections/characters.ts
pnpm exec tsx scripts/collections/characters.ts --write
```

生成器只写 `data/collections/characters.json` 和 `public/webp/collections/characters/<ItemID>.webp`。可选角色或形态增减、旧图残留时会停止，先核对身份、立绘和分组，再更新脚本中的 `families`。站点无需读取本地参考表。

## 身份与范围

- 从 `DataTables/LuaDataTable/DefaultRoleInfoTable` 取 `bUserSelectable` 为真的角色，展开自身 ID 与 `RoleVariant`。这代表客户端配置为可选，无法据此确认当期销售或服务器开放状态。当前有 28 条，包含未列入 `CollectionSystem/CollectionTable` 的克里格、艾玛。排除 BOT、不可选的预留角色及同模型时限道具。
- 用 `LuaDataTable/RoleVariantTable.AvatarID` 连接 `System/Items/CommonItemDataTable.ItemID`、`ItemModelID` 和 `Avatar/Character/NZAvatarModelConfig_Character`，用 `RolePropId` 回查所属角色。精绝女王和幽魂骑士各有两个模型和独立物品 ID，展示名用模型说明补上「遮脸」「戴头盔」，获取信息归属主角色。共 30 款外观。
- 图鉴展示层将精绝女王、幽魂骑士的双形态各合并为一张卡片，详情内切换形态；30 条原始外观记录仍保留，列表显示 28 款，原物品 ID 的直接链接和按形态名称搜索仍有效。新双形态须明确核实并维护 `lib/collection-catalog.ts` 中的形态映射，不能仅凭同名、同品质合并。
- 角色表没有覆盖全部同名角色的原皮关系。`CharacterPersonality/RoleSkinInfo` 为空，旧 `SkinItemTable` 的 16 个 ItemID 均无对应物品。按角色名与故事人工分成 23 组，每组首条作为图鉴原版。金战云、贝拉选无后缀版本，安琪儿、茉莉、悦分别选血色蔷薇、心动序曲、无垢之春。保留「T0·白月魁」全名，依据 `ActivityCenter/CollectorGuide/CollectorGuideTaskTableRow.TaskDesc` 归到白月魁。
- 名称用 CommonItem 与角色表交叉核对。收藏表中「茉莉·光音漫游」「黑寡妇·麻辣教官」「玥·无垢之春」分别对应「茉莉·心动序曲」「黑寡妇·战术迷彩」「悦·无垢之春」。

## 文案与图片

- `Quality` 关联 `LuaDataTable/ItemQualityTable.QualityName`，`CommonTagIDs` 关联 `TagInfo.TagDesc`。没有标签时保留空数组。`story` 来自物品的 `NarrativeDesc`。当前物品的 `Description` 均为空，`description` 用人工核对默认立绘后写的外观说明。
- `access` 保留物品 `Access`，再通过 `Store/StoreGoodsDataTable.prop_id` 与 `Store/StoreRecommendDataTable.item_id` 补充同名商城说明。七实赠礼无商品 ID，单独核对推荐行 49 与茉莉·心音回响。途径包含历史活动，数组中的补充说明可能描述同一途径。
- `RoleVariantTable.DefaultCard` 中的 `CardType = 1` 指向 `CharacterPersonality/RoleCard.StaticImagedPath`。按所属角色校验立绘，幽魂骑士两张卡的 `BelongedRoleID` 均指向戴头盔形态，按各自的默认卡区分。其他可选名片画面不单列为皮肤。
- 直接将 604×944 透明 PNG 转为同尺寸 WebP，保留原图通道顺序。更新时对照原图与分享图检查肤色、发色、服饰和变体，尤其注意红蓝互换、透明边缘和同图误用。
