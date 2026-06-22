import PizZip from 'pizzip';
import { readBinaryFile, writeBinaryFile } from './utils.js';

const DOC_PARTS = [
  'word/document.xml',
  'word/header1.xml',
  'word/header2.xml',
  'word/header3.xml',
  'word/footer1.xml',
  'word/footer2.xml',
  'word/footer3.xml',
];

/** @param {string} filePath */
export async function loadDocxZip(filePath) {
  const buffer = await readBinaryFile(filePath);
  return new PizZip(buffer);
}

/** @param {PizZip} zip @param {string} outputPath */
export async function saveDocxZip(zip, outputPath) {
  const buffer = zip.generate({
    type: 'nodebuffer',
    compression: 'DEFLATE',
  });
  await writeBinaryFile(outputPath, buffer);
}

/** @param {PizZip} zip */
export function listDocParts(zip) {
  return DOC_PARTS.filter((part) => zip.file(part) !== null);
}

/** @param {PizZip} zip @param {string} part */
export function readPartText(zip, part) {
  const file = zip.file(part);
  if (!file) return null;
  return file.asText();
}

/** @param {PizZip} zip @param {string} part @param {string} content */
export function writePartText(zip, part, content) {
  zip.file(part, content);
}

/** @param {string} xml */
export function extractPlaceholders(xml) {
  const found = new Set();
  const re = /\{\{([^}#/][^}]*)\}\}/g;
  let match;
  while ((match = re.exec(xml)) !== null) {
    found.add(match[1].trim());
  }
  return [...found];
}

/** @param {string} xml */
export function countXmlElements(xml, tag) {
  const re = new RegExp(`<w:${tag}[^>]*>`, 'g');
  return (xml.match(re) || []).length;
}

/** @param {string} xml */
export function extractWtTexts(xml) {
  const texts = [];
  const re = /<w:t[^>]*>([^<]*)<\/w:t>/g;
  let match;
  while ((match = re.exec(xml)) !== null) {
    texts.push(match[1]);
  }
  return texts;
}

/**
 * Detect whether {{placeholders}} sit in a single XML run or are split.
 * @param {string} xml
 * @param {string[]} placeholderNames
 */
export function analyzePlaceholderHealth(xml, placeholderNames) {
  const wtTexts = extractWtTexts(xml);
  const joined = wtTexts.join('');
  const details = {};

  for (const name of placeholderNames) {
    const token = `{{${name}}}`;
    if (wtTexts.some((t) => t.includes(token))) {
      details[name] = 'ok';
    } else if (joined.includes(token)) {
      details[name] = 'split';
    } else {
      details[name] = 'unknown';
    }
  }

  const values = Object.values(details);
  let placeholderHealth = 'none';
  if (values.length > 0) {
    if (values.every((v) => v === 'ok')) placeholderHealth = 'ok';
    else if (values.some((v) => v === 'split')) placeholderHealth = 'split';
    else placeholderHealth = 'unknown';
  }

  return { placeholderHealth, placeholderDetails: details };
}
