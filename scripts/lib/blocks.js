import { ensureFileExists } from './utils.js';
import { loadDocxZip, readPartText, saveDocxZip, writePartText } from './zip.js';

export const DEFAULT_PART = 'word/document.xml';

const CONTAINER_BY_PART = {
  'word/document.xml': { tag: 'body', sect: true },
  'word/header1.xml': { tag: 'hdr', sect: false },
  'word/header2.xml': { tag: 'hdr', sect: false },
  'word/header3.xml': { tag: 'hdr', sect: false },
  'word/footer1.xml': { tag: 'ftr', sect: false },
  'word/footer2.xml': { tag: 'ftr', sect: false },
  'word/footer3.xml': { tag: 'ftr', sect: false },
};

/** @param {string} partXml @param {string} tag */
function findContainerBounds(partXml, tag) {
  const openRe = new RegExp(`<w:${tag}(?=\\s|>)`);
  const openMatch = openRe.exec(partXml);
  if (!openMatch) throw new Error(`Container w:${tag} not found`);
  const openIdx = openMatch.index;
  const openEnd = partXml.indexOf('>', openIdx) + 1;
  const closeTag = `</w:${tag}>`;
  const closeIdx = partXml.indexOf(closeTag, openEnd);
  if (closeIdx === -1) throw new Error(`Container close tag not found for w:${tag}`);
  return { openEnd, closeIdx, closeTag };
}

/** @param {string} text */
function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** @param {string} xml @param {string} tag */
function tagOpenPattern(tag) {
  return new RegExp(`<w:${tag}(?=\\s|>)`, 'g');
}

/** @param {string} xml @param {string} tag @param {number} [from] */
function findTagOpen(xml, tag, from = 0) {
  const re = tagOpenPattern(tag);
  re.lastIndex = from;
  const match = re.exec(xml);
  return match ? match.index : -1;
}

/** @param {string} xml @param {string} tag */
function extractTopLevelElements(xml, tag) {
  const results = [];
  const closeTag = `</w:${tag}>`;
  let pos = 0;

  while (pos < xml.length) {
    const openIdx = findTagOpen(xml, tag, pos);
    if (openIdx === -1) break;
    const openEnd = xml.indexOf('>', openIdx);
    if (openEnd === -1) break;

    let depth = 1;
    let i = openEnd + 1;
    while (i < xml.length && depth > 0) {
      const nextOpen = findTagOpen(xml, tag, i);
      const nextClose = xml.indexOf(closeTag, i);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth += 1;
        i = nextOpen + 1;
      } else {
        depth -= 1;
        if (depth === 0) {
          results.push(xml.slice(openIdx, nextClose + closeTag.length));
          pos = nextClose + closeTag.length;
          break;
        }
        i = nextClose + closeTag.length;
      }
    }
    if (depth > 0) break;
  }

  return results;
}

/** @param {string} content */
function extractOrderedBlocks(content) {
  const blocks = [];
  let offset = 0;
  while (offset < content.length) {
    const rest = content.slice(offset);
    const pAt = findTagOpen(rest, 'p', 0);
    const tblAt = findTagOpen(rest, 'tbl', 0);
    if (pAt === -1 && tblAt === -1) break;

    let tag;
    let tagAt;
    if (pAt === -1) {
      tag = 'tbl';
      tagAt = tblAt;
    } else if (tblAt === -1) {
      tag = 'p';
      tagAt = pAt;
    } else if (pAt < tblAt) {
      tag = 'p';
      tagAt = pAt;
    } else {
      tag = 'tbl';
      tagAt = tblAt;
    }

    const absoluteStart = offset + tagAt;
    const elements = extractTopLevelElements(content.slice(absoluteStart), tag);
    if (!elements.length) break;
    blocks.push(elements[0]);
    offset = absoluteStart + elements[0].length;
  }
  return blocks;
}

/** @param {string} pXml */
function parseParagraphStyle(pXml) {
  const styleMatch = /<w:pStyle[^>]*w:val="([^"]+)"/.exec(pXml);
  return styleMatch ? styleMatch[1] : null;
}

