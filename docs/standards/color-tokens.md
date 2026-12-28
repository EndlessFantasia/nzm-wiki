# 标准化配色与语义 Token 规范

> 状态：active

全站中性底色、边框、文字与游戏语义色统一由 `app/globals.css` 的 `:root` 和 `@theme inline` 维护，业务页面与组件通过语义工具类消费，不再散落硬编码色值。

## 单一数据源

- **定义位置**：`app/globals.css`（`:root` 声明 CSS 变量，`@theme inline` 导出为 Tailwind v4 颜色工具类）。
- **调色原则**：未来调整整体底色深浅或接入浅色主题（如 `html[data-theme="light"]`）时，只修改 `:root` / 主题选择器下的变量映射，不逐页修改业务组件。

## 语义 Token 速查表

### 1. 表面阶梯（Surface）

全站暗色表面采用纯中性石墨色相（无蓝紫偏色），按 `外壳 < 画布 < 轻凹槽 < 卡片 < 控件 < 悬停 < 选中` 逐级递增，避免面板倒挂、黑洞挖穿感与发雾灰感：

| CSS 变量 | Tailwind 类 | 当前暗色值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| `--surface-1` | `bg-surface-1` | `#111112` | 站点外壳（侧栏、顶栏、移动端导航抽屉） |
| `--canvas` / `--background` | `bg-canvas` / `bg-background` | `#141415` | 页面主画布底色 |
| `--surface-inset` | `bg-surface-inset` | `#151516` | 轻凹槽面（卡片内的搜索输入框、立绘底槽、分段控件底轨） |
| `--surface-2` | `bg-surface-2` | `#1c1c1d` | 一级容器（筛选区外框、卡片、武器详情/技能面板、搜索与命令弹窗） |
| `--surface-3` | `bg-surface-3` | `#242426` | 控件表面（筛选按钮、常规按钮、导航当前项、表头底色） |
| `--surface-hover` | `bg-surface-hover` | `#2c2c2e` | 控件悬停面 |
| `--surface-active` | `bg-surface-active` | `#363638` | 控件选中态（筛选已选、分页/模块当前项） |

### 2. 边框阶梯（Line）

使用中性半透明细线替代实色硬灰（原 `#3f3f46`），在不同明度表面上自动保持克制清晰的边界：

| CSS 变量 | Tailwind 类 | 当前暗色值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| `--line-subtle` | `border-line-subtle` | `rgb(255 255 255 / 7%)` | 弱分割线（表格行线、面板内部分区线、弹层分隔线） |
| `--line` | `border-line` | `rgb(255 255 255 / 11%)` | 标准结构边框（侧栏/顶栏边、卡片、筛选框、表格外框、输入框） |
| `--line-strong` | `border-line-strong` | `rgb(255 255 255 / 18%)` | 交互悬停边、强调容器边 |
| `--line-active` | `border-line-active` | `rgb(255 255 255 / 28%)` | 按钮/筛选项/模块标签的选中边框 |

### 3. 文字阶梯（Foreground）

| CSS 变量 | Tailwind 类 | 当前暗色值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| `--foreground-strong` | `text-foreground-strong` | `#ffffff` | 页面主标题、卡片标题、核心数值、选中态高对比文字 |
| `--foreground` | `text-foreground` | `#ececef` | 默认正文、表格主内容 |
| `--foreground-secondary` | `text-foreground-secondary` | `#c9c9cf` | 次级正文、未选控件文案 |
| `--foreground-muted` | `text-foreground-muted` | `#9a9aa2` | 次要说明、卡片副标题、图标默认色 |
| `--foreground-subtle` | `text-foreground-subtle` | `#7b7b84` | 字段标签、数量统计、占位提示（卡片底上满足 AA 可读性） |
| `--foreground-faint` | `text-foreground-faint` | `#5c5c64` | 禁用态文字、斜杠分隔符、极弱提示 |

### 4. 强调色与游戏语义色

| 分类 | CSS 变量 | Tailwind 类 | 当前暗色值 |
| :--- | :--- | :--- | :---: |
| 站点强调 | `--accent` / `--accent-heading` / `--accent-prose` | `text-accent` / `text-accent-heading` / `text-accent-prose` | `#fbbf24` / `#f59e0b` / `#60a5fa` |
| 稀有度 | `--rarity-common` / `--rarity-rare` / `--rarity-epic` / `--rarity-legendary` | `text-rarity-*` / `border-rarity-*` / `bg-rarity-*` | `#9ca3af` / `#5589ab` / `#a65aae` / `#d1ac69` |
| 角色超凡、至臻 | `--rarity-extraordinary` / `--rarity-ultimate` | `text-rarity-*` / `border-rarity-*` / `bg-rarity-*` | `#ff942b` / `#fd7070`，取正式服 ItemQualityTable 的 QualityColor |
| 元素属性 | `--element-fire` / `--element-ice` / `--element-shock` / `--element-corrosive` / `--element-kinetic` | `text-element-*` | `#f8c618` / `#90f5ff` / `#a09eff` / `#c3db2a` / `#becacc` |

