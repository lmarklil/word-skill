import { ensureFileExists } from './utils.js';
import { loadDocxZip, saveDocxZip } from './zip.js';
import {
  applyRunStyle,
  buildParagraphXml,
  DEFAULT_PART,
  getRunXml,
  getTableCellXml,
  insertBlockXml,
  loadPartState,
  replaceRunInParagraph,
  replaceTableCell,
  savePartState,
  setCellTextInXml,
  setRunText,
} from './blocks.js';

/** @param {object} state @param {import('pizzip')} zip @param {string} [part] */
function getStateForPart(state, zip, part) {
  const resolved = part || DEFAULT_PART;
  if (!state._cache) state._cache = {};
  if (!state._cache[resolved]) {
    state._cache[resolved] = loadPartState(zip, resolved);
  }
  return state._cache[resolved];
}

/** @param {object} state */
function persistAllParts(zip, state) {
  if (!state._cache) return;
  for (const partState of Object.values(state._cache)) {
    savePartState(zip, partState);
  }
}

/** @param {object} partState @param {number} index */
function assertBlockIndex(partState, index) {
  if (index < 0 || index >= partState.rawBlocks.length) {
    throw new Error(`Block index ${index} out of range (0-${partState.rawBlocks.length - 1})`);
  }
}

/**
 * @param {string} filePath
 * @param {object} config
 * @param {string} outputPath
 */
export async function editDocument(filePath, config, outputPath) {
  await ensureFileExists(filePath);
  const ops = config.ops || [];
  if (!Array.isArray(ops) || ops.length === 0) {
    throw new Error('edit requires ops array');
  }

  const zip = await loadDocxZip(filePath);
  const state = { _cache: {} };
  const appliedOps = [];
  const warnings = [];
  const errors = [];

  const sorted = [...ops].sort((a, b) => {
    const opOrder = { delete: 0, setText: 1, setCell: 1, setRunText: 1, setRunStyle: 1, insert: 2 };
    const aOrder = opOrder[a.op] ?? 1;
    const bOrder = opOrder[b.op] ?? 1;
    if (aOrder !== bOrder) return aOrder - bOrder;
    const aIdx = a.index ?? a.after ?? a.before ?? 0;
    const bIdx = b.index ?? b.after ?? b.before ?? 0;
    if (a.op === 'delete') return bIdx - aIdx;
    return aIdx - bIdx;
  });

  for (const op of sorted) {
    try {
      const part = op.part || DEFAULT_PART;
      const partState = getStateForPart(state, zip, part);

      if (op.op === 'setText') {
        assertBlockIndex(partState, op.index);
        const oldXml = partState.rawBlocks[op.index];
        if (!oldXml.startsWith('<w:p')) {
          throw new Error(`Block ${op.index} is not a paragraph`);
        }
        const hadMultipleRuns = (oldXml.match(/<w:r[\s>]/g) || []).length > 1;
        partState.rawBlocks[op.index] = buildParagraphXml(oldXml, op.text ?? '', { preserveStyle: true });
        if (hadMultipleRuns) warnings.push(`setText index ${op.index}: inline styles simplified`);
        appliedOps.push({ op: 'setText', part, index: op.index, text: op.text });
      } else if (op.op === 'setCell') {
        assertBlockIndex(partState, op.index);
        const tblXml = partState.rawBlocks[op.index];
        if (!tblXml.startsWith('<w:tbl')) {
          throw new Error(`Block ${op.index} is not a table`);
        }
        const { trXml, tcXml, row, col } = getTableCellXml(tblXml, op.row, op.col);
        const newTcXml = setCellTextInXml(tcXml, op.text ?? '');
        const newTrXml = replaceTableCell(trXml, col, newTcXml);
        partState.rawBlocks[op.index] = tblXml.replace(trXml, newTrXml);
        appliedOps.push({ op: 'setCell', part, index: op.index, row: op.row, col: op.col, text: op.text });
      } else if (op.op === 'delete') {
        assertBlockIndex(partState, op.index);
        partState.rawBlocks.splice(op.index, 1);
        appliedOps.push({ op: 'delete', part, index: op.index });
      } else if (op.op === 'insert') {
        const blockXml = insertBlockXml(op.block || { type: 'paragraph', text: op.text || '' });
        let insertAt;
        if (op.after != null) insertAt = op.after + 1;
        else if (op.before != null) insertAt = op.before;
        else throw new Error('insert requires after or before index');

        if (insertAt < 0 || insertAt > partState.rawBlocks.length) {
          throw new Error(`Insert position ${insertAt} out of range (0-${partState.rawBlocks.length})`);
        }
        partState.rawBlocks.splice(insertAt, 0, blockXml);
        appliedOps.push({ op: 'insert', part, at: insertAt, after: op.after, before: op.before });
      } else if (op.op === 'setRunText') {
        assertBlockIndex(partState, op.index);
        const pXml = partState.rawBlocks[op.index];
        const { runXml, runIndex } = getRunXml(pXml, op.runIndex ?? 0);
        const newRunXml = setRunText(runXml, op.text ?? '');
        partState.rawBlocks[op.index] = replaceRunInParagraph(pXml, runIndex, newRunXml);
        appliedOps.push({ op: 'setRunText', part, index: op.index, runIndex: op.runIndex ?? 0 });
      } else if (op.op === 'setRunStyle') {
        assertBlockIndex(partState, op.index);
        const pXml = partState.rawBlocks[op.index];
        const { runXml, runIndex } = getRunXml(pXml, op.runIndex ?? 0);
        const newRunXml = applyRunStyle(runXml, op);
        partState.rawBlocks[op.index] = replaceRunInParagraph(pXml, runIndex, newRunXml);
        appliedOps.push({
          op: 'setRunStyle',
          part,
          index: op.index,
          runIndex: op.runIndex ?? 0,
          bold: op.bold,
          italics: op.italics,
          color: op.color,
        });
      } else {
        throw new Error(`Unknown op: ${op.op}`);
      }
    } catch (err) {
      errors.push(err.message);
    }
  }

  persistAllParts(zip, state);
  await saveDocxZip(zip, outputPath);

  const result = {
    ok: errors.length === 0,
    input: filePath,
    output: outputPath,
    appliedOps,
    warnings,
    errors,
    appliedCount: appliedOps.length,
  };

  if (errors.length > 0) {
    result.suggestion = 'Check block indices with read --blocks; use inspect.parts for header/footer parts.';
  }

  return result;
}
