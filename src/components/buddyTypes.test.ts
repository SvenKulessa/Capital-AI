import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_BUDDY_TYPES,
  MAX_BUDDY_MESSAGES,
  appendBuddySessionGreeting,
  buddyCaptureRequestState,
  DEFAULT_BUDDY_TYPE_ID,
  JAJA_BUDDY_TYPE,
  buddyHasModule,
  createBuddyTypeRegistry,
  matchBuddySkill,
  normalizeBuddyInput,
  resolveBuddyType,
  withBuddySkillHint,
} from './buddyTypes.ts';

test('default buddy type stays JaJa for missing or unknown ids', () => {
  assert.equal(DEFAULT_BUDDY_TYPE_ID, 'jaja');
  assert.equal(resolveBuddyType(), JAJA_BUDDY_TYPE);
  assert.equal(resolveBuddyType(null), JAJA_BUDDY_TYPE);
  assert.equal(resolveBuddyType('gibt-es-nicht'), JAJA_BUDDY_TYPE);
  assert.equal(resolveBuddyType(' JAJA-LERNEN ').id, 'jaja-lernen');
});

test('builtin registry exposes modular types with distinct modules and actions', () => {
  assert.deepEqual(
    BUILTIN_BUDDY_TYPES.map((type) => type.id),
    ['jaja', 'jaja-lernen', 'jaja-navigation'],
  );
  const learning = resolveBuddyType('jaja-lernen');
  assert.equal(buddyHasModule(learning, 'notes'), true);
  assert.equal(buddyHasModule(learning, 'capture'), false);
  assert.deepEqual(learning.quickActionIds, ['vocabulary', 'analysis', 'notes']);
  for (const type of BUILTIN_BUDDY_TYPES) {
    assert.match(type.persona.disclaimer, /Keine Anlageberatung/);
    assert.ok(type.skills.length > 0);
  }
});

test('registry validation fails fast on duplicate or empty definitions', () => {
  assert.throws(() => createBuddyTypeRegistry([]), /BUDDY_TYPE_REGISTRY_EMPTY/);
  assert.throws(
    () => createBuddyTypeRegistry([JAJA_BUDDY_TYPE, JAJA_BUDDY_TYPE]),
    /BUDDY_TYPE_ID_DUPLICATE:jaja/,
  );
  assert.throws(
    () => createBuddyTypeRegistry([{ ...JAJA_BUDDY_TYPE, id: 'Neu Typ' }]),
    /BUDDY_TYPE_ID_INVALID/,
  );
});

test('intent matching is local, normalized and skill-scoped', () => {
  assert.equal(normalizeBuddyInput('Öffnen, bitte!'), 'oeffnen bitte');
  const pricing = matchBuddySkill(JAJA_BUDDY_TYPE, 'Was kosten die Tarife?');
  assert.equal(pricing?.skill.id, 'pricing');
  assert.equal(pricing?.skill.quickActionId, 'pricing');
  const vocabulary = matchBuddySkill(resolveBuddyType('jaja-lernen'), 'Begriff lernen mit Karteikarte');
  assert.equal(vocabulary?.skill.id, 'vocabulary');
  // Pricing is not a skill of the learning type, so it must not match there.
  assert.equal(matchBuddySkill(resolveBuddyType('jaja-lernen'), 'Was kosten die Tarife?'), null);
  assert.equal(matchBuddySkill(JAJA_BUDDY_TYPE, 'x'), null);
  assert.equal(matchBuddySkill(JAJA_BUDDY_TYPE, 'Blumen gießen'), null);
});

test('skill hint is appended once and never duplicates', () => {
  const match = matchBuddySkill(JAJA_BUDDY_TYPE, 'Login und Konto');
  const once = withBuddySkillHint('Antwort.', match);
  assert.match(once, /Antwort\.\nTipp:/);
  assert.equal(withBuddySkillHint(once, match), once);
  assert.equal(withBuddySkillHint('Antwort.', null), 'Antwort.');
});

test('capture request is fail-closed in learning and is not replayed after mode change', () => {
  const defaultAllowed = buddyHasModule(resolveBuddyType(), 'capture');
  const learningAllowed = buddyHasModule(resolveBuddyType('jaja-lernen'), 'capture');
  assert.equal(defaultAllowed, true);
  assert.equal(learningAllowed, false);
  assert.equal(buddyCaptureRequestState(defaultAllowed, 1), true);
  assert.equal(buddyCaptureRequestState(learningAllowed, 1), false);
  assert.equal(buddyCaptureRequestState(learningAllowed, 0), false);
  assert.equal(buddyCaptureRequestState(defaultAllowed, 0), null);
  assert.equal(buddyCaptureRequestState(defaultAllowed, 2), true);
});

test('delayed greeting stays within the 50-message history and retains recent messages', () => {
  const greeting = { id: 'welcome-session', text: 'welcome back' };
  const current = Array.from({ length: MAX_BUDDY_MESSAGES }, (_, i) => ({ id: String(i), text: String(i) }));
  const result = appendBuddySessionGreeting(current, greeting);
  assert.equal(result.length, 50);
  assert.deepEqual(result, [...current.slice(1), greeting]);
  assert.deepEqual(appendBuddySessionGreeting([{ id: 'welcome', text: 'old' }, ...current.slice(1)], greeting), [...current.slice(1), greeting]);
  assert.deepEqual(appendBuddySessionGreeting([], greeting), [greeting]);
  assert.equal(current.length, 50);
});
