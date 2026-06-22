import mammoth from 'mammoth';
import { ensureFileExists } from './utils.js';
import { extractPlaceholders, listDocParts, loadDocxZip, readPartText } from './zip.js';

/**
 * @param {string} filePath
 * @param {object} schema
 */
export async function validateDocument(filePath, schema = {}) {
  await ensureFileExists(filePath);
  const errors = [];

  const textResult = await mammoth.extractRawText({ path: filePath });
  const text = textResult.value;

  for (const fragment of schema.mustContain || []) {
    if (!text.includes(fragment)) {
      errors.push(`Missing required text: "${fragment}"`);
    }
  }

  for (const fragment of schema.mustNotContain || []) {
    if (text.includes(fragment)) {
      errors.push(`Forbidden text found: "${fragment}"`);
    }
  }

  if (schema.noPlaceholders) {
    const zip = await loadDocxZip(filePath);
    const found = new Set();
    for (const part of listDocParts(zip)) {
      const xml = readPartText(zip, part);
      if (xml) extractPlaceholders(xml).forEach((p) => found.add(p));
    }
    if (found.size > 0) {
      errors.push(`Unresolved placeholders: ${[...found].join(', ')}`);
    }
  }

  if (schema.minTextLength != null && text.length < schema.minTextLength) {
    errors.push(`Text length ${text.length} is below minimum ${schema.minTextLength}`);
  }

  return {
    valid: errors.length === 0,
    file: filePath,
    errors,
    meta: { textLength: text.length },
  };
}

/** @param {string} filePath @param {object} schema */
export async function validateOrExit(filePath, schema) {
  const result = await validateDocument(filePath, schema);
  if (!result.valid) {
    process.exitCode = 1;
  }
  return result;
}
