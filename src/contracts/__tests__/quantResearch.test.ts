import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256Sync } from '../../utils/merkleTree';
import { ScoringEngineService } from '../../services/scoringEngine';
import { quantXorShift32, quantBlockIndices, quantile } from '../../services/quantResearch';
import type { QuantResearchRequest } from '../quantResearch';

const timestamp = '2026-12-01T10:00:00.000Z';
const yes = { allowed: true, evidenceReference: 'fixture://rights', obligations: [] as string[] };
const unknown = { allowed: null, evidenceReference: null, obligations: [] as string[] };
const sample = (): QuantResearchRequest => {
  const returns = [-0.08,-0.05,0.12,0.05,-0.02,0.04,0.01,-0.01];
  return {
    schemaVersion:'CAPITAL_AI_QUANT_RESEARCH@1',mode:'OFFLINE_SYNTHETIC',
    model:'block_bootstrap_v1',prng:'xorshift32_v1',seed:42,
    dataset:{
      id:'synthetic-8',assetId:'fixture:quant',providerId:'offline-fixture',
      feedScope:'offline:quant:synthetic',vintageId:'fixture-v1',
      sha256:sha256Sync(JSON.stringify(returns)),synthetic:true,returns,
      observedAt:'2026-11-30T00:00:00.000Z',
      availableAt:'2026-11-30T01:00:00.000Z',
      retrievedAt:'2026-12-01T08:00:00.000Z',
      decisionAt:'2026-12-01T09:00:00.000Z',evaluatedAt:timestamp,
    },
    rights:{
      providerId:'offline-fixture',applicableEntityAndRegion:'Synthetic test only',
      subscriptionTierAndAddOns:'Synthetic fixture',
      feedsSymbolsAndVenues:['offline:quant:synthetic'],
      contractOrPermissionReference:'fixture://rights',
      reviewedAt:'2026-11-30T00:00:00.000Z',
      validUntil:'2026-12-31T00:00:00.000Z',
      permissions:{
        internal_analysis:yes,scientific_research_tdm:unknown,
        public_display:unknown,api_redistribution:unknown,
        derived_scoring_research:yes,cache_retention:unknown,export_resale:unknown,
      },
      scientificResearchTdm:null,
    },
    config:{simulations:100,horizonSteps:16,blockSize:3,confidenceLevels:[0.5,0.9]},
  };
};
const run=(value:QuantResearchRequest)=>ScoringEngineService.inspectQuantResearch(value);
const blocked=(value:QuantResearchRequest,reason?:string)=>{
  const result=run(value);
  assert.equal(result.state,'BLOCKED');
  assert.equal(result.terminalReturnQuantiles,null);
  assert.equal(result.resultSha256,null);
  if(reason) assert.ok(result.reasonCodes.includes(reason),JSON.stringify(result.reasonCodes));
};
const risk=()=>({
  schemaVersion:'CAPITAL_AI_SOLANA_RISK_RESEARCH@1' as const,synthetic:true as const,
  tokenMint:'offline-synthetic',observedAt:1000,evaluatedAt:1000,
  totalSupply:1000000,creatorFirstSlotPurchased:5000,creatorRemainingTokens:1000,
  creatorHistoricalLaunches:1,creatorHistoricalIncidents:0,
  mintAuthorityRevoked:true as boolean|null,freezeAuthorityRevoked:true as boolean|null,
  holderGroupTokens:100,poolTokenReserve:50000,evidenceReferences:['fixture://solana'],
});
const replay=()=>{
  const t=Date.parse(timestamp);
  const a={...risk(),observedAt:t-2000,evaluatedAt:t};
  const b={...risk(),observedAt:t-1000,evaluatedAt:t};
  return {
    schemaVersion:'CAPITAL_AI_SOLANA_OFFLINE_REPLAY@1' as const,
    mode:'OFFLINE_SYNTHETIC' as const,providerId:'offline-fixture',dataset:'synthetic',
    feedScope:'offline:quant:synthetic',replayAt:t,rights:sample().rights,
    records:[
      {sequence:0,slot:100,observedAt:t-2000,receivedAt:t-1900,input:a},
      {sequence:1,slot:101,observedAt:t-1000,receivedAt:t-900,input:b},
    ],
  };
};

