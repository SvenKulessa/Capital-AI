export const LEITNER_INTERVAL_DAYS = Object.freeze([1, 2, 4, 8, 16]);
const DAY_MS = 86_400_000;

// Game scores stay server-graded. Personal decks use independent state.
export function nextLeitnerReview(previous, correct, now) {
  if (typeof correct !== 'boolean' || !Number.isSafeInteger(now) || now < 0 ||
      now > Number.MAX_SAFE_INTEGER - 16 * DAY_MS) throw Error('INVALID_LEITNER_EVENT');
  const box = previous?.box ?? 1;
  if (!Number.isInteger(box) || box < 1 || box > 5) throw Error('INVALID_LEITNER_BOX');
  // Early correct practice is allowed, but cannot accelerate spaced repetition.
  const next = correct
    ? previous && now < previous.nextReviewAt ? box : Math.min(5, box + 1)
    : 1;
  const nextReviewAt = correct && previous && now < previous.nextReviewAt
    ? previous.nextReviewAt : now + LEITNER_INTERVAL_DAYS[next - 1] * DAY_MS;
  return { box: next, nextReviewAt, answeredAt: now };
}

export const clean = (s, n) => typeof s === 'string' && s.trim().length > 0 &&
  s.length <= n && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(s);

export function card(input) {
  const {front, back, deck = 'Meine Karten'} = input;
  if (!clean(front, 180) || !clean(back, 1600) || !clean(deck, 60)) throw Error('invalid_card');
  return {front:front.trim(), back:back.trim(), deck:deck.trim()};
}

export function due(cards, deck, now = Date.now()) {
  return cards.filter(c => c.deck === deck && c.nextReviewAt <= now)
    .sort((a,b) => a.nextReviewAt - b.nextReviewAt || a.id.localeCompare(b.id));
}
