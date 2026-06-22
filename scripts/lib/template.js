import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { ensureFileExists, readBinaryFile, writeBinaryFile } from './utils.js';

/** @param {string} templatePath @param {object} mapping @param {string} outputPath */
export async function fillTemplate(templatePath, mapping, outputPath) {
  await ensureFileExists(templatePath);
  const buffer = await readBinaryFile(templatePath);
  const zip = new PizZip(buffer);

  const data = mapping.data || mapping.placeholders || mapping;
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
    delimiters: { start: '{{', end: '}}' },
  });

  try {
    doc.render(data);
  } catch (err) {
    const hint =
      'Placeholders must be continuous text (not split across Word runs). Re-type {{key}} in Word or use write to generate template.';
    const message = err.properties?.errors
      ? `${err.message}: ${err.properties.errors.map((e) => e.message).join('; ')}. ${hint}`
      : `${err.message}. ${hint}`;
    throw new Error(message);
  }

  const out = doc.getZip().generate({
    type: 'nodebuffer',
    compression: 'DEFLATE',
  });
  await writeBinaryFile(outputPath, out);

  return {
    input: templatePath,
    output: outputPath,
    keys: Object.keys(data),
    replacedCount: Object.keys(data).length,
  };
}
