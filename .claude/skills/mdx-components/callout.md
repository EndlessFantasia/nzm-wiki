# Callout

提示框，会自动在中文和数字/英文之间添加空格。

## 属性

| 属性 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `children` | ReactNode | - | 内容 |
| `color` | string | `"gray"` | 颜色 |

color 可选：`gray`, `blue`, `green`, `yellow`, `red`, `purple`

## 示例

```mdx
<Callout>默认灰色提示</Callout>
<Callout color="yellow">**注意** 文字中 **加粗** 会自动高亮</Callout>
<Callout color="red">**危险** 操作不可逆</Callout>
```

## Tips

用 `<Tips>` 补充机制细节或实用技巧。`title` 可在 Tips 标识旁添加小标题。单条提示直接写正文，关键结论可加粗。多条提示用 Markdown 列表，列表与标签之间留空行。

```mdx
<Tips>叠满 5 层后若不再触发，增伤理论上会在 **25 秒**后完全消失。</Tips>

<Tips title="叠层规则">

- 成功叠层时刷新持续时间。
- 到期只减少一层，随后重新计时。

</Tips>
```
