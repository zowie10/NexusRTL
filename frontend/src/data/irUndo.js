import { buildIRChanges } from './irChanges.js';

const keyOf = item => item?.name ?? item?.signal_name ??
  (item?.from_state !== undefined ? `${item.from_state} → ${item.to_state}` : null);

/**
 * Parse a canonical IR change path from buildIRChanges into navigable segments.
 * Examples:
 *  - "module_name" -> [{ type: 'prop', key: 'module_name' }]
 *  - "interface_def[sum].width" -> [{ type: 'prop', key: 'interface_def' }, { type: 'key', key: 'sum' }, { type: 'prop', key: 'width' }]
 *  - "timing_fsm.fsm_transitions[S0 → S1].condition" -> [...]
 */
export function parseIRPath(path) {
  const segments = [];
  let i = 0;
  const s = String(path || '');
  while (i < s.length) {
    if (s[i] === '.') {
      i += 1;
      continue;
    }
    if (s[i] === '[') {
      const end = s.indexOf(']', i + 1);
      if (end < 0) break;
      segments.push({ type: 'key', key: s.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    let end = i;
    while (end < s.length && s[end] !== '.' && s[end] !== '[') end += 1;
    segments.push({ type: 'prop', key: s.slice(i, end) });
    i = end;
  }
  return segments;
}

/**
 * Check if two structural IR paths overlap (identical, or one is a parent container of the other).
 */
export function irPathsOverlap(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.startsWith(`${b}.`) || a.startsWith(`${b}[`)) return true;
  if (b.startsWith(`${a}.`) || b.startsWith(`${a}[`)) return true;
  return false;
}

/**
 * Split notes into non-empty normalized lines for line-level conflict analysis.
 */
function noteLines(notes) {
  return String(notes || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
}

/**
 * Compute added/removed lines for a notes change.
 */
function diffNoteLines(beforeNotes, afterNotes) {
  const beforeList = noteLines(beforeNotes);
  const afterList = noteLines(afterNotes);
  const beforeSet = new Set(beforeList);
  const afterSet = new Set(afterList);
  const removed = beforeList.filter(l => !afterSet.has(l));
  const added = afterList.filter(l => !beforeSet.has(l));
  return { removed, added };
}

/**
 * Determine whether two notes edits genuinely conflict (touching any common line).
 * Purely disjoint line removals (e.g. fix #1 removed warning A line, fix #2 removed warning B line)
 * do NOT conflict and can be reverted independently.
 */
function notesEditsConflict(entryA, entryB) {
  const aChanged = entryA.paths.includes('notes');
  const bChanged = entryB.paths.includes('notes');
  if (!aChanged || !bChanged) return false;
  const diffA = diffNoteLines(entryA.beforeIR?.notes, entryA.afterIR?.notes);
  const diffB = diffNoteLines(entryB.beforeIR?.notes, entryB.afterIR?.notes);
  const linesA = new Set([...diffA.removed, ...diffA.added]);
  const linesB = new Set([...diffB.removed, ...diffB.added]);
  // If either edit had no recognizable line delta (e.g. whitespace-only) treat as non-conflicting
  if (!linesA.size || !linesB.size) return false;
  for (const line of linesA) {
    if (linesB.has(line)) return true;
  }
  return false;
}

/**
 * Check whether a later repair depends on / overlaps with an earlier repair.
 */
export function areRepairsLinked(earlier, later) {
  if (!earlier || !later) return false;
  if (earlier.revision === later.revision) return true;

  // Shared defect ID
  const earlierDefects = new Set(earlier.defectIds || []);
  if ((later.defectIds || []).some(id => earlierDefects.has(id))) return true;

  // Overlapping structural paths (excluding notes which uses line-level conflict check)
  const earlierStructural = (earlier.paths || []).filter(p => p !== 'notes');
  const laterStructural = (later.paths || []).filter(p => p !== 'notes');
  for (const pA of earlierStructural) {
    for (const pB of laterStructural) {
      if (irPathsOverlap(pA, pB)) return true;
    }
  }

  // Conflicting notes lines
  if (notesEditsConflict(earlier, later)) return true;

  return false;
}

/**
 * Compute the transitive closure of repairs that must be undone together when undoing `targetRevision`.
 * Returns entries ordered chronologically (oldest revision first).
 */
export function planLinkedUndo(history = [], targetRevision) {
  const active = (history || [])
    .filter(entry => entry && !entry.undone)
    .sort((a, b) => a.revision - b.revision);
  const target = active.find(entry => entry.revision === targetRevision);
  if (!target) {
    return { target: null, entries: [], revisions: [], defectIds: [], titles: [], hasLinkedOthers: false };
  }

  const affected = new Map([[target.revision, target]]);
  let changed = true;
  while (changed) {
    changed = false;
    const currentAffected = [...affected.values()];
    for (const candidate of active) {
      if (affected.has(candidate.revision)) continue;
      // Only later repairs can depend on an earlier repair being undone
      const dependsOnAny = currentAffected.some(base =>
        candidate.revision > base.revision && areRepairsLinked(base, candidate)
      );
      if (dependsOnAny) {
        affected.set(candidate.revision, candidate);
        changed = true;
      }
    }
  }

  const entries = [...affected.values()].sort((a, b) => a.revision - b.revision);
  const revisions = entries.map(e => e.revision);
  const defectIds = [...new Set(entries.flatMap(e => e.defectIds || []))];
  const titles = entries.map(e => e.targetTitle).filter(Boolean);
  const hasLinkedOthers = entries.length > 1 || defectIds.length > 1;

  return { target, entries, revisions, defectIds, titles, hasLinkedOthers };
}

/**
 * Read value at parsed path inside an IR object. Returns { exists, value }.
 */
function readIRPath(ir, segments) {
  let cursor = ir;
  for (const seg of segments) {
    if (cursor === null || cursor === undefined) return { exists: false, value: undefined };
    if (seg.type === 'prop') {
      if (!(seg.key in cursor)) return { exists: false, value: undefined };
      cursor = cursor[seg.key];
    } else if (seg.type === 'key') {
      if (!Array.isArray(cursor)) return { exists: false, value: undefined };
      const found = cursor.find(item => keyOf(item) === seg.key);
      if (found === undefined) return { exists: false, value: undefined };
      cursor = found;
    }
  }
  return { exists: true, value: cursor };
}

/**
 * Write or delete value at parsed path inside a cloned IR object.
 */
function writeIRPath(ir, segments, { exists, value }) {
  if (!segments.length) return;
  let cursor = ir;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    const nextSeg = segments[i + 1];
    if (seg.type === 'prop') {
      if (cursor[seg.key] === undefined || cursor[seg.key] === null) {
        if (!exists) return;
        cursor[seg.key] = nextSeg.type === 'key' ? [] : {};
      }
      cursor = cursor[seg.key];
    } else if (seg.type === 'key') {
      if (!Array.isArray(cursor)) return;
      const found = cursor.find(item => keyOf(item) === seg.key);
      if (!found) return;
      cursor = found;
    }
  }

  const last = segments[segments.length - 1];
  if (last.type === 'prop') {
    if (!exists) {
      delete cursor[last.key];
    } else {
      cursor[last.key] = structuredClone(value);
    }
  } else if (last.type === 'key' && Array.isArray(cursor)) {
    const idx = cursor.findIndex(item => keyOf(item) === last.key);
    if (!exists) {
      if (idx >= 0) cursor.splice(idx, 1);
    } else if (idx >= 0) {
      cursor[idx] = structuredClone(value);
    } else {
      cursor.push(structuredClone(value));
    }
  }
}

/**
 * Apply surgical rollback of `affectedEntries` (ordered oldest -> newest) onto `currentIR`.
 * Preserves unrelated later repairs and manual edits on disjoint fields.
 */
export function revertEntriesOnIR(currentIR, affectedEntries, remainingActiveEntries = []) {
  if (!affectedEntries?.length) return currentIR;
  const nextIR = structuredClone(currentIR);

  // Collect earliest affected entry for every structural path touched
  const earliestByPath = new Map();
  for (const entry of affectedEntries) {
    for (const path of entry.paths || []) {
      if (path === 'notes') continue;
      if (!earliestByPath.has(path)) {
        earliestByPath.set(path, entry);
      }
    }
  }

  // Sort parent paths before child paths so restored/removed array items settle cleanly
  const sortedPaths = [...earliestByPath.keys()].sort((a, b) => a.length - b.length);
  for (const path of sortedPaths) {
    const earliest = earliestByPath.get(path);
    const segments = parseIRPath(path);
    const prev = readIRPath(earliest.beforeIR, segments);
    writeIRPath(nextIR, segments, prev);
  }

  // Handle notes with line-level merge if unrelated active repairs also edited notes
  const affectedNotesEntries = affectedEntries.filter(e => (e.paths || []).includes('notes'));
  if (affectedNotesEntries.length > 0) {
    const otherActiveTouchedNotes = remainingActiveEntries.some(e => (e.paths || []).includes('notes'));
    if (!otherActiveTouchedNotes) {
      nextIR.notes = affectedNotesEntries[0].beforeIR?.notes ?? '';
    } else {
      // Revert each affected entry's added/removed note lines in reverse chronological order
      let lines = noteLines(nextIR.notes);
      for (let i = affectedNotesEntries.length - 1; i >= 0; i -= 1) {
        const entry = affectedNotesEntries[i];
        const { removed, added } = diffNoteLines(entry.beforeIR?.notes, entry.afterIR?.notes);
        if (added.length) {
          const addedSet = new Set(added);
          lines = lines.filter(l => !addedSet.has(l));
        }
        for (const restoredLine of removed) {
          if (!lines.includes(restoredLine)) {
            lines.push(restoredLine);
          }
        }
      }
      nextIR.notes = lines.join('\n');
    }
  }

  return nextIR;
}

/**
 * Helper to build a history entry when APPLY_IR_FIX succeeds.
 */
export function buildFixHistoryEntry({ beforeIR, afterIR, beforeSnapshot, revision, eventId, defectIds, targetTitle, changes }) {
  const actualChanges = changes || buildIRChanges(beforeIR, afterIR);
  return {
    revision,
    eventId: eventId || null,
    defectIds: [...new Set((defectIds || []).filter(Boolean))],
    targetTitle: targetTitle || '',
    paths: actualChanges.map(c => c.path),
    beforeIR: structuredClone(beforeIR),
    afterIR: structuredClone(afterIR),
    beforeSnapshot: structuredClone(beforeSnapshot),
    undone: false,
  };
}
