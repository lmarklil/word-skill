# Word Skill CLI Reference

## Global options

| Option | Description |
|--------|-------------|
| `--skill-root <path>` | Override skill root (or `WORD_SKILL_ROOT` env) |

## Commands

### doctor

Check Node >= 18, dependencies, fixtures, read pipeline.

```bash
node scripts/cli.js doctor
```

### inspect `<file>`

| Option | Default | Description |
|--------|---------|-------------|
| `--output <path>` | stdout | Write JSON to file |

Returns: `parts`, `meta`, `placeholders`, `preview`.

### read `<file>`

| Option | Default | Description |
|--------|---------|-------------|
| `--no-html` | false | Skip HTML conversion |
| `--no-tables` | false | Skip table extraction |
| `--no-text` | false | Omit `text` and `html` fields |
| `--outline` | false | Output heading/table summary only |
| `--blocks` | false | Output indexed OOXML blocks for `edit` |
| `--part <path>` | `word/document.xml` | OOXML part for `--blocks` |
| `--range <range>` | all | Block index range for `--blocks`, e.g. `3:8` |
| `--output <path>` | stdout | Write JSON to file |

### edit `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--ops <path>` | yes | Edit operations JSON (`-` for stdin) |
| `--output <path>` | yes | Output .docx |

Ops: `setText`, `setCell`, `insert`, `delete`, `setRunText`, `setRunStyle`. Exits 1 when `ok: false`.

### validate `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--schema <path>` | no | Assertions JSON (`-` for stdin) |

Schema fields: `mustContain`, `mustNotContain`, `noPlaceholders`, `minTextLength`.

### patch `<file>`

Exits with code 1 when `totalReplacements === 0`. Response includes `ok` and `suggestion`.

### inspect `<file>`

Returns `placeholderHealth` and `placeholderDetails` for template readiness.

Returns: `text`, `paragraphs[]`, `tables[]`, `meta`, optional `html`.

### write `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--data <path>` | yes | Document JSON (`-` for stdin) |

### patch `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--rules <path>` | yes | Rules JSON (`-` for stdin) |
| `--output <path>` | yes | Output .docx |

### template `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--map <path>` | yes | Placeholder data JSON (`-` for stdin) |
| `--output <path>` | yes | Output .docx |

### convert `<file>`

| Option | Required | Description |
|--------|----------|-------------|
| `--format <fmt>` | yes | `text`, `html`, `markdown` |
| `--output <path>` | no | Output file (omit to return content in JSON) |

## Setup

```bash
cd ~/.cursor/skills/word
npm install
node scripts/generate-fixtures.js
node scripts/cli.js doctor
npm test
```
