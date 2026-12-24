import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkPasswordBreach } from './password-breach.mjs';
const password = 'Synthetic-only-560-fixture!';
const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
const suffix = hash.slice(5);
const padding = Array.from({length: 800}, (_, i) => i.toString(16).toUpperCase().padStart(35, '0')).filter(x => x !== suffix).map(x => x + ':0').join('\r\n');
const reply = count => new Response(padding + '\r\n' + suffix + ':' + count);
test('positive count rejects and only prefix leaves process', async () => {
  assert.deepEqual(await checkPasswordBreach(password, async (url, opts) => {
    assert.equal(url, 'https://api.pwnedpasswords.com/range/' + hash.slice(0,5));
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers['Add-Padding'], 'true');
    return reply(1);
  }), {status:'BREACHED'});
});
test('zero padding count is not a breach', async () => {
  assert.deepEqual(await checkPasswordBreach(password, async () => reply(0)), {status:'NO_MATCH'});
});
test('valid padded range without match', async () => {
  assert.deepEqual(await checkPasswordBreach(password, async () => new Response(padding)), {status:'NO_MATCH'});
});
test('invalid or incomplete responses never verify', async () => {
  for (const body of ['', suffix+':0', padding+'\nBAD', padding+'\n'+suffix+':1\n'+suffix+':0', 'X'.repeat(262145)]) {
    assert.deepEqual(await checkPasswordBreach(password, async () => new Response(body)), {status:'NOT_VERIFIED'});
  }
});
test('provider errors and absent transport never verify', async () => {
  for (const transport of [undefined, async () => new Response('',{status:429}), async () => {throw new Error('network');}]) {
    assert.deepEqual(await checkPasswordBreach(password, transport), {status:'NOT_VERIFIED'});
  }
});
test('noncooperative transport has bounded deadline', async () => {
  assert.deepEqual(await checkPasswordBreach(password, () => new Promise(()=>{})), {status:'NOT_VERIFIED'});
});