/** @param {string} rXml */
function parseRun(rXml) {
  const textMatch = /<w:t[^>]*>([^<]*)<\/w:t>/.exec(rXml);
  const text = textMatch ? textMatch[1] : '';
  const bold = /<w:b(?:\s|\/|>)/.test(rXml);
  const italics = /<w:i(?:\s|\/|>)/.test(rXml);
  const colorMatch = /<w:color[^>]*w:val="([^"]+)"/.exec(rXml);
  const run = { text };
  if (bold) run.bold = true;
  if (italics) run.italics = true;
  if (colorMatch) run.color = colorMatch[1];
  return run;
}

/** @param {string} pXml */
function parseParagraphRuns(pXml) {
  const runs = [];
  const runRe = /<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g;
  let match;
  while ((match = runRe.exec(pXml)) !== null) {
    const run = parseRun(match[0]);
    if (run.text) runs.push(run);
  }
  return runs;
}

/** @param {string} pXml */
function paragraphText(pXml) {
  const texts = [];
  const re = /<w:t[^>]*>([^<]*)<\/w:t>/g;
  let match;
  while ((match = re.exec(pXml)) !== null) texts.push(match[1]);
  return texts.join('');
}

/** @param {string} tcXml */
function cellText(tcXml) {
  const pMatch = /<w:p[\s>][\s\S]*?<\/w:p>/.exec(tcXml);
  return pMatch ? paragraphText(pMatch[0]) : '';
}

/** @param {string} tblXml */
function parseTableRows(tblXml) {
  const rows = [];
  const trRe = /<w:tr[\s>][\s\S]*?<\/w:tr>/g;
  let trMatch;
  while ((trMatch = trRe.exec(tblXml)) !== null) {
    const cells = [];
    const tcRe = /<w:tc[\s>][\s\S]*?<\/w:tc>/g;
    let tcMatch;
    while ((tcMatch = tcRe.exec(trMatch[0])) !== null) {
      cells.push(cellText(tcMatch[0]));
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

/** @param {string} pXml @param {string} text @param {{ preserveStyle?: boolean }} [opts] */
export function buildParagraphXml(pXml, text, opts = {}) {
  const preserveStyle = opts.preserveStyle !== false;
  const pPrMatch = /<w:pPr[\s\S]*?<\/w:pPr>/.exec(pXml);
  const pPr = preserveStyle && pPrMatch ? pPrMatch[0] : '';
  const escaped = escapeXml(text);
  return `<w:p>${pPr}<w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
}

/** @param {string} tcXml @param {string} text */
export function setCellTextInXml(tcXml, text) {
  const escaped = escapeXml(text);
  const tcPrMatch = /<w:tcPr[\s\S]*?<\/w:tcPr>/.exec(tcXml);
  const tcPr = tcPrMatch ? tcPrMatch[0] : '';
  return `<w:tc>${tcPr}<w:p><w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p></w:tc>`;
}

/** @param {object} block */
export function blockToParagraphXml(block) {
  const text = block.text || '';
  const escaped = escapeXml(text);
  let pPr = '';
  if (block.type === 'heading' && block.level) {
    pPr = `<w:pPr><w:pStyle w:val="Heading${block.level}"/></w:pPr>`;
  } else if (block.style) {
    pPr = `<w:pPr><w:pStyle w:val="${escapeXml(block.style)}"/></w:pPr>`;
  }

  if (block.runs && block.runs.length) {
    const runsXml = block.runs
      .map((run) => {
        let rPr = '';
        const parts = [];
        if (run.bold) parts.push('<w:b/>');
        if (run.italics) parts.push('<w:i/>');
        if (run.color) parts.push(`<w:color w:val="${escapeXml(run.color)}"/>`);
        if (parts.length) rPr = `<w:rPr>${parts.join('')}</w:rPr>`;
        return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text || '')}</w:t></w:r>`;
      })
      .join('');
    return `<w:p>${pPr}${runsXml}</w:p>`;
  }

  return `<w:p>${pPr}<w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
}

/** @param {object} block */
export function blockToTableXml(block) {
  const rows = block.rows || [];
  const rowsXml = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const escaped = escapeXml(String(cell ?? ''));
          return `<w:tc><w:p><w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p></w:tc>`;
        })
        .join('');
      return `<w:tr>${cells}</w:tr>`;
    })
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid/>${rowsXml}</w:tbl>`;
}

