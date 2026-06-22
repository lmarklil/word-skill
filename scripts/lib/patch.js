import { ensureFileExists } from './utils.js';
import {
  listDocParts,
  loadDocxZip,
  readPartText,
  saveDocxZip,
  writePartText,
} from './zip.js';

/**
 * Apply find/replace rules to docx XML parts.
 * @param {string} filePath
 * @param {object} rules
 * @param {string} outputPath
 */
export async function patchDocument(filePath, rules, outputPath) {
  await ensureFileExists(filePath);
  const zip = await loadDocxZip(filePath);
  const parts = listDocParts(zip);
  const replaceRules = rules.rules || rules.replacements || [];

  if (!Array.isArray(replaceRules) || replaceRules.length === 0) {
    throw new Error('patch requires rules array: [{ "find": "...", "replace": "..." }]');
  }

  let totalReplacements = 0;
  const applied = [];

  for (const part of parts) {
    let xml = readPartText(zip, part);
    if (!xml) continue;
    let partCount = 0;

    for (const rule of replaceRules) {
      const find = rule.find ?? rule.search ?? rule.when?.contains;
      const replace = rule.replace ?? rule.set ?? rule.with ?? '';
      if (!find) continue;

      const escaped = String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'g');
      const before = xml;
      xml = xml.replace(re, String(replace));
      if (xml !== before) {
        const count = (before.match(re) || []).length;
        partCount += count;
        applied.push({ part, find, replace, count });
      }
    }

    if (partCount > 0) {
      writePartText(zip, part, xml);
      totalReplacements += partCount;
    }
  }

  await saveDocxZip(zip, outputPath);

  const result = {
    ok: totalReplacements > 0,
    input: filePath,
    output: outputPath,
    totalReplacements,
    applied,
  };

  if (totalReplacements === 0) {
    result.suggestion =
      'No replacements made. Run inspect --output and check preview for exact text; try template if placeholders exist, or verify find string matches document text (Word may split text across XML runs).';
  }

  return result;
}
