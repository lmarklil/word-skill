---
name: word
description: >-
  Reads and writes Word (.docx) via Node.js CLI. Always run doctor first for
  cliPath; use absolute paths; prefer patch/template over custom scripts.
  Read paragraphs/tables, write with styles, template fill, find-replace patch,
  convert to Markdown/HTML, validate assertions, fine-grained edit by block
  index. Use for Word, Word文档, docx, 合同, 文档模板, 邮件合并, 占位符,
  查找替换, 精细编辑, 改段落, 改表格, mail merge.
---

# Word 读写 Skill

## Agent 必读（执行前先看）

1. **运行 doctor**，从输出读取 `cliPath` 和 `skillRoot`
2. **所有 docx/json/md 路径使用绝对路径**（如 `D:\data\file.docx`）
3. **唯一推荐调用方式**：`node "<cliPath>" <command> ...`
4. **read/inspect/convert 必须加 `--output`**，避免大 JSON 进入对话上下文
5. **禁止**新建 `fill_xxx.js`；用 `patch` / `template` / `write`
6. JSON 可经 stdin 传入：`--data -`、`--rules -`、`--map -`、`--schema -`
7. **所有任务先 inspect**（硬规则，非建议）

```bash
node "<cliPath>" doctor
```

`cliPath` 示例：`C:\Users\ocube\.cursor\skills\word\scripts\cli.js`（以 doctor 输出为准）

---

## 标准作业流程（唯一权威）

```
1. doctor → 取 cliPath
2. inspect --output（必做）
3. 按 inspect 门禁选命令（见下表）
4. 中间 JSON 写临时绝对路径，禁止贴进对话
5. write/patch/template 后 → validate 断言
6. 失败 → 读 errors/suggestion → 最多重试 2 次
```

---

## inspect 门禁（命令选择硬规则）

| inspect 结果 | 必选命令 | 禁止 |
|--------------|----------|------|
| `placeholders.length > 0` | `template --map` | 用 `patch` 替换 `{{x}}` |
| `placeholderHealth === "split"` | 先修复模板或 `write` 重建 | 直接 `template` |
| 无占位符、改固定词 | `patch --rules` | 新写脚本 |
| 从零生成 | `write --data` | 手工拼 XML |
| 阅读理解/分析 | `convert --format markdown` | 先 `read` 全文进上下文 |
| 只需结构摘要 | `read --outline --output` | `read` 全量 JSON |
| 改第 N 段/表格单元格 | `read --blocks` → `edit --ops` | `patch` 逐段改 |
| 改页眉页脚 | `inspect.parts` → `read --blocks --part` → `edit` | `patch` |

---

## 上下文预算（防止 token 爆炸）

**禁止**将 `content.json` 全文贴进对话。

| 场景 | 推荐命令 | Agent 只读字段 |
|------|----------|----------------|
| 首次了解文档 | `inspect --output` | `meta`, `placeholders`, `placeholderHealth`, `preview` |
| 长文档分析 | `convert --format markdown --output` | 生成的 `.md` 按需分段 Read |
| 只要标题/表格结构 | `read --outline --output` | `outline`, `tables`, `meta` |
| 需要表格/段落结构 | `read --no-html --no-text --output` | `paragraphs`, `tables`, `meta` |
| 需要定位编辑 | `read --blocks --output` | `blocks[]`, `meta.blockCount` |
| 长文档只看部分块 | `read --blocks --range 3:8` | 范围内 `blocks` |
| 验证输出 | `validate --schema` | `valid`, `errors` |

**不要**从 read 输出中读取 `text` 或 `html` 字段，除非用户明确要求全文。

---

## 意图决策

```mermaid
flowchart TD
    start[用户Word任务] --> doctor[doctor取cliPath]
    doctor --> inspectGate["inspect --output 必做"]
    inspectGate --> ph{placeholders?}
    ph -->|有| templateCmd[template]
    ph -->|无改词| patchCmd[patch]
    ph -->|改第N段| editCmd["read --blocks → edit"]
    ph -->|阅读理解| convertCmd["convert markdown"]
    ph -->|新建| writeCmd[write]
    templateCmd --> validateCmd[validate]
    patchCmd --> validateCmd
    writeCmd --> validateCmd
    editCmd --> validateCmd
```

