/** Seven base colours for product orientation. Per-asset shades retain individual identities.
 * These colours are decoration only: status and gains/losses require text and icons. */
export const BRAND_COLORS = Object.freeze({
  cyan: '#67E8F9',
  violet: '#B794F4',
  gold: '#F9BF21',
  pink: '#F9A8D4',
  rose: '#F87171',
  blue: '#60A5FA',
  green: '#4ADE80',
});

/** Per-view design contract. Neutral surfaces, status semantics, immutable illustrations
 * and the seven-colour global identity stripe are not additional active UI accents. */
export const UNIVERSE_VIEW_BRANDING = Object.freeze({
  version: 'UNIVERSE_VIEW_BRANDING@2',
  designReference: 'owner-approved-first-layout-20261126',
  approvedWebColors: Object.freeze({ cyan: BRAND_COLORS.cyan, gold: BRAND_COLORS.gold, violet: BRAND_COLORS.violet, rose: BRAND_COLORS.rose }),
  minimumActiveColors: 2, maximumActiveColors: 4,
  pair: Object.freeze(['gold', 'cyan']),
  accent: Object.freeze(['rose', 'violet']),
  // Keep the original full-page in grayscale; color is confined to a viewport ellipse.
  globalNebulaSaturation: 0.94,
  // The colored ellipse is bounded by 40% x 50% of the viewport.
  nebulaMaxViewportFraction: 0.20,
  logoBadgeNebulaMaxFraction: 0.10,
  globalBackground: '/branding/universe/owner-nebula-v4.webp',
  canvasRelativeRgbLift: 0.08,
  canvas: '#081229',
  hubOrder: Object.freeze(['marketscreener', 'learning', 'studio']),
  studioNavigationTarget: '/',
  reducedMotion: 'static',
});

export const HUB_BRANDING = Object.freeze({
  marketscreener: { name: 'Analytics HUB', color: BRAND_COLORS.violet },
  studio: { name: 'Studio Hub', color: BRAND_COLORS.green },
  social: { name: 'Social Hub', color: BRAND_COLORS.pink },
  learning: { name: 'Learning HUB', color: BRAND_COLORS.gold },
  documentation: { name: 'Dokumentation Hub', color: BRAND_COLORS.blue, glow: 'rgba(16, 51, 135, 0.75)' },
  'control-center': { name: 'Control Center', color: BRAND_COLORS.rose },
  legal: { name: 'Rechtliches', color: BRAND_COLORS.cyan },
});

/** News is an independent public entry to the existing Social news route, not a new rights domain. */
export const NEWS_HUB_BRANDING = Object.freeze({
  name: 'News Hub',
  path: '/social/news',
  color: HUB_BRANDING.social.color,
});

/** Unique asset hues derived from the seven base colour families. */
export const ASSET_BRANDING = Object.freeze({
  KRYPTO: '#FDE047',     // gold
  AKTIEN: '#34D399',      // green shade, separate from Studio
  INDIZIES: '#A78BFA',  // violet
  FOREX: '#E879F9',     // pink
  ROHSTOFFE: '#FDBA74', // warm rose
});

const COLOR_WHEEL = Object.freeze(Object.values(BRAND_COLORS));
const HUB_WHEEL_OFFSET = Object.freeze({
  marketscreener: 1, studio: 6, social: 3, learning: 2, documentation: 5, 'control-center': 4, legal: 0,
});
/** Each tab keeps its compact dimensions but gets a stable, distinct accent. */
export function hubTabAccent(hubId, index, pageId = '') {
  // Owner Cost Center never changes hue when navigation order changes.
  if (hubId === 'control-center' && pageId === 'cost_center') return BRAND_COLORS.rose;
  return COLOR_WHEEL[((HUB_WHEEL_OFFSET[hubId] ?? 0) + index) % COLOR_WHEEL.length];
}
export const LEGAL_ROUTE_BRANDING = Object.freeze({
  '/legal': BRAND_COLORS.blue,
  '/faq': BRAND_COLORS.cyan,
  '/datenschutz': BRAND_COLORS.green,
  '/agb': BRAND_COLORS.pink,
  '/impressum': BRAND_COLORS.gold,
  '/kontakt': BRAND_COLORS.violet,
  '/lizenz': BRAND_COLORS.pink,
  '/datenprovider-lizenzen': BRAND_COLORS.cyan,
  '/opensource-lizenzen': BRAND_COLORS.green,
});
export function legalPageAccent(path) {
  return LEGAL_ROUTE_BRANDING[path] ?? BRAND_COLORS.cyan;
}

