# 邮件合并 / 模板填充工作流

适用：含 `{{key}}` 占位符的 Word 模板批量生成。

## 步骤

1. `doctor` → 取 `cliPath`
2. `inspect --output` → 确认 `placeholders` 非空
3. 检查 `placeholderHealth`:
   - `ok` → 继续
   - `split` → 停止；用 `write` 重建模板或请用户在 Word 重打占位符
4. 准备 `--map` JSON，key 须覆盖 `inspect.placeholders`
5. `template --map --output`
6. `validate --schema`：
   ```json
   { "mustNotContain": ["{{"], "noPlaceholders": true }
   ```
7. `valid: true` → 完成

## 禁止

- 禁止用 `patch` 替换 `{{key}}`
- 禁止 `placeholderHealth: split` 时反复重试 template

## 失败恢复

| 现象 | 动作 |
|------|------|
| template 报错 | 重新 inspect，查 placeholderHealth |
| validate 有残留 `{{` | 检查 map 是否缺 key |
| map key 多余 | 无害，可忽略 |
