import {readFileSync} from 'node:fs';
import {evaluateCommercialProduct} from './adaptive-product-lifecycle.mjs';
const plan=JSON.parse(readFileSync(new URL('../../contracts/growth/CAI_ACT_ORGANIC_GTM@1.json',import.meta.url),'utf8'));
export function buildCaiActOrganicDrafts(){
 const lifecycle=evaluateCommercialProduct('CAI_ACT');
 return {schema:plan.schema,state:'DRAFT_ONLY',lifecycleRecommendation:lifecycle.recommendation,authorityGranted:false,publicationAllowed:false,providerCalls:0,spendEUR:0,telemetry:false,gumroadMutation:false,branding:structuredClone(plan.branding),seo:structuredClone(plan.seo),drafts:plan.channels.map(({id,weekly,format,copy,shortsWeekly})=>({id,weekly,format,copy:id==='gumroad'?copy:copy+' Mehr zur Vorschau: '+plan.domain,...(shortsWeekly===undefined?{}:{shortsWeekly}),state:'DRAFT_ONLY',publicationAllowed:false}))};
}
// Aggregate manual observations only. No identifiers, tracking, or authority.
export function evaluateCaiActOrganicKpis(input){
 const keys=['visits','previewStarts','qualifiedInquiries'];
 const base={state:'NOT_PROVEN',authorityGranted:false,publicationAllowed:false,spendEUR:0};
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)&&Number.isSafeInteger(input[k])&&input[k]>=0)||input.previewStarts>input.visits||input.qualifiedInquiries>input.previewStarts)return {...base,previewRate:null,inquiryRate:null};
 return {...base,state:'UNVERIFIED_MANUAL_AGGREGATE',previewRate:input.visits?input.previewStarts/input.visits:null,inquiryRate:input.previewStarts?input.qualifiedInquiries/input.previewStarts:null};
}
