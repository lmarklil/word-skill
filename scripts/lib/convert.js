import mammoth from 'mammoth';
import { ensureFileExists, writeTextFile } from './utils.js';

/** @param {string} html */
function htmlToMarkdown(html) {
  let md = html;
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n');
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n');
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n');
  md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '#### $1\n\n');
  md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**');
  md = md.replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**');
  md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*');
  md = md.replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*');
  md = md.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n');
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n');
  md = md.replace(/<br\s*\/?>/gi, '\n');
  md = md.replace(/<[^>]+>/g, '');
  md = md.replace(/\n{3,}/g, '\n\n');
  return md.trim();
}

/** @param {string} filePath @param {string} format @param {string} [outputPath] */
export async function convertDocument(filePath, format, outputPath) {
  await ensureFileExists(filePath);
  const fmt = format.toLowerCase();

  if (fmt === 'text' || fmt === 'txt') {
    const result = await mammoth.extractRawText({ path: filePath });
    if (outputPath) await writeTextFile(outputPath, result.value);
    return {
      input: filePath,
      format: 'text',
      output: outputPath || null,
      content: outputPath ? undefined : result.value,
      length: result.value.length,
    };
  }

  if (fmt === 'html') {
    const result = await mammoth.convertToHtml({ path: filePath });
    if (outputPath) await writeTextFile(outputPath, result.value);
    return {
      input: filePath,
      format: 'html',
      output: outputPath || null,
      content: outputPath ? undefined : result.value,
      length: result.value.length,
    };
  }

  if (fmt === 'markdown' || fmt === 'md') {
    const result = await mammoth.convertToHtml({ path: filePath });
    const md = htmlToMarkdown(result.value);
    if (outputPath) await writeTextFile(outputPath, md);
    return {
      input: filePath,
      format: 'markdown',
      output: outputPath || null,
      content: outputPath ? undefined : md,
      length: md.length,
    };
  }

  throw new Error(`Unsupported format: ${format}. Use text, html, or markdown`);
}