/** @param {string} blockXml @param {number} index */
function blockToModel(blockXml, index) {
  if (blockXml.startsWith('<w:p')) {
    const style = parseParagraphStyle(blockXml);
    const runs = parseParagraphRuns(blockXml);
    const text = paragraphText(blockXml);
    const model = {
      index,
      type: style && /^Heading\d$/i.test(style) ? 'heading' : 'paragraph',
      text,
      runs,
    };
    if (style) {
      model.style = style;
      const levelMatch = /Heading(\d)/i.exec(style);
      if (levelMatch) model.level = Number(levelMatch[1]);
    }
    return model;
  }

  if (blockXml.startsWith('<w:tbl')) {
    const rows = parseTableRows(blockXml);
    return {
      index,
      type: 'table',
      rows,
      rowCount: rows.length,
      colCount: rows[0]?.length || 0,
    };
  }

  return { index, type: 'unknown', text: '' };
}

/** @param {string} partXml @param {string} part */
export function parseContainerBlocks(partXml, part = DEFAULT_PART) {
  const container = CONTAINER_BY_PART[part];
  if (!container) throw new Error(`Unsupported part: ${part}`);

  const { openEnd, closeIdx, closeTag } = findContainerBounds(partXml, container.tag);
  const inner = partXml.slice(openEnd, closeIdx);

  let sectPr = '';
  if (container.sect) {
    const sectMatch = /<w:sectPr[\s\S]*<\/w:sectPr>/.exec(inner);
    if (sectMatch) sectPr = sectMatch[0];
  }

  const content = container.sect ? inner.replace(/<w:sectPr[\s\S]*<\/w:sectPr>/, '') : inner;
  const rawBlocks = extractOrderedBlocks(content);

  return {
    part,
    sectPr,
    rawBlocks,
    container,
    partXml,
    closeIdx,
    closeTag,
    openEnd,
  };
}

/** @param {string} partXml @param {string[]} rawBlocks @param {object} container @param {string} sectPr */
export function serializeContainer(partXml, rawBlocks, state, sectPr = '') {
  const { openEnd, closeIdx, closeTag, container } = state;
  const before = partXml.slice(0, openEnd);
  const after = partXml.slice(closeIdx);
  const body = rawBlocks.join('') + (container.sect ? sectPr : '');
  return `${before}${body}${after}`;
}

/**
 * @param {string} filePath
 * @param {{ part?: string, range?: string }} [options]
 */
export async function readBlocksFromDocx(filePath, options = {}) {
  await ensureFileExists(filePath);
  const part = options.part || DEFAULT_PART;
  const zip = await loadDocxZip(filePath);
  const partXml = readPartText(zip, part);
  if (!partXml) throw new Error(`Part not found: ${part}`);

  const parsed = parseContainerBlocks(partXml, part);
  let blocks = parsed.rawBlocks.map((xml, index) => blockToModel(xml, index));

  if (options.range) {
    const [startStr, endStr] = options.range.split(':');
    const start = Number(startStr);
    const end = endStr != null ? Number(endStr) : start;
    blocks = blocks.filter((b) => b.index >= start && b.index <= end);
  }

  return {
    file: filePath,
    part,
    blocks,
    meta: {
      blockCount: parsed.rawBlocks.length,
      part,
      range: options.range || null,
    },
  };
}

/** @param {string} part */
export function resolvePart(part) {
  return part || DEFAULT_PART;
}

/** @param {import('pizzip')} zip @param {string} part */
export function loadPartState(zip, part = DEFAULT_PART) {
  const partXml = readPartText(zip, part);
  if (!partXml) throw new Error(`Part not found: ${part}`);
  return parseContainerBlocks(partXml, part);
}

/** @param {import('pizzip')} zip @param {object} state */
export function savePartState(zip, state) {
  const newXml = serializeContainer(state.partXml, state.rawBlocks, state, state.sectPr);
  writePartText(zip, state.part, newXml);
}