test('T01 identical seed and data produce byte-identical result receipt',()=>{
  const a=run(sample()),b=run(sample());assert.equal(a.state,'RESEARCH_ONLY');
  assert.deepEqual(a,b);assert.match(a.resultSha256!,/^[0-9a-f]{64}$/);
  for(const key of ['scoreEligible','rankEligible','alertEligible','decisionEligible','productionEligible'] as const)assert.equal(a[key],false);
});
test('T02 changed seed changes research receipt',()=>{
  const a=run(sample()),b=run({...sample(),seed:43});
  assert.equal(b.state,'RESEARCH_ONLY');assert.notEqual(a.resultSha256,b.resultSha256);
});
test('T03 TS xorshift32 seed 42 matches Rust golden vector',()=>{
  const next=quantXorShift32(42);
  assert.deepEqual(Array.from({length:10},()=>next()),[
    11355432,2836018348,476557059,3648046016,3759983556,
    1441438134,3713466840,2431644334,3120216979,1067267639,
  ]);
});
test('T04 TS block sample matches Rust golden vector',()=>{
  assert.deepEqual(quantBlockIndices(8,3,7,quantXorShift32(42)),[0,1,2,4,5,6,3]);
});
test('T05 TS Type-7 quantile matches Rust vectors',()=>{
  assert.equal(quantile([2,4,8,12],0.5),6);
  assert.equal(quantile([2,4,8,12],0.25),3.5);
  const result=run(sample());
  assert.equal(result.state,'RESEARCH_ONLY');
  const terminal=[0.3876347573379667,0.5979386544909945];
  const drawdown=[0.126,0.14348000000000005];
  for(let i=0;i<2;i++){
    assert.ok(Math.abs(result.terminalReturnQuantiles![i].value-terminal[i])<1e-12);
    assert.ok(Math.abs(result.maximumDrawdownQuantiles![i].value-drawdown[i])<1e-12);
  }
});
test('T06 seed zero rejected',()=>{
  blocked({...sample(),seed:0});assert.throws(()=>quantXorShift32(0));
});
test('T07 nonfinite observations rejected',()=>{
  const a=sample();a.dataset.returns[2]=Number.POSITIVE_INFINITY;blocked(a);
});
test('T08 invalid block and simulation count rejected',()=>{
  const a=sample();a.config.blockSize=30;blocked(a);
  const b=sample();b.config.simulations=99;blocked(b);
});
test('T09 dataset tampering invalidates SHA',()=>{
  const a=sample();a.dataset.returns[0]=0.5;blocked(a,'DATASET_SHA_MISMATCH');
});
test('T10 model version and SHA are bound',()=>{
  const a=sample() as unknown as Record<string,unknown>;a.model='unreviewed_v2';
  blocked(a as QuantResearchRequest);
});
test('T11 future source availability rejected',()=>{
  const a=sample();a.dataset.availableAt='2026-12-02T00:00:00.000Z';
  blocked(a,'PIT_LOOKAHEAD_OR_FUTURE');
});
test('T12 historical vintage revision after decision rejected',()=>{
  const a=sample();a.dataset.vintageId='fixture-future-revision';
  a.dataset.availableAt='2026-12-01T09:00:01.000Z';
  blocked(a,'PIT_LOOKAHEAD_OR_FUTURE');
});
test('T13 missing and expired rights fail closed',()=>{
  const a=sample();a.rights=null;blocked(a,'PROVIDER_RIGHTS_MISSING');
  const b=sample();b.rights!.validUntil=timestamp;blocked(b,'PROVIDER_RIGHTS_NOT_ELIGIBLE');
});
test('T14 mismatched feed rights fail closed',()=>{
  const a=sample();a.dataset.feedScope='not-admitted';blocked(a,'FEED_SCOPE_UNVERIFIED');
});
test('T15 existing Solana replay rejects sequence gaps',()=>{
  const a=replay();a.records[1].sequence=3;
  const r=ScoringEngineService.inspectSolanaOfflineReplay(a);
  assert.equal(r.state,'BLOCKED');assert.ok(r.reasonCodes.includes('SEQUENCE_GAP_OR_REORDER'));assert.deepEqual(r.results,[]);
});
test('T16 existing Solana replay rejects mixed assets',()=>{
  const a=replay();a.records[1].input.tokenMint='other-mint';
  const r=ScoringEngineService.inspectSolanaOfflineReplay(a);
  assert.equal(r.state,'BLOCKED');assert.ok(r.reasonCodes.includes('MIXED_ASSET_REPLAY'));assert.deepEqual(r.results,[]);
});
test('T17 Solana unknown mint authority blocks developer research',()=>{
  const r=ScoringEngineService.inspectSolanaRiskResearch({...risk(),mintAuthorityRevoked:null});
  assert.equal(r.state,'BLOCKED');assert.ok(r.reasonCodes.includes('MINT_AUTHORITY_UNKNOWN'));
});
test('T18 Solana zero pool reserve rejects liquidity metric',()=>{
  assert.throws(()=>ScoringEngineService.inspectSolanaRiskResearch({...risk(),poolTokenReserve:0}));
});
