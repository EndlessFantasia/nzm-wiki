# 创作者账号与搭配攻略

`/studio` 仅供受邀作者和管理员使用。主站导航、站内搜索和站点地图均不收录该页。知道地址的访客能看到登录框。注册必须通过 Worker 校验一次性邀请，后台数据和管理操作都需要有效会话。战绩账号、游戏 Cookie 和创作者账号相互独立。

## 本地运行

在 `D:\Workspace\nzm-wiki-api` 执行本地迁移并启动 Worker。

```powershell
pnpm exec wrangler d1 migrations apply nzm-wiki-records --local
pnpm dev
```

在 `D:\Workspace\nzm-wiki` 执行 `pnpm records:dev`，用 `http://127.0.0.1:3100/studio` 访问。这个现有命令会启动完整的 Next 开发站。

首次使用时，在 API 仓库的私人终端执行 `pnpm studio:admin --local`，打开生成的链接设置管理员账号、昵称和密码。已存在管理员或有效初始化邀请时，命令会拒绝重复创建。管理员忘记密码时使用 `pnpm studio:admin --local --reset`。不要把链接复制进日志、截图或聊天记录。

## 作者管理

- 管理员点击「邀请作者」，复制一次性链接，私发给作者。有效期 24 小时，可按编号撤销。链接只在生成时展示。
- 作者打开链接自行设置账号、昵称和密码。账号使用 3–32 位字母、数字、下划线或短横线，忽略大小写。密码长度为 12–128 个字符。
- 登录时可勾选保持登录 30 天。默认使用会话 Cookie，服务端最长保留 12 小时。退出登录只注销当前会话。
- 管理员可查看作者最近登录时间及有效会话数量、强制下线、停用和恢复账号。停用会清除原有会话和重置链接。
- 管理员可为作者生成 30 分钟内有效的重置链接，重新签发会使旧链接失效。作者改密或完成重置后，所有设备均需重新登录。

## 管理攻略

登录后点击「管理攻略」。作者可以查看和修改自己的攻略，管理员可以管理全部攻略。管理员代改时保留原作者署名，历史记录显示本次操作者。停用账号不会自动下架其攻略。

1. 点击「新建攻略」，填写标题、摘要、可选的搭配来源及标签。选择主武器、副武器、近战武器和插件。切换武器时会清空不兼容的插件。
2. 在 S4.5 的四棵天赋树中选择一棵，配置光暗被动，展开「分配天赋点数」调整加点。切换天赋树会重置天赋方案。攻略正文支持换行、行首 `## ` 小标题和 `- ` 列表项。HTML 和 MDX 作为普通文字展示。
3. 「保存草稿」要求有标题。「发布」还需要摘要。草稿手动保存，每次写入都会新增版本。多人同时编辑时，旧版本会收到冲突提示，先复制修改再重新打开。
4. 「预览」展示未保存的编辑内容。「查看公开版」和 `/builds?id=<UUID>` 只展示最近一次发布的版本。保存新草稿和恢复历史版本都不会改变公开内容。发布更新后链接保持不变，下架会立即停止公开读取。

公开列表和详情通过 `POST /api/builds` 匿名读取，列表支持按作者、武器、插件、天赋或标签检索。动态详情共用 `/builds` 静态入口及其 canonical，新增攻略不会进入构建时生成的全站搜索索引和站点地图。接口不可用时页面提供重试，尚无离线快照。原 `data/builds/` 的 S3 文件仍遵循本地草稿和静态发布规则。

## 同步攻略校验目录

主站从猎场武器、已上线插件和 S4 系列天赋生成编辑选项。API 仓库的 `lib/build-rules.json` 仅包含校验用的标识、适用范围和加点规则，`lib/build-document.ts` 与主站共享校验逻辑。主站或 API 仓库独立构建时均无需另一个仓库。

影响上述数据或协议的改动需要在主站根目录同步。以下命令默认使用相邻的 `../nzm-wiki-api`，也可在参数末尾指定 API 仓库路径。

```powershell
pnpm exec tsx scripts/sync-build-catalog.ts --write
pnpm exec tsx scripts/sync-build-catalog.ts --check
```

检查两个仓库的差异后分别提交。移除或更名已有武器、插件和天赋前，先检查已发布攻略的引用。当前配置只支持 S4.5，换季前需保留旧目录或迁移历史引用。

## 生产接入

1. API 仓库提供 `migrations/0004_studio.sql`、`migrations/0005_build_guides.sql` 和 `workers/studio/`，沿用现有 D1 绑定。按已有发布流程先迁移再部署 Worker。
2. 主站的 EdgeOne 项目需要同时发布静态输出和 `edge-functions/api/` 下的账号与攻略函数。只上传 `out/` 会缺少接口。正式入口限 `https://nzm-wiki.com/studio`。同域 `POST /api/studio` 和 `POST /api/builds` 仅转发到固定 Worker 地址，不缓存，不转发其他 Cookie。不要记录请求体、Cookie 和响应体。
3. 上线后先验证匿名会话返回 JSON 401、禁止跨站请求、登录响应能设置安全 Cookie。确认生产 Worker CPU 配额可以完成密码派生，并检查 EdgeOne 到 Worker 的实际连通性。
4. 在获得发布授权并具备 D1 写权限后，通过 API 仓库私人终端执行 `pnpm studio:admin --remote` 初始化管理员。忘记密码时使用 `pnpm studio:admin --remote --reset`。这两个命令会写入生产数据库，禁止在 CI 里输出链接。

## 验证

主站执行 `pnpm exec tsx --test scripts/studio.test.ts` 和 `pnpm build`，确认 `out/studio.html` 有 `noindex` 且首页、搜索索引及站点地图不包含入口。API 仓库执行 `pnpm typecheck`、`pnpm test` 和 `pnpm deploy:dry-run`。账号测试使用独立的临时 D1。