export function hubBrandForRoute(route = '') {
  const path = route.split('?')[0];
  if (path === '/marketscreener/dokumentation') return 'documentation';
  if (/^\/(learning|vocabulary|glossar)(\/|$)/.test(path)) return 'learning';
  if (/^\/(social)(\/|$)/.test(path)) return 'social';
  if (/^\/(dokumentation|architecture|architecture-hub|financial-intelligence|lizenz|datenprovider-lizenzen|opensource-lizenzen)(\/|$)/.test(path)) return 'documentation';
  if (/^\/(studio|pipeline-builder)(\/|$)/.test(path)) return 'studio';
  if (/^\/(marketscreener|screener)(\/|$)/.test(path)) return 'marketscreener';
  if (/^\/(control-center|admin|roadmap|cost-center)(\/|$)/.test(path)) return 'control-center';
  if (/^\/(legal|faq|agb|datenschutz|impressum|kontakt)(\/|$)/.test(path)) return 'legal';
  return undefined;
}

/** Byte-bound public website references from the 2026-11-28 owner design scope. No private storage IDs. */
export const WEBSITE_BRANDING_V4 = Object.freeze({
  "owner-nebula-v4.webp": {
    "sha256": "e9b0935ecae9e5c5b663e10f57e77ab7a3a9a8d76a7820bf9a8073f6549e199e",
    "bytes": 61840,
    "mime": "image/webp"
  },
  "analytics-overview-v4.webp": {
    "sha256": "587808fe3a7660e22cdb9f95eb599ef00e0694bc3bfa56d9d27d1130a4ffa435",
    "bytes": 123072,
    "mime": "image/webp"
  },
  "capital-ai-mark-v4.webp": {
    "sha256": "61bc0831b4868544b3982787dde4f1911583e27c993a89e8b46c514e07ea0993",
    "bytes": 74572,
    "mime": "image/webp"
  }
});


/** Non-authorizing, offline brand projection. No new palette or asset authority. */
const BRAND_TARGETS = {
  "web": {
    "kit": "WEB_BRAND_KIT",
    "asset": "favicon/favicon-96x96.png",
    "hostTheme": false,
    "capability": "EXISTING_WEB_SOURCE"
  },
  "android": {
    "kit": "THIRD_PARTY_APP_KIT",
    "asset": "avatars/capital-ai-maskable-512x512.png",
    "hostTheme": true,
    "capability": "ADAPTIVE_ICON_LAYERS_NOT_PROVEN"
  },
  "chatgpt": {
    "kit": "THIRD_PARTY_APP_KIT",
    "asset": "vendor/vendor-app-icon-512x512.png",
    "hostTheme": true,
    "capability": "HOST_UI_AND_APP_REVIEW_REQUIRED"
  },
  "google": {
    "kit": "THIRD_PARTY_APP_KIT",
    "asset": "vendor/google-oauth-app-logo-120x120.png",
    "hostTheme": true,
    "capability": "OAUTH_BRAND_REVIEW_REQUIRED"
  },
  "microsoft": {
    "kit": "THIRD_PARTY_APP_KIT",
    "asset": "vendor/vendor-app-icon-256x256.png",
    "hostTheme": true,
    "capability": "TEAMS_COLOR_AND_OUTLINE_ICONS_REQUIRED"
  },
  "game": {
    "kit": "AGENTRUNNER_GAME_KIT",
    "asset": "avatars/capital-ai-avatar-512x512.png",
    "hostTheme": false,
    "capability": "GAME_RUNTIME_NOT_PROVEN"
  },
  "social": {
    "kit": "EXTERNAL_PRODUCT_GENERATION_KIT",
    "asset": "social/instagram-square-1080x1080.png",
    "hostTheme": false,
    "capability": "EXISTING_DRAFT_RENDERERS"
  },
  "product": {
    "kit": "EXTERNAL_PRODUCT_GENERATION_KIT",
    "asset": "master/capital-ai-online-master-1536x864.webp",
    "hostTheme": false,
    "capability": "PRODUCT_RIGHTS_REVIEW_REQUIRED"
  },
  "document": {
    "kit": "EXTERNAL_PRODUCT_GENERATION_KIT",
    "asset": "social/engine-landscape-1920x1080.png",
    "hostTheme": false,
    "capability": "DOCUMENT_RENDER_NOT_PROVEN"
  },
  "profile": {
    "kit": "IDENTITY_PROFILE_KIT",
    "asset": "avatars/capital-ai-avatar-512x512.png",
    "hostTheme": false,
    "capability": "PROFILE_ACTIVATION_NOT_PROVEN"
  }
};

