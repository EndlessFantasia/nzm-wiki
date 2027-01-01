# 内容同步与发布

## 日常编辑

运行 `pnpm dev`，保存后刷新目标页。开发搜索和计算器在请求时读取数据，首次启动不依赖 `public/search-index.json` 或 `public/weapon-stats.json`。搜索面板在当前页面会话中缓存结果，改稿后刷新页面再搜索。

| 改动 | 建议核对 |
| --- | --- |
| 正文、描述、图片 | 打开对应页面，确认文案、组件和资源 |
| 技能展示名 | 只改 `skills[].name`，保留技能 ID 与来源 ID。乘区标签在下次同步时更新 |
| 人工参数或修正 | 查看对应模式的解析值与依据。Lock 优先的字段不会因改写同名展示字段而变化 |
| 未完成条目 | 保持 YAML 合法，标记 `draft: true`。发布前补全必填项再去掉标记 |
| 新数值引用 | 用对应 Resolver 或领域检查核对身份和模式。仅当缺少已核实的来源或明确更新版本时刷新 Lock |

开发目录会在终端指出解析失败的文件，其他条目仍可浏览。问题条目的详情仍会报错。开发时可查看结构完整的草稿。非法 YAML、损坏的共用 JSON、缺失的共享 Lock 仍可能影响依赖它们的页面。

## 命令分工

- `pnpm index` 单独生成静态搜索和武器统计。
- `pnpm sync` 依次运行 `overlimit project`、`num-modifier:project`、`index`。只写内容发生变化的派生文件。运行时从通用属性投影筛选乘区，技能直接来自 MDX。缺少实际引用会阻止对应生成步骤，已完成步骤不回滚。
- `pnpm build` 自动执行上述同步，检查已发布的武器、技能、插件、超限、资源和乘区引用，生成站点地图，执行 Next 静态导出和产物核验。发布前直接运行一次即可。
- `pnpm audit:content` 离线检查武器 Lock 身份、完整属性语义、审定例外、插件编辑源、模式差异标记及历史赛季来源覆盖。适合批量导入或换季。单项维护可单独执行 `weapon-data:check`、`num-modifier:check`、`num-skills:check`、`multiplier-index:check` 等。乘区检查读取现有投影，变更来源后可先刷新该投影。

同步、构建和离线审计均不读取 `refs/`。原表比对、证据复核与本地资源导入单独执行。原点、生存战等导入器的 `--check` 比对指定导出和已提交结果，版本或文案不同也会报告差异，先核对来源再决定是否重新导入。

插件预览只由 `pnpm perks:project --channel preview` 显式发布。同步和构建不改人工 MDX、来源目录、Lock 或预览快照。换季转正保留发布检查、离线审计和回滚保护。

## 静态构建

`pnpm build` 不移动源码或 `public/` 目录。`next.config.ts` 根据发布状态选择复合 `pageExtensions`，规则集中在 `scripts/static-build-config.ts`：`page.dev.tsx` / `route.dev.ts` 只在开发环境成为路由，其他条件路由分别使用 `overlimit.tsx`、`overlimit-preview.tsx`、`perk-preview.tsx`、`build-guide.tsx`、`s4-talent.tsx` 后缀。新增开发专用路由应使用 `dev.ts` / `dev.tsx` 后缀。

生产类型检查使用 `tsconfig.build.json` 排除 `.next/dev` 内的开发路由类型，避免开发与静态导出规则不同导致旧类型报错。Next 自动清理生产输出与类型并保留 `.next/cache`，构建脚本不再删除整个 `.next`。S4 天赋为草稿时，只在导出完成后裁剪 `out/webp/images/season-talents/s4`，本地原始资源保留。

GitHub Pages 的 `configure-pages` 只提供部署元数据，不传 `static_site_generator`；基础路径通过 `NEXT_PUBLIC_BASE_PATH` 交给现有 `next.config.ts`。自动配置会生成优先级更高的 `next.config.js`，覆盖复合路由扩展名并漏导出详情页。构建结束后，`scripts/static-export-check.ts` 核对实际加载的配置与正式超限、S4 天赋页面的 HTML，缺失时阻止上传。
