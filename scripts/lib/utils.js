import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {string | undefined} */
let skillRootOverride;

/** @returns {string} */
export function getSkillRoot() {
  if (skillRootOverride) return skillRootOverride;
  if (process.env.WORD_SKILL_ROOT) return path.resolve(process.env.WORD_SKILL_ROOT);
  return path.resolve(__dirname, '../..');
}

/** @param {string | undefined} root */
export function setSkillRoot(root) {
  skillRootOverride = root ? path.resolve(root) : undefined;
}

/** @param {string | undefined} inputPath @param {string} [baseDir] */
export function resolvePath(inputPath, baseDir = process.cwd()) {
  if (!inputPath) return baseDir;
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(baseDir, inputPath);
}

/** @param {string} inputPath */
export function resolveSkillPath(inputPath) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(getSkillRoot(), inputPath);
}

/** @returns {string} */
export function getCliPath() {
  return path.resolve(getSkillRoot(), 'scripts', 'cli.js');
}

/** @param {string} filePath */
export async function readJsonFile(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  return JSON.parse(content.replace(/^\uFEFF/, ''));
}

/** @param {string} filePath */
export async function readJsonFromPathOrStdin(filePath) {
  if (filePath === '-') {
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) throw new Error('Empty stdin JSON input');
    return JSON.parse(text);
  }
  return readJsonFile(resolvePath(filePath));
}

/** @param {string} filePath @param {unknown} data */
export async function writeJsonFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

/** @param {string} filePath @param {string} content */
export async function writeTextFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf8');
}

/** @param {unknown} data */
export function printJson(data) {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
}

/** @param {string} message @param {unknown} [details] */
export function fail(message, details = undefined) {
  const payload = { error: message };
  if (details !== undefined) payload.details = details;
  printJson(payload);
  process.exit(1);
}

/** @param {string} filePath */
export async function ensureFileExists(filePath) {
  try {
    await fs.access(filePath);
  } catch {
    throw new Error(`File not found: ${filePath}`);
  }
}

/** @param {string} filePath */
export async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** @param {string} filePath */
export async function readBinaryFile(filePath) {
  return fs.readFile(filePath);
}

/** @param {string} filePath @param {Buffer} data */
export async function writeBinaryFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, data);
}