---

## inspect / read 输出样例（Agent 解析）

### inspect 输出

```json
{
  "file": "D:\\data\\file.docx",
  "meta": {
    "paragraphCount": 12,
    "tableCount": 1,
    "placeholderCount": 2,
    "textLength": 3400
  },
  "placeholders": ["customer", "date"],
  "placeholderHealth": "ok",
  "placeholderDetails": { "customer": "ok", "date": "ok" },
  "preview": "前 500 字预览..."
}
```

`placeholderHealth`: `none` | `ok` | `split` | `unknown`。`split` 表示占位符被 Word 拆 run，template 会失败。

### read --outline 输出

```json
{
  "file": "D:\\data\\file.docx",
  "meta": { "paragraphCount": 12, "tableCount": 1, "textLength": 3400 },
  "outline": [
    { "type": "heading", "level": 1, "text": "合同标题" },
    { "type": "paragraph", "text": "第一条..." }
  ],
  "tables": [{ "index": 0, "rowCount": 3, "colCount": 2, "headers": ["列A", "列B"] }]
}
```

### read --blocks 输出

```json
{
  "file": "D:\\data\\file.docx",
  "part": "word/document.xml",
  "blocks": [
    { "index": 0, "type": "heading", "level": 1, "text": "标题", "style": "Heading1" },
    { "index": 1, "type": "paragraph", "text": "正文", "runs": [{ "text": "加粗", "bold": true }] },
    { "index": 2, "type": "table", "rows": [["A", "B"]], "rowCount": 2, "colCount": 2 }
  ],
  "meta": { "blockCount": 3, "part": "word/document.xml" }
}
```

Agent 根据 `index` 构造 `edit --ops`；长文档用 `--range 3:8` 只看目标附近块。

### read 输出（仅用 --no-text 时）

```json
{
  "paragraphs": [{ "type": "heading", "level": 1, "text": "标题" }],
  "tables": [{ "rows": [["A", "B"]] }],
  "meta": { "paragraphCount": 1, "tableCount": 1, "textLength": 120 }
}
```

---

## 命令消歧

| 用户说法 | 用 | 不要用 |
|---------|-----|--------|
| 替换 `{{name}}` 占位符 | `template` | `patch` |
| 全文查找替换某词 | `patch` | 新写 .js |
| 从零生成带标题/表格的文档 | `write` | 手工拼 XML |
| 导出为 Markdown 分析 | `convert --format markdown` | read 全文 |
| 改第 N 段文字 | `edit setText` | `patch` |
| 改表格某单元格 | `edit setCell` | `patch` |
| 插入/删除段落 | `edit insert/delete` | `write`（会丢原文） |
| 段内文字加粗/改色 | `edit setRunStyle` | 新写脚本 |
| 验证无 DRAFT、无残留占位符 | `validate --schema` | 人工肉眼 |
| 读取段落和表格结构 | `read --blocks` 或 `read --outline` | 读 text/html 字段 |

---

## 最小 JSON 样例

### write --data（新建文档）

```json
{
  "title": "项目报告",
  "children": [
    { "type": "heading", "level": 1, "text": "项目报告" },
    { "type": "paragraph", "text": "正文内容" },
    { "type": "table", "rows": [["列A", "列B"], ["值1", "值2"]] }
  ]
}
```

### template --map（占位符 `{{key}}`，双花括号）

```json
{
  "customer": "张三",
  "date": "2026-06-15"
}
```

### patch --rules（查找替换）

```json
{
  "rules": [
    { "find": "旧公司名", "replace": "新公司名" },
    { "find": "DRAFT", "replace": "FINAL" }
  ]
}
```

### edit --ops（精细编辑）

