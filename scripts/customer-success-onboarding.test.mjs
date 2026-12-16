import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const revenue = read('.agents/skills/revenue-engineering/SKILL.md');
const customer = read('.agents/skills/customer-success/SKILL.md');
const registry = JSON.parse(read('.agents/skills/registry.json'));
function validate(r,c) {
  assert.equal((r.match(/### Five reusable prompt playbooks/g)||[]).length,1);
  assert.match(r,/CAPITAL_AI_CHAT_CAIDS_BA_BI@1/);
  assert.match(r,/Do not send activation or time-to-value as new portfolio keys/);
  assert.match(r,/REVIEW_REQUIRED, not independently verified/);
  assert.match(r,/zero denominators are NOT_PROVEN/);
  assert.match(r,/PR1191 alone is not runtime authority/);
  assert.match(r,/never substitute GA4 for payment/);
  assert.match(r,/1-proportional fee rate-target margin/);
  assert.match(r,/denominator <= 0/);
  assert.match(r,/INTEREST, PRICE_ACCEPTED_NONBINDING, and PAYMENT_VERIFIED/);
  assert.match(r,/HOLD when evidence or rights are missing/);
  assert.match(c,/## Kickoff-to-Onboarding Brief/);
  assert.match(c,/exactly three next actions/);
  assert.match(c,/four-week plan/);
  assert.match(c,/unauthorized disclosure is BLOCKED/);
  assert.match(c,/no automatic sending/);
  assert.match(c,/no device-data transfer/);
  assert.match(c,/No new telemetry, persistence, scheduler/);
}
test('onboarding and revenue playbook contract retains evidence and safety boundaries',()=>{
  validate(revenue,customer);
  assert.ok(registry.domains.PRODUCT.ownedSkills.includes('customer-success'));
  assert.ok(registry.domains.GROWTH.ownedSkills.includes('revenue-engineering'));
});
test('contract regression rejects removal of each critical boundary',()=>{
  for(const marker of ['never substitute GA4 for payment','PR1191 alone is not runtime authority','denominator <= 0','HOLD when evidence or rights are missing','Do not send activation or time-to-value as new portfolio keys']) {
    assert.throws(()=>validate(revenue.replace(marker,'REMOVED'),customer));
  }
  for(const marker of ['unauthorized disclosure is BLOCKED','no automatic sending','no device-data transfer','No new telemetry, persistence, scheduler']) {
    assert.throws(()=>validate(revenue,customer.replace(marker,'REMOVED')));
  }
});