export function buildUniverseBrandProjection(target, profile, assetManifest, socialTokens) {
  if (typeof target!=='string'||!Object.hasOwn(BRAND_TARGETS, target)) throw new Error('BRAND_TARGET_UNKNOWN');
  const spec=BRAND_TARGETS[target], signature=Object.keys(BRAND_COLORS);
  if(profile?.schema!=='CAPITAL_AI_AGENT_BRAND_PROFILE@1'||profile.permissionExpansion!==false||profile.logo?.replacementAllowed!==false||profile.logo?.path!=='public/branding/capital-ai-logo.jpg'||profile.logo?.rightsRef!=='docs/licenses/Capital-AI-BRANDING.md'||profile.logo?.sha256!=='6244629091073823b4cff86908adb0403a217779219bfb44883bd956548243e3'||assetManifest?.source?.repositoryPath!==profile.logo.path||assetManifest?.source?.rightsReference!==profile.logo.rightsRef||assetManifest?.derivation?.thirdPartyVisualAssetsAdded!==false||socialTokens?.authority?.logo!==profile.logo.path||profile.logo?.sha256!==assetManifest?.source?.sha256||assetManifest?.publishReady!==false||socialTokens?.publishReady!==false||socialTokens?.authority?.logoSha256!==profile.logo.sha256||!Array.isArray(assetManifest?.assets)||JSON.stringify(profile.signature)!==JSON.stringify(signature)||Object.keys(profile.palette??{}).length!==signature.length||Object.keys(socialTokens.color?.universe??{}).length!==signature.length||signature.some(k=>profile.palette[k]!==BRAND_COLORS[k]||socialTokens.color.universe[k]?.$value!==BRAND_COLORS[k])) throw new Error('BRAND_SOURCE_MISMATCH');
  const assets=assetManifest.assets.filter(x=>x.path===spec.asset);
  if(assets.length!==1||!/^[a-f0-9]{64}$/.test(assets[0].sha256)) throw new Error('BRAND_ASSET_UNRESOLVED');
  return {schema:'CAPITAL_AI_UNIVERSE_BRAND_OS@1',target,kit:spec.kit,state:'DRAFT_ONLY',capability:spec.capability,brand:'CAPITAL-AI',sourceProfile:profile.schema,viewContract:UNIVERSE_VIEW_BRANDING.version,asset:{path:'public/branding/asset-pack/'+spec.asset,sha256:assets[0].sha256,rightsRef:assetManifest.source.rightsReference},master:{path:profile.logo.path,sha256:profile.logo.sha256},palette:{...BRAND_COLORS},signature,style:{hostTheme:spec.hostTheme,background:spec.hostTheme?null:UNIVERSE_VIEW_BRANDING.canvas,activeAccents:[...UNIVERSE_VIEW_BRANDING.pair],typography:'APPROVED_PLATFORM_OR_SYSTEM_FALLBACK',reducedMotion:'static',statusUsesTextAndIcon:true,nebula:target==='web'?UNIVERSE_VIEW_BRANDING.globalBackground:null,sound:'NOT_PROVEN'},output:{tokenJson:true,cssVariables:!spec.hostTheme,nativePackage:'NOT_PROVEN',imageConversion:'NOT_PROVEN'},rights:'REVIEW_REQUIRED',assetBytesVerified:false,permissionExpansion:false,publishAllowed:false,commercialAllowed:false,providerCalls:0};
}

