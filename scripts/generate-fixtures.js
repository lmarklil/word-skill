import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PizZip from 'pizzip';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
} from 'docx';
import { buildMinimalDocx } from './lib/minimal-docx.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.resolve(__dirname, '../fixtures');

const HEADER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t xml:space="preserve">Fixture Header</w:t></w:r></w:p>
</w:hdr>`;

/** @param {Buffer} buffer */
function addHeaderPart(buffer) {
  const zip = new PizZip(buffer);
  zip.file('word/header1.xml', HEADER_XML);
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function main() {
  await fs.mkdir(fixturesDir, { recursive: true });

  const templateDoc = new Document({    sections: [
      {
        children: [
          new Paragraph({
            text: 'Sample Report',
            heading: HeadingLevel.HEADING_1,
          }),
          new Paragraph({ text: 'Customer: {{customer}}' }),
          new Paragraph({ text: 'Date: {{date}}' }),
          new Paragraph({ text: 'Summary paragraph for testing read/inspect.' }),
          new Table({
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph('Item')] }),
                  new TableCell({ children: [new Paragraph('Qty')] }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph('Widget')] }),
                  new TableCell({ children: [new Paragraph('3')] }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(templateDoc);
  const withHeader = addHeaderPart(buffer);
  await fs.writeFile(path.join(fixturesDir, 'sample.docx'), withHeader);
  const templateBuffer = buildMinimalDocx([
    'Sample Report',
    'Customer: {{customer}}',
    'Date: {{date}}',
    'Summary paragraph for testing read/inspect.',
  ]);
  await fs.writeFile(path.join(fixturesDir, 'template.docx'), templateBuffer);

  console.log('Generated fixtures/sample.docx and fixtures/template.docx');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
