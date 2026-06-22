import mammoth from 'mammoth';
import { ensureFileExists } from './utils.js';
import {
  analyzePlaceholderHealth,
  countXmlElements,
  extractPlaceholders,
  listDocParts,
  loadDocxZip,
  readPartText,
} from './zip.js';

/** @param {string} filePath @param {object} [_options] */
export async function inspectDocument(filePath, _options = {}) {
  await ensureFileExists(filePath);
  const zip = await loadDocxZip(filePath);
  const parts = listDocParts(zip);
  const mainXml = readPartText(zip, 'word/document.xml') || '';

  const placeholders = extractPlaceholders(mainXml);
  for (const part of parts) {
    if (part === 'word/document.xml') continue;
    const xml = readPartText(zip, part);
    if (xml) extractPlaceholders(xml).forEach((p) => placeholders.push(p));
  }
  const uniquePlaceholders = [...new Set(placeholders)];

  let placeholderHealth = 'none';
  let placeholderDetails = {};
  const allXml = parts
    .map((part) => readPartText(zip, part))
    .filter(Boolean)
    .join('');
  if (uniquePlaceholders.length > 0) {
    const health = analyzePlaceholderHealth(allXml, uniquePlaceholders);
    placeholderHealth = health.placeholderHealth;
    placeholderDetails = health.placeholderDetails;
  }

  const paragraphCount = countXmlElements(mainXml, 'p');
  const tableCount = countXmlElements(mainXml, 'tbl');

  const textResult = await mammoth.extractRawText({ path: filePath });
  const preview = textResult.value.trim().slice(0, 500);

  return {
    file: filePath,
    parts,
    meta: {
      paragraphCount,
      tableCount,
      placeholderCount: uniquePlaceholders.length,
      textLength: textResult.value.length,
      warnings: textResult.messages.map((m) => m.message),
    },
    placeholders: uniquePlaceholders,
    placeholderHealth,
    placeholderDetails,
    preview,
  };
}