/** Shared non-authorizing presentation metadata for existing consumers. */
export const BRAND_OS_CONTRACT = 'CAPITAL_AI_UNIVERSE_BRAND_OS@1';
export function brandKitDescriptor(target) {
  if(typeof target!=='string'||!Object.hasOwn(BRAND_TARGETS,target))throw Error('BRAND_TARGET_UNKNOWN');
  const spec=BRAND_TARGETS[target];
  return {schema:BRAND_OS_CONTRACT, target, kit:spec.kit, state:'DRAFT_ONLY', brand:'CAPITAL-AI',
    palette:{...BRAND_COLORS}, signature:Object.keys(BRAND_COLORS), hostTheme:spec.hostTheme,
    background:spec.hostTheme?null:UNIVERSE_VIEW_BRANDING.canvas, activeAccents:[...UNIVERSE_VIEW_BRANDING.pair],
    assetRef:'public/branding/asset-pack/'+spec.asset, assetBytesVerified:false, permissionExpansion:false,
    publicationAllowed:false, commercialAllowed:false, providerCalls:0};
}
export function buildUniverseBrandTemplates() {
  const targets=Object.keys(BRAND_TARGETS).map(brandKitDescriptor);
  const byTarget=Object.fromEntries(targets.map(t=>[t.target,t]));
  const css=':root {\n'+Object.entries(BRAND_COLORS).map(([k,v])=>'  --u7-'+k+': '+v+';').join('\n')+'\n  --u7-canvas: '+UNIVERSE_VIEW_BRANDING.canvas+';\n}\n';
  const androidXml='<resources>\n'+Object.entries(BRAND_COLORS).map(([k,v])=>'  <color name="u7_'+k+'">'+v+'</color>').join('\n')+'\n</resources>\n';
  return {schema:BRAND_OS_CONTRACT,state:'DRAFT_ONLY',targets,exports:{css,androidXml,tokenJson:{...BRAND_COLORS}},providerTemplates:{
    chatgpt:{type:'HOST_CONTENT_MODEL',appName:'CAPITAL-AI',iconRef:byTarget.chatgpt.assetRef,theme:'HOST',accent:'gold',systemColorOverrides:false,appRegistration:'NOT_PROVEN'},
    google:{type:'OAUTH_BRANDING_FORM_DRAFT',appName:'CAPITAL-AI',logoRef:byTarget.google.assetRef,developerContact:null,homepage:null,privacyPolicy:null,terms:null,verification:'NOT_PROVEN',oauthMutationAllowed:false},
    microsoft:{type:'ADAPTIVE_CARD_AND_ICON_REQUIREMENTS',card:{type:'AdaptiveCard',$schema:'https://adaptivecards.io/schemas/adaptive-card.json',version:'1.2',body:[{type:'TextBlock',text:'CAPITAL-AI · Universe 7',weight:'Bolder',wrap:true},{type:'TextBlock',text:'Branding-Entwurf · Keine Freigabe',wrap:true}]},icons:{color:{filename:'color.png',width:192,height:192},outline:{filename:'outline.png',width:32,height:32}},iconFilesProduced:false,appManifestReady:false}
  },publicationAllowed:false,permissionExpansion:false,providerCalls:0,commercialAllowed:false};
}

/** Decorative identity, never an entitlement, role verification or score. */
export function brandIdentityGeometry(){
 return Object.entries(BRAND_COLORS).map(([family,color],index)=>({family,color,x:Number((50+39*Math.cos(index*2*Math.PI/7-Math.PI/2)).toFixed(4)),y:Number((50+39*Math.sin(index*2*Math.PI/7-Math.PI/2)).toFixed(4))}));
}
export function brandIdentitySvg(){
 const nodes=brandIdentityGeometry().map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="3.5" fill="'+p.color+'"/>').join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="CAPITAL-AI Universe 7 Identity Ring"><circle cx="50" cy="50" r="32" fill="none" stroke="#F8FAFC" stroke-opacity=".7" stroke-width="1"/>'+nodes+'</svg>\n';
}

// Owner-supplied product artwork; exact-byte build admission is not a sales or publishing grant.
export const TERMINALCOPY_BRANDING = Object.freeze({name:'TerminalCopy',legacyId:'smartclip',state:'DRAFT_ONLY',assetRef:'/branding/products/terminalcopy.webp',sha256:'1976c1c81d66497b90b17c603f31a9286f71b509a8ee8b5b7a307e5c017c28d9',width:1536,height:1536,publicationAllowed:false,commercialAllowed:false});