```json
{
  "ops": [
    { "op": "setText", "index": 3, "text": "修订后的条款" },
    { "op": "setCell", "index": 2, "row": 1, "col": 0, "text": "新值" },
    { "op": "insert", "after": 3, "block": { "type": "paragraph", "text": "新增段" } },
    { "op": "delete", "index": 5 },
    { "op": "setRunStyle", "index": 1, "runIndex": 0, "bold": true, "color": "FF0000" },
    { "op": "setText", "part": "word/header1.xml", "index": 0, "text": "页眉" }
  ]
}
```

**op 顺序**：`delete` 先高 index 后低 index；`insert`/`setText` 后执行。失败读 `errors`/`suggestion`。

### validate --schema

```json
{
  "mustContain": ["FINAL", "张三"],
  "mustNotContain": ["DRAFT", "{{"],
  "noPlaceholders": true
}
```

PowerShell 管道示例：

```powershell
@'
{"mustContain":["FINAL"],"mustNotContain":["DRAFT"]}
'@ | node "<cliPath>" validate "D:\data\out.docx" --schema -
```

---

## 失败恢复决策树

```mermaid
flowchart TD
    templateFail[template 报错] --> inspectPh[inspect 看 placeholderHealth]
    patchZero["patch ok:false"] --> inspectPreview[inspect preview 确认原文]
    inspectPh --> split{split?}
    split -->|是| fixTemplate["write 重建模板 或 Word 重打占位符"]
    split -->|否| checkKeys[核对 map keys 与 placeholders]
    patchZero --> tryConvert["convert md 确认目标词是否存在"]
```

| 错误 | 处理 |
|------|------|
| `patch` `ok: false` | 读 `suggestion`；`inspect` 看 `preview`；确认是否该用 `template` |
| `template` 报错 | 查 `placeholderHealth`；`split` 则重建模板 |
| `validate` exit 1 | 读 `errors` 数组，修正后重试 |
| `Cannot find module` | skillRoot 执行 `npm install`，再 `doctor` |
| 中文乱码 | JSON/输出文件 UTF-8 |

---

## 常用命令模板

```bash
node "<cliPath>" doctor
node "<cliPath>" inspect "D:\data\file.docx" --output "D:\tmp\inspect.json"
node "<cliPath>" read "D:\data\file.docx" --outline --output "D:\tmp\outline.json"
node "<cliPath>" convert "D:\data\file.docx" --format markdown --output "D:\tmp\file.md"
node "<cliPath>" write "D:\data\out.docx" --data "D:\tmp\spec.json"
node "<cliPath>" template "D:\data\template.docx" --map "D:\tmp\data.json" --output "D:\tmp\filled.docx"
node "<cliPath>" patch "D:\data\in.docx" --rules "D:\tmp\rules.json" --output "D:\tmp\out.docx"
node "<cliPath>" read "D:\data\file.docx" --blocks --output "D:\tmp\blocks.json"
node "<cliPath>" read "D:\data\file.docx" --blocks --range 3:8 --output "D:\tmp\blocks-slice.json"
node "<cliPath>" edit "D:\data\in.docx" --ops "D:\tmp\ops.json" --output "D:\tmp\out.docx"
node "<cliPath>" validate "D:\tmp\out.docx" --schema "D:\tmp\schema.json"
```

---

## 样式与限制

| 能力 | 支持 | 说明 |
|------|------|------|
| 标题 H1–H6 | write | `type: heading, level: 1-6` |
| 粗体/斜体/字号/颜色 | write | `bold`, `italics`, `size`, `color`, `runs` |
| 无序列表 | write | `type: list` |
| 表格 | read + write | mammoth 解析；write 用 `type: table` |
| 占位符 | template | 必须 `{{key}}` 且 `placeholderHealth: ok` |
| 图片 | 有限 | 保留原模板，template 填文字 |
| PDF | 间接 | `convert html` + pandoc/LibreOffice |

**patch 注意**：XML 层替换；替换串勿含 `<`、`&`；跨 run 文本可能匹配失败。

---

## 更多资料

- JSON schema：[agent-schemas.md](agent-schemas.md)
- CLI 参数：[reference.md](reference.md)
- 场景 checklist：[examples.md](examples.md)
- 工作流：[workflows/](workflows/)

> `run.sh` 仅供人类便捷使用；**Agent 只用 `node "<cliPath>"`**。
