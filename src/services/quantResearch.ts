import { QuantResearchRequestSchema, QuantResearchResultSchema, type QuantResearchRequest, type QuantResearchResult } from '../contracts/quantResearch';
import { evaluateMarketDataRights } from '../contracts/marketDataRightsEligibility';
import { sha256Sync } from '../utils/merkleTree';

/** xorshift32_v1: exact unsigned 32-bit stream (including modulo sampling). */
export function quantXorShift32(seed: number) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) throw new RangeError('INVALID_SEED');
  let state = seed >>> 0;
  return (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}

/** non-circular contiguous block sampling; starting indices inclusive [0,n-blockSize]. */
export function quantBlockIndices(returnsLength: number, blockSize: number, horizon: number, next: () => number): number[] {
  if (!Number.isInteger(returnsLength) || !Number.isInteger(blockSize) || !Number.isInteger(horizon) ||
    blockSize < 1 || blockSize > returnsLength || horizon < 1) throw new RangeError('INVALID_BLOCK_CONFIG');
  const indices: number[] = [];
  while (indices.length < horizon) {
    const start = next() % (returnsLength - blockSize + 1);
    for (let j = 0; j < blockSize && indices.length < horizon; j++) indices.push(start + j);
  }
  return indices;
}

/** Type-7 linear interpolation of ascending-sorted samples. */
export function quantile(values: readonly number[], level: number): number {
  if (values.length === 0 || !Number.isFinite(level) || level <= 0 || level >= 1 ||
    values.some(v => !Number.isFinite(v))) throw new RangeError('INVALID_QUANTILE');
  const sorted = [...values].sort((a,b) => a - b);
  const position = (sorted.length - 1) * level;
  const lo = Math.floor(position), hi = Math.ceil(position);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo);
}

export function inspectQuantResearch(input: QuantResearchRequest): QuantResearchResult {
  const block = (codes: string[], inputHash: string|null = null, datasetHash: string|null = null) =>
    QuantResearchResultSchema.parse({
      schemaVersion:'CAPITAL_AI_QUANT_RESULT@1',state:'BLOCKED',reasonCodes:[...new Set(codes)].sort(),
      inputSha256: inputHash,datasetSha256:datasetHash,resultSha256:null,
      terminalReturnQuantiles:null, maximumDrawdownQuantiles:null,modelVersion:'block_bootstrap_v1',
      scoreEligible:false,rankEligible:false,alertEligible:false,decisionEligible:false,
      productionEligible:false,synthetic:true,
    });
  const parsed = QuantResearchRequestSchema.safeParse(input);
  if (!parsed.success) return block(['QUANT_INPUT_INVALID']);
  const data = parsed.data;
  const ds = data.dataset;
  const hash = sha256Sync(JSON.stringify(ds.returns));
  const inputHash = sha256Sync(JSON.stringify(data));
  const reasons: string[] = [];
  if (hash !== ds.sha256) reasons.push('DATASET_SHA_MISMATCH');
  const o=Date.parse(ds.observedAt),a=Date.parse(ds.availableAt),
    r=Date.parse(ds.retrievedAt),d=Date.parse(ds.decisionAt),e=Date.parse(ds.evaluatedAt);
  if (o > a || a > d || d > e || r > e) reasons.push('PIT_LOOKAHEAD_OR_FUTURE');
  if (data.config.simulations * data.config.horizonSteps > 250_000)
    reasons.push('QUANT_RESOURCE_LIMIT');
  if (!data.rights) reasons.push('PROVIDER_RIGHTS_MISSING');
  else {
    if (data.rights.providerId !== ds.providerId) reasons.push('PROVIDER_ID_MISMATCH');
    if (!data.rights.feedsSymbolsAndVenues?.includes(ds.feedScope)) reasons.push('FEED_SCOPE_UNVERIFIED');
    const rights = evaluateMarketDataRights(data.rights,
      ['internal_analysis','derived_scoring_research'], new Date(e));
    if (!rights.eligible) reasons.push('PROVIDER_RIGHTS_NOT_ELIGIBLE', ...rights.reasons);
    if (rights.obligations.length) reasons.push('RIGHTS_OBLIGATIONS_UNFULFILLED');
  }
  if (reasons.length) return block(reasons,inputHash,hash);
  const next=quantXorShift32(data.seed);
  const totals: number[] = [], drawdowns: number[] = [];
  for (let simulation=0;simulation<data.config.simulations;simulation++) {
    const indices=quantBlockIndices(ds.returns.length,data.config.blockSize,
      data.config.horizonSteps,next);
    let wealth=1, peak=1, maxDrawdown=0;
    for (const index of indices) {
      wealth *= 1 + ds.returns[index];
      peak=Math.max(peak,wealth);
      maxDrawdown=Math.max(maxDrawdown,1-wealth/peak);
      if (!Number.isFinite(wealth)) return block(['QUANT_NUMERIC_OVERFLOW'],inputHash,hash);
    }
    totals.push(wealth-1);
    drawdowns.push(maxDrawdown);
  }
  const terminalReturnQuantiles=data.config.confidenceLevels.map(level=>({level,value:quantile(totals,level)}));
  const maximumDrawdownQuantiles=data.config.confidenceLevels.map(level=>({level,value:quantile(drawdowns,level)}));
  const resultSha256=sha256Sync(JSON.stringify({version:'block_bootstrap_v1',inputHash,
    terminalReturnQuantiles,maximumDrawdownQuantiles}));
  return QuantResearchResultSchema.parse({
    schemaVersion:'CAPITAL_AI_QUANT_RESULT@1',state:'RESEARCH_ONLY',reasonCodes:[],
    inputSha256:inputHash,datasetSha256:hash,resultSha256,
    terminalReturnQuantiles,maximumDrawdownQuantiles,modelVersion:'block_bootstrap_v1',
    scoreEligible:false,rankEligible:false,alertEligible:false,decisionEligible:false,
    productionEligible:false,synthetic:true,
  });
}
