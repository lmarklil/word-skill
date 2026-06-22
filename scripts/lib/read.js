import mammoth from 'mammoth';
import { ensureFileExists } from './utils.js';

/** @param {string} html */
function parseTablesFromHtml(html) {
  const tables = [];
  const tableRe = /<table[^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch;
  while ((tableMatch = tableRe.exec(html)) !== null) {
    const rows = [];
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch;
    while ((rowMatch = rowRe.exec(tableMatch[1])) !== null) {
      const cells = [];
      const cellRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let cellMatch;
      while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
        const text = cellMatch[1].replace(/<[^>]+>/g, '').trim();
        cells.push(text);
      }
      if (cells.length) rows.push(cells);
    }
    if (rows.length) tables.push({ rows });
  }
  return tables;
}

/** @param {string} html */
function parseParagraphsFromHtml(html) {
  const paragraphs = [];
  const blockRe = /<(h[1-6]|p|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = blockRe.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const text = match[2].replace(/<[^>]+>/g, '').trim();
    if (!text) continue;
    if (tag.startsWith('h')) {
      paragraphs.push({ type: 'heading', level: Number(tag[1]), text });
    } else if (tag === 'li') {
      paragraphs.push({ type: 'listItem', text });
    } else {
      paragraphs.push({ type: 'paragraph', text });
    }
  }
  return paragraphs;
}

/**
 * @param {string} filePath
 * @param {{ withHtml?: boolean, withTables?: boolean, includeText?: boolean }} [options]
 */
export async function readDocument(filePath, options = {}) {
  await ensureFileExists(filePath);
  const withHtml = options.withHtml !== false && options.includeText !== false;
  const withTables = options.withTables !== false;
  const includeText = options.includeText !== false;

  const textResult = await mammoth.extractRawText({ path: filePath });
  const htmlResult = withHtml ? await mammoth.convertToHtml({ path: filePath }) : null;

  const paragraphs = htmlResult
    ? parseParagraphsFromHtml(htmlResult.value)
    : textResult.value
        .split(/\n+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({ type: 'paragraph', text }));

  const tables = htmlResult && withTables ? parseTablesFromHtml(htmlResult.value) : [];

  const result = {
    file: filePath,
    paragraphs,
    tables,
    meta: {
      paragraphCount: paragraphs.length,
      tableCount: tables.length,
      textLength: textResult.value.length,
      warnings: [
        ...textResult.messages.map((m) => m.message),
        ...(htmlResult?.messages.map((m) => m.message) || []),
      ],
    },
  };

  if (includeText) {
    result.text = textResult.value;
    if (htmlResult) result.html = htmlResult.value;
  }

  return result;
}

/** @param {string} filePath */
export async function readDocumentOutline(filePath) {
  const data = await readDocument(filePath, {
    withHtml: true,
    withTables: true,
    includeText: false,
  });

  const outline = data.paragraphs.map((p) => ({
    type: p.type,
    level: p.level,
    text: p.text.length > 200 ? `${p.text.slice(0, 200)}...` : p.text,
  }));

  const tableSummaries = data.tables.map((table, index) => ({
    index,
    rowCount: table.rows.length,
    colCount: table.rows[0]?.length || 0,
    headers: table.rows[0] || [],
  }));

  return {
    file: filePath,
    meta: data.meta,
    outline,
    tables: tableSummaries,
  };
}
