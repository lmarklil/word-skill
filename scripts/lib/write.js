import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

/** @param {number} level */
function headingLevel(level) {
  const map = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
    4: HeadingLevel.HEADING_4,
    5: HeadingLevel.HEADING_5,
    6: HeadingLevel.HEADING_6,
  };
  return map[level] || HeadingLevel.HEADING_1;
}

/** @param {object} block */
function buildBlock(block) {
  const type = block.type || 'paragraph';

  if (type === 'heading') {
    return new Paragraph({
      text: block.text || '',
      heading: headingLevel(block.level || 1),
    });
  }

  if (type === 'table') {
    const rows = (block.rows || []).map(
      (row) =>
        new TableRow({
          children: row.map(
            (cell) =>
              new TableCell({
                children: [new Paragraph(String(cell ?? ''))],
                width: { size: 100 / row.length, type: WidthType.PERCENTAGE },
              }),
          ),
        }),
    );
    return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
  }

  if (type === 'list') {
    return (block.items || []).map(
      (item) =>
        new Paragraph({
          text: String(item),
          bullet: { level: block.level || 0 },
        }),
    );
  }

  if (type === 'break') {
    return new Paragraph({ text: '' });
  }

  const runs = [];
  if (block.runs && Array.isArray(block.runs)) {
    for (const run of block.runs) {
      runs.push(
        new TextRun({
          text: run.text || '',
          bold: run.bold,
          italics: run.italics,
          underline: run.underline ? {} : undefined,
          size: run.size ? run.size * 2 : undefined,
          color: run.color,
          font: run.font,
        }),
      );
    }
  } else {
    runs.push(
      new TextRun({
        text: block.text || '',
        bold: block.bold,
        italics: block.italics,
        underline: block.underline ? {} : undefined,
        size: block.size ? block.size * 2 : undefined,
        color: block.color,
        font: block.font,
      }),
    );
  }

  return new Paragraph({ children: runs });
}

/** @param {object} data */
function buildDocument(data) {
  const sections = data.sections || [{ children: data.children || data.blocks || [] }];
  const docSections = sections.map((section) => {
    const children = [];
    for (const block of section.children || []) {
      const built = buildBlock(block);
      if (Array.isArray(built)) children.push(...built);
      else children.push(built);
    }
    return { children };
  });

  return new Document({
    title: data.title,
    creator: data.creator || 'word-skill',
    sections: docSections,
  });
}

/** @param {string} outputPath @param {object} data */
export async function writeDocument(outputPath, data) {
  const doc = buildDocument(data);
  const buffer = await Packer.toBuffer(doc);
  const { writeBinaryFile } = await import('./utils.js');
  await writeBinaryFile(outputPath, buffer);

  const blockCount = (data.sections || [{ children: data.children || data.blocks || [] }]).reduce(
    (sum, s) => sum + (s.children?.length || 0),
    0,
  );

  return {
    output: outputPath,
    blockCount,
    title: data.title || null,
  };
}