### 5. 圆角阶梯（Radius）

以项目既有硬朗视觉为基准，将全站非圆形圆角统一收敛为 4 个语义层级（主站 Tailwind 与战绩面板 `records.css` 共用同一数据源；全圆/胶囊继续直接使用 Tailwind 原生 `rounded-full`）：

| CSS 变量 | Tailwind 类 | 当前值 | 适用场景 |
| :--- | :--- | :---: | :--- |
| `--site-radius-badge` | `rounded-badge` | `4px` (`0.25rem`) | 徽标、小标签、快捷键 `<kbd>`、极小角标 |
| `--site-radius-control` | `rounded-control` | `6px` (`0.375rem`) | 按钮、Tab、输入框、下拉触发器、筛选芯片、导航项 |
| `--site-radius-card` | `rounded-card` | `8px` (`0.5rem`) | 图鉴卡片、下拉菜单、小信息块、收集品格、对局列表行 |
| `--site-radius-panel` | `rounded-panel` | `12px` (`0.75rem`) | 筛选大容器、详情面板、区块主卡、登录卡、弹窗 |

> `constants/common.ts` 中的 `RARITY_CARD_STYLES` 等动态拼接类名仍需与 `app/globals.css` 顶部的 `@source inline(...)` 保持同步，避免 Tailwind v4 裁剪未静态出现的工具类。

## 编写与迁移规则

1. **新页面与新组件**：
   - 背景与边框一律使用语义 Token（如 `bg-surface-2 border-line`、`bg-surface-3`、`bg-surface-inset`），**不再新增**裸 `bg-zinc-800`、`bg-zinc-800/50`、`bg-zinc-900`、`border-zinc-700` 或硬编码中性灰 Hex（如 `#1e1f20`）。
   - 圆角一律使用语义层级（`rounded-badge` / `rounded-control` / `rounded-card` / `rounded-panel`，圆形/胶囊使用 `rounded-full`），**不再新增**裸 `rounded`、`rounded-sm`、`rounded-md`、`rounded-lg`、`rounded-xl`、`rounded-2xl`。
   - 筛选区容器统一使用 `rounded-panel border border-line bg-surface-2 p-4`，内部搜索输入框使用 `rounded-control border border-line-subtle bg-surface-inset hover:border-line focus:border-line-active`，未选按钮使用 `rounded-control bg-surface-3 border-line`，已选按钮使用 `bg-surface-active border-line-active`，保证按钮不倒挂于外框之下且输入框不与外框抢线。
   - 选中态与键盘焦点样式同时遵守 `AGENTS.md` 的无套框规范。
2. **全站存量状态**：
   - 全站非豁免页面与组件的中性表面、边框、文字色与圆角均已统一迁移到语义 Token；后续调整配色、接入 `html[data-theme="light"]` 或整体微调圆角弧度时，只需修改 `app/globals.css` 的 `:root` 变量。
3. **独立主题模块与强制暗色岛**：
   - `/records`（`components/records/records.css`）维护自有配色主题变量体系（支持 `dark / light / system / black`），圆角直接消费全站 `--site-radius-*` 变量保持几何一致。
   - 依赖深色游戏场景图、全屏画布或发光特效的区域属于**强制暗色岛**，保留固定深底与白字，不随未来浅色主题反转：
     - 首页地图氛围区（`app/page.tsx`、`components/IcpFilingNotice.tsx`）
     - 全屏图片/视频查看层（`components/ImageViewer.tsx`、`components/VideoGif.tsx`）
     - 赛季天赋全屏舞台与图鉴卡片画布（`components/season-talents/`、`components/SeasonTalentCatalog.tsx` 卡片画布、`app/(pages)/origin/talents-client.tsx` 连线底牌）
     - 地图横幅与暗底立绘遮罩（`BossCatalog` / `BossDetailPage` / `BossHealth` / `HunterMonsterCatalog` / `ShootingRangeCatalog` / `OverlimitMapRotation` / `HuntingSpeedrunCatalog` / `BuffCard` 图片遮罩层）
     - 致谢页特效卡（`components/CreditsPage.tsx` 的 `.credit-frost` / `.credit-golden`）
     - 实体彩色按钮/开关圆点（如 `bg-blue-600 text-white`、`bg-emerald-600` 开关滑块 `bg-white`、窗口红叉悬停白字）
