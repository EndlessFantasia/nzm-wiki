# 创作者账号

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

## 生产接入

1. API 仓库提供 `migrations/0004_studio.sql` 和 `workers/studio/`，沿用现有 D1 绑定。按已有发布流程先迁移再部署 Worker。
2. 主站的 EdgeOne 项目需要同时发布静态输出和 `edge-functions/api/studio.js`。只上传 `out/` 会缺少账号接口。正式入口限 `https://nzm-wiki.com/studio`。同域 `POST /api/studio` 仅转发到固定 Worker 地址，不缓存，不转发其他 Cookie。不要记录请求体、Cookie 和响应体。
3. 上线后先验证匿名会话返回 JSON 401、禁止跨站请求、登录响应能设置安全 Cookie。确认生产 Worker CPU 配额可以完成密码派生，并检查 EdgeOne 到 Worker 的实际连通性。
4. 在获得发布授权并具备 D1 写权限后，通过 API 仓库私人终端执行 `pnpm studio:admin --remote` 初始化管理员。忘记密码时使用 `pnpm studio:admin --remote --reset`。这两个命令会写入生产数据库，禁止在 CI 里输出链接。

## 验证

主站执行 `pnpm exec tsx --test scripts/studio.test.ts` 和 `pnpm build`，确认 `out/studio.html` 有 `noindex` 且首页、搜索索引及站点地图不包含入口。API 仓库执行 `pnpm typecheck`、`pnpm test` 和 `pnpm deploy:dry-run`。账号测试使用独立的临时 D1。
