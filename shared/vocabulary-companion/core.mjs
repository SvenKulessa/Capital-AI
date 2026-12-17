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

/** Local-only mutation contract. Last receipt is bounded to one per card.
 * Older receipts fail the revision check; they cannot be applied again.
 */
export const LOCAL_COMPLETION_SCHEMA = 'CAPITAL_AI_LOCAL_LEARNING_COMPLETION@1';
export const LOCAL_LOCK = 'cai.personal.v1';
export const localRevision = c => c.localRevision === undefined ? 0 : c.localRevision;
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function mutatePersonal(cards, event) {
  if (!Array.isArray(cards) || !event || typeof event !== 'object' || Array.isArray(event)) throw Error('invalid_local_event');
  if (event.type === 'add') {
    if (Object.keys(event).sort().join(',') !== 'back,deck,front,id,type' || !uuid(event.id)) throw Error('invalid_local_event');
    const input=card(event);
    if (cards.some(c=>c.id===event.id || c.front===input.front)) throw Error('conflict');
    return {changed:true,cards:[...cards,{...input,id:event.id,box:1,nextReviewAt:0,localRevision:0}]};
  }
  if (Object.keys(event).sort().join(',') !== 'answeredAt,cardId,completionId,correct,expectedRevision,schema,type' ||
      event.type!=='review' || event.schema!==LOCAL_COMPLETION_SCHEMA || !uuid(event.completionId) ||
      !clean(event.cardId,180) || typeof event.correct!=='boolean' ||
      !Number.isSafeInteger(event.expectedRevision) || event.expectedRevision<0 ||
      !Number.isSafeInteger(event.answeredAt) || event.answeredAt<0 ||
      event.answeredAt>Number.MAX_SAFE_INTEGER-16*DAY_MS) throw Error('invalid_local_event');
  const matches=cards.filter(c=>c.id===event.cardId);
  if(matches.length!==1) throw Error('conflict');
  const current=matches[0], revision=localRevision(current);
  if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER) throw Error('conflict');
  const receipt=current.localCompletion;
  if(cards.some(c=>c!==current&&c.localCompletion?.completionId===event.completionId)) throw Error('conflict');
  if(receipt?.completionId===event.completionId){
    if(receipt.expectedRevision!==event.expectedRevision||receipt.correct!==event.correct||receipt.answeredAt!==event.answeredAt||revision!==event.expectedRevision+1) throw Error('conflict');
    return {changed:false,cards};
  }
  if(revision!==event.expectedRevision||!Number.isSafeInteger(current.nextReviewAt)||current.nextReviewAt<0||
     event.answeredAt<current.nextReviewAt||event.answeredAt<(current.answeredAt??0)) throw Error('conflict');
  const next={...current,...nextLeitnerReview(current,event.correct,event.answeredAt),localRevision:revision+1,
    localCompletion:{completionId:event.completionId,expectedRevision:event.expectedRevision,correct:event.correct,answeredAt:event.answeredAt}};
  return {changed:true,cards:cards.map(c=>c===current?next:c)};
}
export function localMutationQueue(read,write){
  let tail=Promise.resolve();
  return event=>{
    const run=tail.then(async()=>{
      const result=mutatePersonal(await read(),event);
      if(result.changed) await write(result.cards);
      return result.cards;
    });
    tail=run.catch(()=>{});
    return run;
  };
}
export async function lockedPersonalMutation(locks,read,write,event){
  if(typeof locks?.request!=='function') throw Error('local_lock_unavailable');
  return locks.request(LOCAL_LOCK,{mode:'exclusive'},async()=>{
    const result=mutatePersonal(await read(),event);
    if(result.changed) await write(result.cards);
    return result.cards;
  });
}

export const PERSONAL_SAMPLE=[
  ['liquidity','Liquidität · Wie schnell lässt sich etwas zu einem fairen Preis verkaufen?'],
  ['latency','Verzögerung · Die Zeit zwischen einer Frage und der ersten Antwort.'],
  ['compound interest','Zinseszins · Auch bereits gutgeschriebene Zinsen bringen Zinsen.']
].map(([front,back],i)=>({id:String(i),front,back,deck:'Meine Karten',box:1,nextReviewAt:0}));