/** @param {string} tblXml @param {number} row @param {number} col */
export function getTableCellXml(tblXml, row, col) {
  const trElements = extractTopLevelElements(tblXml, 'tr');
  if (row < 0 || row >= trElements.length) {
    throw new Error(`Table row ${row} out of range (0-${trElements.length - 1})`);
  }
  const tcElements = extractTopLevelElements(trElements[row], 'tc');
  if (col < 0 || col >= tcElements.length) {
    throw new Error(`Table col ${col} out of range (0-${tcElements.length - 1})`);
  }
  return { trXml: trElements[row], tcXml: tcElements[col], trElements, tcElements, row, col };
}

/** @param {string} trXml @param {number} col @param {string} newTcXml */
export function replaceTableCell(trXml, col, newTcXml) {
  const tcElements = extractTopLevelElements(trXml, 'tc');
  if (col < 0 || col >= tcElements.length) {
    throw new Error(`Table col ${col} out of range`);
  }
  tcElements[col] = newTcXml;
  const trOpen = trXml.slice(0, trXml.indexOf('>') + 1);
  return `${trOpen}${tcElements.join('')}</w:tr>`;
}

/** @param {string} pXml @param {number} runIndex */
export function getRunXml(pXml, runIndex) {
  const runs = [];
  const runRe = /<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g;
  let match;
  while ((match = runRe.exec(pXml)) !== null) runs.push(match[0]);
  if (runIndex < 0 || runIndex >= runs.length) {
    throw new Error(`Run index ${runIndex} out of range (0-${runs.length - 1})`);
  }
  return { runs, runXml: runs[runIndex], runIndex };
}

/** @param {string} pXml @param {number} runIndex @param {string} newRunXml */
export function replaceRunInParagraph(pXml, runIndex, newRunXml) {
  const { runs } = getRunXml(pXml, runIndex);
  runs[runIndex] = newRunXml;
  const pPrMatch = /<w:pPr[\s\S]*?<\/w:pPr>/.exec(pXml);
  const pPr = pPrMatch ? pPrMatch[0] : '';
  return `<w:p>${pPr}${runs.join('')}</w:p>`;
}

/** @param {string} runXml @param {object} style */
export function applyRunStyle(runXml, style) {
  let rPr = '';
  const rPrMatch = /<w:rPr[\s\S]*?<\/w:rPr>/.exec(runXml);
  const existing = rPrMatch ? rPrMatch[0] : '<w:rPr></w:rPr>';
  let inner = rPrMatch ? rPrMatch[0].replace(/<\/?w:rPr>/g, '') : '';

  if (style.bold === true) inner = inner.replace(/<w:b[^/]*\/>/g, '') + '<w:b/>';
  if (style.bold === false) inner = inner.replace(/<w:b[^/]*\/>/g, '');
  if (style.italics === true) inner = inner.replace(/<w:i[^/]*\/>/g, '') + '<w:i/>';
  if (style.italics === false) inner = inner.replace(/<w:i[^/]*\/>/g, '');
  if (style.color) {
    inner = inner.replace(/<w:color[^/]*\/>/g, '');
    inner += `<w:color w:val="${escapeXml(style.color)}"/>`;
  }

  rPr = `<w:rPr>${inner}</w:rPr>`;
  if (rPrMatch) return runXml.replace(rPrMatch[0], rPr);
  return runXml.replace(/<w:r([^>]*)>/, `<w:r$1>${rPr}`);
}

/** @param {string} runXml @param {string} text */
export function setRunText(runXml, text) {
  const escaped = escapeXml(text);
  if (/<w:t[^>]*>/.test(runXml)) {
    return runXml.replace(/<w:t[^>]*>[^<]*<\/w:t>/, `<w:t xml:space="preserve">${escaped}</w:t>`);
  }
  return runXml.replace(/<\/w:r>/, `<w:t xml:space="preserve">${escaped}</w:t></w:r>`);
}

/** @param {object} block */
export function insertBlockXml(block) {
  const type = block.type || 'paragraph';
  if (type === 'table') return blockToTableXml(block);
  return blockToParagraphXml(block);
}
