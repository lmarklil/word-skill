#!/usr/bin/env node
import { Command } from 'commander';
import { convertDocument } from './lib/convert.js';
import { editDocument } from './lib/edit.js';
import { runDoctor } from './lib/doctor.js';
import { inspectDocument } from './lib/inspect.js';
import { patchDocument } from './lib/patch.js';
import { readBlocksFromDocx } from './lib/blocks.js';
import { readDocument, readDocumentOutline } from './lib/read.js';
import { fillTemplate } from './lib/template.js';
import {
  fail,
  printJson,
  readJsonFromPathOrStdin,
  resolvePath,
  setSkillRoot,
  writeJsonFile,
  writeTextFile,
} from './lib/utils.js';
import { validateOrExit } from './lib/validate.js';
import { writeDocument } from './lib/write.js';

const program = new Command();

program
  .name('word-skill')
  .description('Word (.docx) read/write CLI for Cursor Agent Skill')
  .version('1.0.0')
  .option('--skill-root <path>', 'Skill root directory (or set WORD_SKILL_ROOT)')
  .hook('preAction', (thisCommand) => {
    const opts = thisCommand.opts();
    if (opts.skillRoot) setSkillRoot(opts.skillRoot);
  });

program
  .command('doctor')
  .description('Check Node, dependencies, and fixtures')
  .action(async () => {
    try {
      const result = await runDoctor();
      if (!result.ok) process.exitCode = 1;
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('inspect')
  .description('Inspect document structure, placeholders, and preview')
  .argument('<file>', 'Input .docx file')
  .option('--output <path>', 'Output JSON path')
  .action(async (file, options) => {
    try {
      const result = await inspectDocument(resolvePath(file));
      if (options.output) {
        await writeJsonFile(resolvePath(options.output), result);
        printJson({ ...result, output: resolvePath(options.output) });
      } else {
        printJson(result);
      }
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('read')
  .description('Read document to JSON (paragraphs, tables, text)')
  .argument('<file>', 'Input .docx file')
  .option('--no-html', 'Skip HTML conversion')
  .option('--no-tables', 'Skip table extraction')
  .option('--no-text', 'Omit text and html fields (paragraphs/tables only)')
  .option('--outline', 'Output heading/table summary only (low token)')
  .option('--blocks', 'Output indexed OOXML blocks for fine editing')
  .option('--part <path>', 'OOXML part (e.g. word/header1.xml)', 'word/document.xml')
  .option('--range <range>', 'Block index range for --blocks, e.g. 3:8')
  .option('--output <path>', 'Output JSON path')
  .action(async (file, options) => {
    try {
      const inputPath = resolvePath(file);
      let result;
      if (options.blocks) {
        result = await readBlocksFromDocx(inputPath, {
          part: options.part,
          range: options.range,
        });
      } else if (options.outline) {
        result = await readDocumentOutline(inputPath);
      } else {
        result = await readDocument(inputPath, {
          withHtml: options.html !== false,
          withTables: options.tables !== false,
          includeText: options.text !== false,
        });
      }

      if (options.output) {
        await writeJsonFile(resolvePath(options.output), result);
        const summary = {
          file: result.file,
          meta: result.meta,
          output: resolvePath(options.output),
        };
        if (result.blocks) summary.blockCount = result.meta?.blockCount;
        printJson(summary);
      } else {
        printJson(result);
      }
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('write')
  .description('Create or overwrite .docx from JSON spec')
  .argument('<file>', 'Output .docx file')
  .requiredOption('--data <path>', 'Document JSON (use - for stdin)')
  .action(async (file, options) => {
    try {
      const data = await readJsonFromPathOrStdin(options.data);
      const result = await writeDocument(resolvePath(file), data);
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('edit')
  .description('Fine-grained block edits by index (setText, setCell, insert, delete, setRunStyle)')
  .argument('<file>', 'Input .docx file')
  .requiredOption('--ops <path>', 'Edit ops JSON (use - for stdin)')
  .requiredOption('--output <path>', 'Output .docx file')
  .action(async (file, options) => {
    try {
      const opsConfig = await readJsonFromPathOrStdin(options.ops);
      const result = await editDocument(
        resolvePath(file),
        opsConfig,
        resolvePath(options.output),
      );
      if (!result.ok) process.exitCode = 1;
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('patch')
  .description('Find/replace text in document XML parts')
  .argument('<file>', 'Input .docx file')
  .requiredOption('--rules <path>', 'Rules JSON (use - for stdin)')
  .requiredOption('--output <path>', 'Output .docx file')
  .action(async (file, options) => {
    try {
      const rules = await readJsonFromPathOrStdin(options.rules);
      const result = await patchDocument(
        resolvePath(file),
        rules,
        resolvePath(options.output),
      );
      if (!result.ok) process.exitCode = 1;
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('template')
  .description('Fill {{placeholder}} template with data')
  .argument('<file>', 'Template .docx file')
  .requiredOption('--map <path>', 'Data JSON (use - for stdin)')
  .requiredOption('--output <path>', 'Output .docx file')
  .action(async (file, options) => {
    try {
      const mapping = await readJsonFromPathOrStdin(options.map);
      const result = await fillTemplate(
        resolvePath(file),
        mapping,
        resolvePath(options.output),
      );
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('validate')
  .description('Validate document against assertions')
  .argument('<file>', 'Input .docx file')
  .option('--schema <path>', 'Validation schema JSON (use - for stdin)')
  .action(async (file, options) => {
    try {
      const schema = options.schema ? await readJsonFromPathOrStdin(options.schema) : {};
      const result = await validateOrExit(resolvePath(file), schema);
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

program
  .command('convert')
  .description('Convert .docx to text, html, or markdown')
  .argument('<file>', 'Input .docx file')
  .requiredOption('--format <fmt>', 'text | html | markdown')
  .option('--output <path>', 'Output file path')
  .action(async (file, options) => {
    try {
      const result = await convertDocument(
        resolvePath(file),
        options.format,
        options.output ? resolvePath(options.output) : undefined,
      );
      printJson(result);
    } catch (err) {
      fail(err.message);
    }
  });

await program.parseAsync(process.argv);
