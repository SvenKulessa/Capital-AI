/** Internal, fixed synthetic learning review only. No user/provider data or publish path. */
import { sha256Sync } from '../utils/merkleTree';
import type { QuantResearchRequest } from '../contracts/quantResearch';
import { ScoringEngineService } from './scoringEngine';

export const QUANT_LEARNING_FIXTURE_AT = '2026-12-01T10:00:00.000Z';
const yes = { allowed: true, evidenceReference: 'fixture://rights', obligations: [] as string[] };
const unknown = { allowed: null, evidenceReference: null, obligations: [] as string[] };
export const createQuantLearningFixture = (): QuantResearchRequest => {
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
      decisionAt:'2026-12-01T09:00:00.000Z',evaluatedAt:QUANT_LEARNING_FIXTURE_AT,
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

/** No input parameter: only the owned golden fixture can reach the learning projection. */
export function projectQuantLearningReview() {
  const result = ScoringEngineService.inspectQuantResearch(createQuantLearningFixture());
  const boundary = {synthetic:true as const, publicPublishAllowed:false as const,
    liveSalesAllowed:false as const, productionEligible:false as const,
    decisionEligible:false as const, scoreEligible:false as const,
    rankEligible:false as const, alertEligible:false as const,
    lifecyclePhase:'P5' as const, contractVersion:'CAPITAL_AI_IDEA_TO_REVENUE_LIFECYCLE@1' as const};
  if (result.state !== 'RESEARCH_ONLY' || !result.inputSha256 || !result.datasetSha256 ||
      !result.resultSha256 || !result.terminalReturnQuantiles || !result.maximumDrawdownQuantiles ||
      result.scoreEligible || result.rankEligible || result.alertEligible ||
      result.decisionEligible || result.productionEligible || !result.synthetic)
    return {...boundary, state:'BLOCKED' as const, research:null};
  return {...boundary, state:'LEARNING_REVIEW_CANDIDATE' as const,
    research:{modelVersion:result.modelVersion,inputSha256:result.inputSha256,
      datasetSha256:result.datasetSha256,resultSha256:result.resultSha256,
      terminalReturnQuantiles:result.terminalReturnQuantiles,
      maximumDrawdownQuantiles:result.maximumDrawdownQuantiles}};
}
