import { randomInt } from 'node:crypto';

// Only the server supplies the canonical vocabulary pool and persisted schedule.
function classify(pool, leitner, now) {
  if (!Array.isArray(pool) || !leitner || typeof leitner !== 'object' || Array.isArray(leitner)
      || !Number.isSafeInteger(now) || now < 0) throw new Error('INVALID_DUE_SELECTION');
  const due = [], unseen = [], ids = new Set();
  let nextReviewAt = null;
  for (const term of pool) {
    if (!term || typeof term.id !== 'string' || !term.id || ids.has(term.id)) throw new Error('INVALID_VOCABULARY_POOL');
    ids.add(term.id);
    if (!Object.hasOwn(leitner, term.id)) { unseen.push(term); continue; }
    const entry = leitner[term.id];
    if (!entry || !Number.isInteger(entry.box) || entry.box < 1 || entry.box > 5
        || !Number.isSafeInteger(entry.nextReviewAt) || entry.nextReviewAt < 0) throw new Error('INVALID_LEITNER_STATE');
    if (entry.nextReviewAt <= now) due.push({ term, nextReviewAt: entry.nextReviewAt });
    else if (nextReviewAt === null || entry.nextReviewAt < nextReviewAt) nextReviewAt = entry.nextReviewAt;
  }
  return { due, unseen, nextReviewAt };
}

export function inspectDueVocabulary(pool, leitner, now) {
  const { due, unseen, nextReviewAt } = classify(pool, leitner, now);
  return { dueCount: due.length, newCount: unseen.length, nextReviewAt };
}

export function selectDueVocabulary(pool, leitner, now, limit = 10) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new Error('INVALID_DUE_SELECTION');
  const { due, unseen } = classify(pool, leitner, now);
  due.sort((a, b) => a.nextReviewAt - b.nextReviewAt || (a.term.id < b.term.id ? -1 : a.term.id > b.term.id ? 1 : 0));
  const chosen = due.slice(0, limit).map(item => item.term);
  while (chosen.length < limit && unseen.length) chosen.push(unseen.splice(randomInt(unseen.length), 1)[0]);
  return { terms: chosen, dueCount: Math.min(due.length, limit), newCount: chosen.length - Math.min(due.length, limit) };
}
