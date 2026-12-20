import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMPACT_BUNDLES, COMPACT_COLLECTION, readCompactOfferSelection, readCompactStripeReview } from './compact-bundle-catalog.mjs';
const approved=(id,href='/checkout/compact/review?bundle='+id)=>({
  live:true,purchaseProtocol:'compact-review-v1',stripeReviewOffers:[{id,href,ready:true}]
});
test('existing readiness, sandbox, incomplete responses cannot show a Stripe purchase link',()=>{
  for (const r of [null,{}, {live:false,test:true},{live:true}, {...approved('A'), live:false}, {...approved('A'),purchaseProtocol:'old'},
                   {...approved('A'),stripeReviewOffers:[{id:'A',ready:false}] }]) {
    assert.equal(readCompactStripeReview(r,'A'),null);
  }
});
test('readiness must approve each individual offer including the independent collection',()=>{
  for (const {id} of [...COMPACT_BUNDLES,COMPACT_COLLECTION]) {
    assert.equal(readCompactOfferSelection('?compact='+id),id);
    assert.equal(readCompactStripeReview(approved(id),id),'/checkout/compact/review?bundle='+id);
  }
  assert.equal(readCompactOfferSelection('?compact=gesamt&compact=A'),null);
  assert.equal(readCompactStripeReview(approved('gesamt'),'A'),null);
  assert.equal(readCompactStripeReview(approved('F'),'F'),null);
});
test('duplicates, external URLs, checkout sessions and additional URL parameters fail closed',()=>{
  for(const href of ['//example.com','https://checkout.stripe.com/c/pay/cs_live_fake','/checkout/compact/review?bundle=B',
                        '/checkout/compact/review?bundle=A&next=other','/checkout/compact/review?bundle=A#other']) {
    assert.equal(readCompactStripeReview(approved('A',href),'A'),null);
  }
  const r=approved('A');r.stripeReviewOffers.push({...r.stripeReviewOffers[0]});
  assert.equal(readCompactStripeReview(r,'A'),null);
});
test('pricing card keeps Gumroad, isolates owner sandbox and never embeds a Stripe payment link',()=>{
  const ui=readFileSync(new URL('../src/features/pricing/CompactBundleOffers.tsx',import.meta.url),'utf8');
  assert.match(ui,/href=\{COMPACT_COLLECTION\.href\}/);
  assert.match(ui,/href=\{review\}/);
  assert.match(ui,/data\?\.live === false && data\?\.test === true/);
  assert.doesNotMatch(ui,/https:\/\/buy\.stripe\.com|cs_live_/);
  assert.equal(COMPACT_COLLECTION.baseCents,24900);
});
