# Word Skill — Agent 场景 Checklist

每个场景按顺序执行；`✓` 表示必须通过才算完成。

---

## 场景 1：合同审阅与批注式分析

**目标**：理解长合同内容，不撑爆上下文。

```
- [ ] node "<cliPath>" doctor
- [ ] node "<cliPath>" inspect "D:\contracts\agreement.docx" --output "D:\tmp\inspect.json"
      → 只读 meta / preview / placeholders（禁止读全文）
- [ ] node "<cliPath>" convert "D:\contracts\agreement.docx" --format markdown --output "D:\tmp\agreement.md"
      → 按需 Read agreement.md 分段分析
- [ ] （可选）node "<cliPath>" read "D:\contracts\agreement.docx" --outline --output "D:\tmp\outline.json"
      → 只读 outline / tables 摘要
- [ ] 向用户输出分析结论（不贴原文）
```

---

## 场景 2：模板填充（邮件合并）

**目标**：用 `{{key}}` 占位符生成客户函。

**前置**：模板须 `placeholderHealth: ok`（inspect 检查）。

```
- [ ] node "<cliPath>" doctor
- [ ] node "<cliPath>" inspect "D:\templates\letter.docx" --output "D:\tmp\inspect.json"
      → placeholders 非空 → 用 template，不用 patch
      → placeholderHealth 为 split → 停止，提示用户重建模板
- [ ] 写 D:\tmp\data.json（key 覆盖 inspect.placeholders）
- [ ] node "<cliPath>" template "D:\templates\letter.docx" --map "D:\tmp\data.json" --output "D:\tmp\letter-out.docx"
- [ ] node "<cliPath>" validate "D:\tmp\letter-out.docx" --schema "D:\tmp\schema.json"
      schema: { "mustContain": ["客户名"], "mustNotContain": ["{{"], "noPlaceholders": true }
- [ ] validate.valid === true → 告知用户输出路径
```

**data.json 示例**：

```json
{
  "customer": "李华",
  "date": "2026年6月15日",
  "subject": "保单变更确认"
}
```

---

## 场景 3：批量查找替换

**目标**：将文档中固定词替换（无 `{{}}` 占位符）。

```
- [ ] node "<cliPath>" doctor
- [ ] node "<cliPath>" inspect "D:\docs\report.docx" --output "D:\tmp\inspect.json"
      → placeholders 为空 → 用 patch
      → preview 确认 find 字符串确实存在
- [ ] 写 D:\tmp\rules.json
- [ ] node "<cliPath>" patch "D:\docs\report.docx" --rules "D:\tmp\rules.json" --output "D:\tmp\report-v2.docx"
      → 若 ok:false，读 suggestion，检查 preview，勿声称成功
- [ ] node "<cliPath>" validate "D:\tmp\report-v2.docx" --schema "D:\tmp\schema.json"
      schema: { "mustContain": ["FWD 富卫"], "mustNotContain": ["FWD Insurance", "DRAFT"] }
- [ ] validate.valid === true → 完成
```

**rules.json 示例**：

```json
{
  "rules": [
    { "find": "FWD Insurance", "replace": "FWD 富卫" },
    { "find": "DRAFT", "replace": "FINAL" }
  ]
}
```

---

## 场景 4：从零生成报告

**目标**：创建带标题、正文、表格的新 docx。

```
- [ ] node "<cliPath>" doctor
- [ ] 写 D:\tmp\report-spec.json（见 agent-schemas.md write 格式）
- [ ] node "<cliPath>" write "D:\reports\may-2026.docx" --data "D:\tmp\report-spec.json"
- [ ] node "<cliPath>" validate "D:\reports\may-2026.docx" --schema "D:\tmp\schema.json"
      schema: { "mustContain": ["月度摘要", "2026-05"] }
- [ ] （可选）node "<cliPath>" read "D:\reports\may-2026.docx" --outline --output "D:\tmp\verify.json"
      → 确认 outline 结构正确
- [ ] 告知用户输出路径
```

**report-spec.json 示例**：

```json
{
  "title": "月度摘要",
  "children": [
    { "type": "heading", "level": 1, "text": "月度摘要" },
    { "type": "paragraph", "text": "统计周期：2026-05" },
    { "type": "table", "rows": [["指标", "数值"], ["新单", "128"], ["续保", "95"]] }
  ]
}
```

---

## 场景 5：精细编辑（改第 N 段 / 表格单元格）

**目标**：定位修改已有文档的特定段落或表格，不覆盖全文。

```
- [ ] node "<cliPath>" doctor
- [ ] node "<cliPath>" inspect "D:\docs\contract.docx" --output "D:\tmp\inspect.json"
- [ ] node "<cliPath>" read "D:\docs\contract.docx" --blocks --output "D:\tmp\blocks.json"
      → 只读 blocks，找到目标 index（可用 --range 3:8 缩小范围）
- [ ] 写 D:\tmp\ops.json
- [ ] node "<cliPath>" edit "D:\docs\contract.docx" --ops "D:\tmp\ops.json" --output "D:\tmp\contract-v2.docx"
      → ok:false 时读 errors，重新 read --blocks
- [ ] node "<cliPath>" validate "D:\tmp\contract-v2.docx" --schema "D:\tmp\schema.json"
```

**ops.json 示例**：

```json
{
  "ops": [
    { "op": "setText", "index": 3, "text": "第三条（修订）：..." },
    { "op": "setCell", "index": 5, "row": 1, "col": 2, "text": "100,000" }
  ]
}
```

详见 [workflows/fine-edit.md](workflows/fine-edit.md)。

---

## 重试规则

- `validate` 或 `patch` 失败后，最多重试 **2 次**
- 每次重试前必须重新 `inspect` 或读 `errors`/`suggestion`
- `placeholderHealth: split` 时不要重试 template，应换策略（write 重建模板）
