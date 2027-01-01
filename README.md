# 逆战未来 Wiki

[逆战未来](https://nzm.qq.com/) 的非官方资料站，覆盖武器数据、插件效果、塔防图鉴等内容。

> Fork自 [qiekn/nzm-wiki](https://github.com/qiekn/nzm-wiki)，原作者 [@qiekn](https://github.com/qiekn) 保留版权。原项目更新节奏较慢且部分枪械数据不够清晰，于是分叉出来按自己的需求调整。

在线访问：[逆战未来维基](https://nzm-wiki.com)

仓库地址：[EndlessFantasia/nzm-wiki](https://github.com/EndlessFantasia/nzm-wiki)（原 [lostlightll/nzm-wiki](https://github.com/lostlightll/nzm-wiki)，已迁移至 EndlessFantasia 组织，旧地址会自动重定向）

## 技术栈

Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 + MDX 

## 项目结构

```text
app/          Next.js 路由与页面
components/   MDX 组件、卡片、计算器和全局工具
data/         MDX 内容数据与部分 JSON 数据
lib/          数据读取、转换、计算和路径工具
public/       图片、图标、视频与静态生成文件
scripts/      构建、搜索索引、sitemap、数据提取脚本
types/        共享 TypeScript 类型
refs/         解包或外部参考数据
```

## 内容维护

内容主要写在 `data/` 目录下：

- `data/weapons/`：猎场武器
- `data/weapons_td/`：塔防武器
- `data/traps/`：塔防陷阱
- `data/posts/`：机制说明与攻略文章

图片路径需要通过 `getAssetPath()` 处理，避免 GitHub Pages 或其他带 `basePath` 的部署环境路径失效。

## 本地开发

```bash
pnpm i
pnpm dev        # 直接启动 http://localhost:3000
pnpm sync       # 按需刷新跨页关联、静态搜索及武器统计
pnpm build      # 自动同步、检查发布引用并静态导出
pnpm audit:content  # 换季或批量维护时按需深度审计
```

日常改稿保存后刷新目标页即可。开发搜索和计算器按需读取内容。同步与构建只使用站点内容和已提交的 Lock，不导入原表、不刷新 Lock、不发布预览。详见[内容同步与发布](docs/workflows/content-sync.md)。

## 免责声明

- 本站为非官方资料站，与腾讯及《逆战未来》开发组无从属关系。
- 游戏名称、图标、素材与相关数据版权归其权利方所有。

## 致谢名单

完整致谢请查看 [致谢页面](https://nzm-wiki.com/credits)。

- [@lostlightll](https://github.com/lostlightll) — 项目维护者
- [@Sh4ck1e](https://github.com/Sh4ck1e) — 项目维护者
- [@qiekn](https://github.com/qiekn) — 原始项目 [nzm-wiki](https://github.com/qiekn/nzm-wiki)，本项目 Fork 自此

## 许可

代码采用 [AGPL-3.0-only](LICENSE)，文章与数据采用 [CC BY-SA 4.0](LICENSE-CONTENT)。\
基于本项目构建或批量引用本站数据的 Wiki 类项目，须在首页放置直达本站的署名栏，详见 [NOTICE.md](NOTICE.md)。
