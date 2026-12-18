import {readFileSync} from 'node:fs';
import {evaluateCommercialProduct} from './adaptive-product-lifecycle.mjs';
import {projectOrganicDrafts} from '../../src/contracts/caiActOrganicProjection.mjs';
export {evaluateCaiActOrganicKpis} from '../../src/contracts/caiActOrganicProjection.mjs';
const plan=JSON.parse(readFileSync(new URL('../../contracts/growth/CAI_ACT_ORGANIC_GTM@1.json',import.meta.url),'utf8'));
export function buildCaiActOrganicDrafts(){
 return {...projectOrganicDrafts(plan),lifecycleRecommendation:evaluateCommercialProduct('CAI_ACT').recommendation};
}
