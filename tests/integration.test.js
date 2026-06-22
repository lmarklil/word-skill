import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDoctor } from '../scripts/lib/doctor.js';
import { inspectDocument } from '../scripts/lib/inspect.js';
import { readDocument, readDocumentOutline } from '../scripts/lib/read.js';
import { readBlocksFromDocx } from '../scripts/lib/blocks.js';
import { editDocument } from '../scripts/lib/edit.js';
import { writeDocument } from '../scripts/lib/write.js';
import { fillTemplate } from '../scripts/lib/template.js';
import { patchDocument } from '../scripts/lib/patch.js';
import { convertDocument } from '../scripts/lib/convert.js';
import { validateDocument } from '../scripts/lib/validate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sample = path.join(root, 'fixtures', 'sample.docx');
const template = path.join(root, 'fixtures', 'template.docx');
const tmpDir = path.join(root, 'fixtures', '_tmp');

test('doctor passes when fixtures exist', async () => {
  const result = await runDoctor();
  assert.equal(result.ok, true, JSON.stringify(result.checks, null, 2));
});

test('inspect returns structure and placeholder health', async () => {
  const sampleResult = await inspectDocument(sample);
  assert.ok(sampleResult.meta.paragraphCount >= 1);

  const templateResult = await inspectDocument(template);
  assert.ok(templateResult.placeholders.includes('customer'));
  assert.equal(templateResult.placeholderHealth, 'ok');
});

test('read --blocks returns stable indices', async () => {
  const result = await readBlocksFromDocx(sample);
  assert.ok(result.meta.blockCount >= 5);
  assert.equal(result.blocks[0].type, 'heading');
  assert.ok(result.blocks[0].text.includes('Sample Report'));
  assert.equal(result.blocks.at(-1).type, 'table');
});

test('read --blocks --range filters indices', async () => {
  const result = await readBlocksFromDocx(sample, { range: '1:2' });
  assert.equal(result.blocks.length, 2);
  assert.equal(result.blocks[0].index, 1);
});

test('read extracts paragraphs and tables', async () => {
  const result = await readDocument(sample, {});
  assert.ok(result.paragraphs.length >= 1);
  assert.ok(result.text.includes('Sample Report'));
});

test('read --no-text omits text field', async () => {
  const result = await readDocument(sample, { includeText: false });
  assert.equal(result.text, undefined);
  assert.equal(result.html, undefined);
  assert.ok(result.paragraphs.length >= 1);
});

test('read --outline returns summary only', async () => {
  const result = await readDocumentOutline(sample);
  assert.ok(result.outline.length >= 1);
  assert.ok(result.meta.textLength > 0);
  assert.equal(result.text, undefined);
});

test('write creates docx from JSON', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'written.docx');
  const result = await writeDocument(out, {
    title: 'Test Doc',
    children: [
      { type: 'heading', level: 1, text: 'Hello' },
      { type: 'paragraph', text: 'World', bold: true },
      { type: 'table', rows: [['A', 'B'], ['1', '2']] },
    ],
  });
  assert.equal(result.blockCount, 3);
  const read = await readDocument(out, {});
  assert.ok(read.text.includes('Hello'));
});

test('edit setText modifies paragraph', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'edit-settext.docx');
  const result = await editDocument(sample, {
    ops: [{ op: 'setText', index: 3, text: 'Revised clause text.' }],
  }, out);
  assert.equal(result.ok, true);
  const blocks = await readBlocksFromDocx(out);
  assert.ok(blocks.blocks.some((b) => b.text === 'Revised clause text.'));
  const valid = await validateDocument(out, { mustContain: ['Revised clause text.'] });
  assert.equal(valid.valid, true);
});

