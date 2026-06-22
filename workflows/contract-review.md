# 合同审阅工作流

适用：长合同、规格书、协议 — 分析内容但不撑爆上下文。

## 步骤

1. `doctor` → 取 `cliPath`
2. `inspect --output` → 读 `meta`, `preview`, `placeholders`
3. `convert --format markdown --output` → 分段 Read `.md` 分析
4. 如需表格结构：`read --outline --output`
5. 向用户输出结论（引用章节，不贴全文）

## 禁止

- 禁止 `read` 全量 JSON 后把 `text`/`html` 贴进对话
- 禁止未 inspect 就直接 patch/template

## 验证

分析任务无需 validate；若后续修改文档则走 patch/template + validate。
