# 精细编辑工作流

适用：修改已有 docx 的特定段落、表格单元格、页眉，或插入/删除块。

## 步骤

1. `doctor` → 取 `cliPath`
2. `inspect --output` → 了解 `meta`；若改页眉，确认 `parts` 含 `word/header1.xml`
3. `read --blocks --output` → Agent 只读 `blocks[]` 找目标 `index`
   - 长文档：`--range N:M` 缩小范围
   - 页眉：`--part word/header1.xml`
4. 构造 `ops.json`（引用具体 `index`）
5. `edit --ops --output`
6. `validate --schema` 断言修改结果
7. 失败 → 读 `errors`/`suggestion`；`read --blocks` 重新确认 index

## ops 类型

| op | 用途 |
|----|------|
| `setText` | 改段落/标题全文（保留段落样式，inline 样式可能简化） |
| `setCell` | 改表格 `row`/`col` 单元格 |
| `insert` | `after` 或 `before` index 插入新块 |
| `delete` | 删除 index 处块 |
| `setRunText` | 改段内某个 `runIndex` 的文字 |
| `setRunStyle` | 改段内 run 的 `bold`/`italics`/`color` |

## 禁止

- 禁止用 `patch` 改「第 N 段」
- 禁止用 `write` 修改已有文档（会覆盖丢失内容）
- 禁止未 `read --blocks` 就猜测 index

## 多 op 顺序

- 同一文件多个 `delete`：先删高 index
- `insert` 在 `delete` 之后执行（CLI 自动排序）
- 若手动组合 ops，删除后 index 会变化，应重新 `read --blocks`

## 验证示例

```json
{
  "mustContain": ["修订后的条款"],
  "mustNotContain": ["旧条款文字"]
}
```