test('edit setCell modifies table cell', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const blocks = await readBlocksFromDocx(sample);
  const tableIndex = blocks.blocks.findIndex((b) => b.type === 'table');
  const out = path.join(tmpDir, 'edit-setcell.docx');
  const result = await editDocument(sample, {
    ops: [{ op: 'setCell', index: tableIndex, row: 1, col: 0, text: 'Gadget' }],
  }, out);
  assert.equal(result.ok, true);
  const updated = await readBlocksFromDocx(out);
  const table = updated.blocks.find((b) => b.type === 'table');
  assert.equal(table.rows[1][0], 'Gadget');
});

test('edit insert and delete change block count', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'edit-insert-delete.docx');
  const result = await editDocument(sample, {
    ops: [
      { op: 'insert', after: 0, block: { type: 'paragraph', text: 'New intro line' } },
      { op: 'delete', index: 4 },
    ],
  }, out);
  assert.equal(result.ok, true);
  const blocks = await readBlocksFromDocx(out);
  assert.equal(blocks.meta.blockCount, 5);
  assert.ok(blocks.blocks.some((b) => b.text === 'New intro line'));
});

test('edit invalid index returns ok false', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'edit-invalid.docx');
  const result = await editDocument(sample, {
    ops: [{ op: 'setText', index: 99, text: 'X' }],
  }, out);
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
});

test('edit setRunStyle applies bold', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'edit-runstyle.docx');
  const result = await editDocument(sample, {
    ops: [{ op: 'setRunStyle', index: 1, runIndex: 0, bold: true, color: 'FF0000' }],
  }, out);
  assert.equal(result.ok, true);
  const blocks = await readBlocksFromDocx(out);
  assert.equal(blocks.blocks[1].runs[0].bold, true);
  assert.equal(blocks.blocks[1].runs[0].color, 'FF0000');
});

test('read and edit header part', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const inspect = await inspectDocument(sample);
  assert.ok(inspect.parts.includes('word/header1.xml'));

  const headerBlocks = await readBlocksFromDocx(sample, { part: 'word/header1.xml' });
  assert.equal(headerBlocks.blocks[0].text, 'Fixture Header');

  const out = path.join(tmpDir, 'edit-header.docx');
  const result = await editDocument(sample, {
    ops: [{ op: 'setText', part: 'word/header1.xml', index: 0, text: 'Updated Header' }],
  }, out);
  assert.equal(result.ok, true);
  const updated = await readBlocksFromDocx(out, { part: 'word/header1.xml' });
  assert.equal(updated.blocks[0].text, 'Updated Header');
});

test('template fills placeholders', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'filled.docx');
  await fillTemplate(template, { customer: 'Acme Corp', date: '2026-06-15' }, out);
  const read = await readDocument(out, {});
  assert.ok(read.text.includes('Acme Corp'));
});

test('patch replaces text', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'patched.docx');
  const result = await patchDocument(sample, { rules: [{ find: 'Widget', replace: 'Gadget' }] }, out);
  assert.equal(result.ok, true);
  assert.ok(result.totalReplacements > 0);
  const read = await readDocument(out, {});
  assert.ok(read.text.includes('Gadget'));
});

test('patch zero replacements returns ok false', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'patched-zero.docx');
  const result = await patchDocument(
    sample,
    { rules: [{ find: 'NONEXISTENT_STRING_XYZ', replace: 'Y' }] },
    out,
  );
  assert.equal(result.ok, false);
  assert.ok(result.suggestion);
});

test('validate passes on filled template', async () => {
  await fs.mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, 'validated.docx');
  await fillTemplate(template, { customer: 'Test User', date: '2026-01-01' }, out);
  const result = await validateDocument(out, {
    mustContain: ['Test User'],
    mustNotContain: ['{{'],
    noPlaceholders: true,
  });
  assert.equal(result.valid, true);
});

test('validate fails on missing text', async () => {
  const result = await validateDocument(sample, {
    mustContain: ['THIS_TEXT_DOES_NOT_EXIST'],
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
});

test('convert to markdown', async () => {
  const result = await convertDocument(sample, 'markdown');
  assert.ok(result.content.includes('Sample Report'));
});
