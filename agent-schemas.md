# Word Skill JSON Schemas

## write document spec

```json
{
  "title": "string (optional)",
  "creator": "string (optional)",
  "sections": [
    {
      "children": ["block"]
    }
  ],
  "children": ["block (shorthand if single section)"]
}
```

### block types

**heading**
```json
{ "type": "heading", "level": 1, "text": "Title" }
```

**paragraph**
```json
{ "type": "paragraph", "text": "Body", "bold": false, "italics": false, "underline": false, "size": 12, "color": "000000", "font": "Arial" }
```

**paragraph with runs**
```json
{ "type": "paragraph", "runs": [{ "text": "A", "bold": true }, { "text": "B", "italics": true }] }
```

**list**
```json
{ "type": "list", "items": ["a", "b"], "level": 0 }
```

**table**
```json
{ "type": "table", "rows": [["H1", "H2"], ["v1", "v2"]] }
```

**break**
```json
{ "type": "break" }
```

## template / map data

Flat key-value object. Keys map to `{{key}}` in template:

```json
{
  "customer": "value",
  "date": "2026-06-15",
  "nested": { "field": "via {{nested.field}} with docxtemplater dot notation" }
}
```

## patch rules

```json
{
  "rules": [
    { "find": "search text", "replace": "replacement" }
  ]
}
```

Aliases: `search`/`replace`, `when.contains`/`set`.

## read output

```json
{
  "file": "path",
  "text": "full plain text",
  "paragraphs": [{ "type": "heading|paragraph|listItem", "level": 1, "text": "..." }],
  "tables": [{ "rows": [["a", "b"]] }],
  "meta": { "paragraphCount": 0, "tableCount": 0, "textLength": 0, "warnings": [] },
  "html": "optional"
}
```

## inspect output

```json
{
  "file": "path",
  "parts": ["word/document.xml"],
  "meta": { "paragraphCount": 0, "tableCount": 0, "placeholderCount": 0, "textLength": 0 },
  "placeholders": ["customer", "date"],
  "placeholderHealth": "ok",
  "placeholderDetails": { "customer": "ok", "date": "ok" },
  "preview": "first 500 chars"
}
```

`placeholderHealth`: `none` | `ok` | `split` | `unknown`

## validate schema

```json
{
  "mustContain": ["FINAL"],
  "mustNotContain": ["DRAFT", "{{"],
  "noPlaceholders": true,
  "minTextLength": 100
}
```

## read --outline output

```json
{
  "file": "path",
  "meta": { "paragraphCount": 0, "tableCount": 0, "textLength": 0 },
  "outline": [{ "type": "heading", "level": 1, "text": "..." }],
  "tables": [{ "index": 0, "rowCount": 2, "colCount": 2, "headers": ["A", "B"] }]
}
```

## read --blocks output

```json
{
  "file": "path",
  "part": "word/document.xml",
  "blocks": [
    { "index": 0, "type": "heading", "level": 1, "text": "Title", "style": "Heading1", "runs": [] },
    { "index": 1, "type": "table", "rows": [["A", "B"]], "rowCount": 1, "colCount": 2 }
  ],
  "meta": { "blockCount": 2, "part": "word/document.xml", "range": null }
}
```

## edit ops

```json
{
  "ops": [
    { "op": "setText", "index": 0, "text": "new text" },
    { "op": "setCell", "index": 1, "row": 0, "col": 0, "text": "cell" },
    { "op": "insert", "after": 0, "block": { "type": "paragraph", "text": "inserted" } },
    { "op": "delete", "index": 2 },
    { "op": "setRunText", "index": 0, "runIndex": 0, "text": "run text" },
    { "op": "setRunStyle", "index": 0, "runIndex": 0, "bold": true, "color": "FF0000" },
    { "op": "setText", "part": "word/header1.xml", "index": 0, "text": "header" }
  ]
}
```

Supported `part` values: `word/document.xml` (default), `word/header1.xml` … `word/footer3.xml`.
