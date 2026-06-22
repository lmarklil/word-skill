import { getCliPath, getSkillRoot, resolveSkillPath, fileExists } from './utils.js';
import { inspectDocument } from './inspect.js';
import { readDocument } from './read.js';

/** @returns {Promise<object>} */
export async function runDoctor() {
  const skillRoot = getSkillRoot();
  const cliPath = getCliPath();
  const checks = [];

  const nodeVersion = process.version.slice(1).split('.').map(Number);
  const nodeOk = nodeVersion[0] >= 18;
  checks.push({
    name: 'node',
    ok: nodeOk,
    message: nodeOk ? `Node ${process.version}` : `Node ${process.version} (requires >= 18)`,
  });

  const deps = ['docx', 'mammoth', 'docxtemplater', 'pizzip'];
  const missing = [];
  for (const dep of deps) {
    if (!(await fileExists(`${skillRoot}/node_modules/${dep}`))) {
      missing.push(dep);
    }
  }
  const depsOk = missing.length === 0;
  checks.push({
    name: 'dependencies',
    ok: depsOk,
    message: depsOk ? 'node_modules installed' : `Run npm install in skill root (missing: ${missing.join(', ')})`,
  });

  const samplePath = resolveSkillPath('fixtures/sample.docx');
  let sampleOk = false;
  let sampleMessage = 'fixtures/sample.docx readable';
  try {
    await inspectDocument(samplePath);
    sampleOk = true;
  } catch (err) {
    sampleMessage = `fixtures/sample.docx failed: ${err.message}. Run: node scripts/generate-fixtures.js`;
  }
  checks.push({ name: 'fixtures', ok: sampleOk, message: sampleMessage });

  let readOk = false;
  let readMessage = 'read pipeline OK';
  if (sampleOk) {
    try {
      const data = await readDocument(samplePath, {});
      readOk = data.paragraphs.length >= 1;
      if (!readOk) readMessage = 'read returned no paragraphs';
    } catch (err) {
      readMessage = `read failed: ${err.message}`;
    }
  } else {
    readMessage = 'skipped (fixtures missing)';
  }
  checks.push({ name: 'read', ok: readOk, message: readMessage });

  return {
    ok: checks.every((c) => c.ok),
    skillRoot,
    cliPath,
    agent: {
      invoke: `node "${cliPath}" <command> <args...>`,
      rules: [
        'Always use cliPath with absolute paths for docx/json/md files',
        'Run inspect before template/patch; use inspect.placeholders to choose command',
        'Prefer --output over stdout for read/inspect/convert results',
        'Long docs: convert --format markdown or read --outline before full read',
        'After write/patch/template, run validate; read only paragraphs/tables/meta from output files',
        'Use --data - / --rules - / --map - / --schema - to pass JSON via stdin',
        'Do not create fill_xxx.js scripts; use patch or template',
        'Template placeholders use {{key}} (double braces), not {key}',
        'If patch returns ok:false, read suggestion and inspect preview',
        'Fine edit: read --blocks first, then edit --ops by index; not patch',
        'Header/footer: inspect.parts then read --blocks --part word/header1.xml',
        'edit failures: re-read --blocks; delete ops use high index first',
      ],
    },
    checks,
  };
}
