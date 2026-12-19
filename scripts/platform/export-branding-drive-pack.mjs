/** Offline export of original badge and rights bytes. No upload or publication authority. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { UNIVERSE_VIEW_BRANDING, buildUniverseBrandTemplates, buildUniverseBrandProjection, brandIdentityGeometry, brandIdentitySvg } from '../../shared/hub-branding.mjs';

const root=resolve(import.meta.dirname,'../..');
const output=process.argv[2] && resolve(process.argv[2]);
if(!output || output===root || output.startsWith(root+'/') || existsSync(output)) throw Error('Fresh output directory outside repository required');
const sourceSha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>readFileSync(join(root,path));
const manifests=['docs/licenses/capital-ai-badges.manifest.json','docs/licenses/roadmap-domain-badges.manifest.json','docs/licenses/screener-blueprint-badges.manifest.json'];
const licenseDocs=[
 'docs/licenses/CAPITAL-AI-BADGE-ASSET-LICENSE-1.0.md',
 'docs/licenses/CAPITAL-AI-SUBSCRIPTION-ROLE-PRODUCT-BADGES.md',
 'docs/licenses/CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-LICENSE-1.0.md',
 'docs/licenses/CAPITAL-AI-DATA-PIPELINE-BLUEPRINT-BADGE.md',
 'docs/licenses/CAPITAL-AI-SCREENER-BLUEPRINT-PREVIEW-LICENSE.md',
 'docs/licenses/SCREENER-BLUEPRINT-BADGE-ASSET-V2.md',
 'docs/licenses/ROADMAP-DOMAIN-BADGES.md',
 'docs/licenses/Capital-AI-BRANDING.md',
 'CAPITAL-AI-PRODUCT/produkt.LICENSE.md','CAPITAL-AI-MARKET/market.LICENSE.md',
 'CAPITAL-AI-PLATFORM/plattform.LICENSE.md','CAPITAL-AI-TRUST/trust.LICENSE.md','CAPITAL-AI-GROWTH/growth.LICENSE.md',
];
const records=[];
const expected=new Map();
for(const manifest of manifests){
 for(const item of JSON.parse(read(manifest)).assets){
  if(expected.has(item.path)||!/^[a-f0-9]{64}$/.test(item.sha256)) throw Error('Invalid manifest: '+item.path);
  expected.set(item.path,{sha256:item.sha256,manifest,license:item.licenseRef??item.license??null,preview:item.publishReady===false});
 }
}
const legacy='public/branding/badges/screener-blueprint.svg';
const paths=[...readdirSync(join(root,'public/branding/badges')).filter(n=>n.endsWith('.svg')).map(n=>'public/branding/badges/'+n), ...[...expected.keys()].filter(p=>!p.startsWith('public/branding/badges/'))].sort();
for(const path of expected.keys())if(!paths.includes(path))throw Error('Manifest asset missing: '+path);
function put(kind,path,bytes){
 const dest=join(output,kind,path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:'wx'});
}
for(const path of paths){
 const bytes=read(path),digest=sha(bytes),entry=expected.get(path);
 if(entry && digest!==entry.sha256)throw Error('Manifest SHA mismatch: '+path);
 if(!entry && path!==legacy)throw Error('Unclassified badge: '+path);
 const preview=!entry||entry.preview;
 records.push({path,sha256:digest,bytes:bytes.length,manifest:entry?.manifest??null,license:entry?.license??'docs/licenses/CAPITAL-AI-SCREENER-BLUEPRINT-PREVIEW-LICENSE.md',classification:preview?'PREVIEW_NOT_FOR_SALE':'EXISTING_LICENSE_RECORD',manifestHashVerified:Boolean(entry)});
 put('branding',path,bytes);
}
for(const domain of ['growth','market','platform','product','trust']){
 const alias='public/documentation/badges/'+domain+'.svg',source='CAPITAL-AI-'+domain.toUpperCase()+'/badge.svg';
 // Preserve the export layout without hosting duplicate badges in the web root.
 const bytes=read(source);
 put('branding',alias,bytes);
 const digest=sha(bytes);
 if(sha(readFileSync(join(output,'branding',alias)))!==digest)throw Error('Domain alias differs: '+alias);
 records.push({path:alias,sha256:digest,bytes:bytes.length,aliasOf:source,classification:'BYTE_IDENTICAL_ALIAS'});
}
for(const path of [...manifests,...licenseDocs])put('licenses',path,read(path));
for(const path of ['docs/branding/UNIVERSE-VIEW-BRANDING-20261126.md','public/branding/asset-pack/meta/social-render-tokens.json'])put('branding',path,read(path));

/** Only first-party registered bytes and local generated draft geometry. No provider calls. */
const brandManifestPath='public/branding/asset-pack/meta/asset-manifest.json';
const brandTokensPath='public/branding/asset-pack/meta/social-render-tokens.json';
const brandManifest=JSON.parse(read(brandManifestPath));
const brandTokens=JSON.parse(read(brandTokensPath));
const brandProfile=JSON.parse(read('.agents/skills/registry.json')).promptContracts.presentation;
const templates=buildUniverseBrandTemplates();
const projections=templates.targets.map(t=>buildUniverseBrandProjection(t.target,brandProfile,brandManifest,brandTokens));
const brandFiles=[];
function putBrand(path,bytes,source=null){
 const b=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
 put('branding',path,b);
 brandFiles.push({path,bytes:b.length,sha256:sha(b),source,rights:'REVIEW_REQUIRED',publicationAllowed:false});
}
function registeredAsset(relative){
 const entries=brandManifest.assets.filter(a=>a.path===relative);
 if(entries.length!==1)throw Error('BRAND_EXPORT_ASSET_UNKNOWN');
 const record=entries[0],bytes=read('public/branding/asset-pack/'+relative);
 if(bytes.length!==record.bytes||sha(bytes)!==record.sha256)throw Error('BRAND_EXPORT_ASSET_HASH');
 return {bytes,source:{path:record.path,sha256:record.sha256,rightsRef:brandManifest.source.rightsReference}};
}
// Tiny 32px monochrome transparent outline candidate, derived from the shared seven-point motif.
// Deterministic RGBA PNG; not a provider-approved trademark or an original-logo conversion.
function crc32(bytes){
 let n=0xffffffff;for(const b of bytes){n^=b;for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;
}
function chunk(type,data){
 const tag=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);
 length.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([tag,data])));
 return Buffer.concat([length,tag,data,crc]);
}
function outlinePng(){
 const size=32,header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
 const raw=Buffer.alloc(size*(1+size*4));
 const nodes=brandIdentityGeometry().map(p=>({x:p.x/100*size,y:p.y/100*size}));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const distance=Math.hypot(x+.5-size/2,y+.5-size/2);
  const on=Math.abs(distance-9)<.65||nodes.some(p=>Math.hypot(x+.5-p.x,y+.5-p.y)<1.35);
  if(on){const k=y*(1+size*4)+1+x*4;raw.fill(255,k,k+4);}
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
const base='brand-os/';
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const master=read(brandManifest.source.repositoryPath);
if(sha(master)!==brandManifest.source.sha256)throw Error('BRAND_EXPORT_MASTER_HASH');
putBrand(base+'brand-projections.json',json(projections));
putBrand(base+'tokens.css',templates.exports.css);
putBrand(base+'tokens.json',json(templates.exports.tokenJson));
putBrand(base+'android/res/values/colors.xml',templates.exports.androidXml);
putBrand(base+'providers/chatgpt.json',json(templates.providerTemplates.chatgpt));
putBrand(base+'providers/google-oauth.json',json(templates.providerTemplates.google));
putBrand(base+'providers/microsoft/adaptive-card.json',json(templates.providerTemplates.microsoft.card));
putBrand(base+'providers/microsoft/requirements.json',json(templates.providerTemplates.microsoft.icons));
for(const [dest,source] of [
 ['providers/microsoft/color.png','favicon/favicon-192x192.png'],
 ['providers/chatgpt-icon.png','vendor/vendor-app-icon-512x512.png'],
 ['providers/google-oauth-icon.png','vendor/google-oauth-app-logo-120x120.png'],
 ['android/res/drawable-nodpi/u7_icon_art.png','avatars/capital-ai-maskable-512x512.png']
]){
 const a=registeredAsset(source);putBrand(base+dest,a.bytes,a.source);
}
putBrand(base+'providers/microsoft/outline.png',outlinePng(),{geometry:'brandIdentityGeometry',draft:true});
putBrand(base+'android/res/values/u7_icon_background.xml','<resources><color name="u7_icon_background">'+UNIVERSE_VIEW_BRANDING.canvas+'</color></resources>\n');
putBrand(base+'android/res/drawable/u7_icon_foreground.xml','<inset xmlns:android="http://schemas.android.com/apk/res/android" android:drawable="@drawable/u7_icon_art" android:inset="18dp"/>\n');
putBrand(base+'android/res/mipmap-anydpi-v26/u7_launcher.xml','<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/u7_icon_background"/><foreground android:drawable="@drawable/u7_icon_foreground"/></adaptive-icon>\n');
putBrand(base+'profiles/identity-ring.svg',brandIdentitySvg(),{geometry:'brandIdentityGeometry',draft:true});
const ring=brandIdentityGeometry().map(p=>'<circle cx="'+(1020+p.x*1.2)+'" cy="'+(35+p.y*1.2)+'" r="4" fill="'+p.color+'"/>').join('');
const product='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675"><title>CAPITAL-AI Universe 7 Produktvorlage – Entwurf</title><rect width="1200" height="675" fill="'+UNIVERSE_VIEW_BRANDING.canvas+'"/><image x="48" y="48" width="240" height="135" href="data:image/jpeg;base64,'+master.toString('base64')+'"/>'+ring+'<text x="48" y="320" fill="#F8FAFC" font-family="sans-serif" font-size="48">PRODUKTTITEL</text><text x="48" y="385" fill="'+templates.exports.tokenJson.gold+'" font-family="sans-serif" font-size="28">CAPITAL-AI · UNIVERSE 7</text><text x="48" y="620" fill="#F8FAFC" font-family="sans-serif" font-size="22">ENTWURF · Rechteprüfung erforderlich</text></svg>\n';
putBrand(base+'product/product-cover.svg',product,{path:brandManifest.source.repositoryPath,sha256:brandManifest.source.sha256,rightsRef:brandManifest.source.rightsReference});
putBrand(base+'BRAND-OS-REVIEW.json',json({schema:'CAPITAL_AI_UNIVERSE_BRAND_OS@1',sourceSha,files:brandFiles.slice(),nativeValidation:'NOT_PROVEN',publicationAllowed:false,providerCalls:0,commercialAllowed:false,driveUpload:'NOT_PERFORMED'}));
const docPath='docs/branding/UNIVERSE-BRAND-OS-20261128.md';
putBrand(docPath,read(docPath));
const brandRights={schema:'CAPITAL_AI_BRAND_OS_RIGHTS_EVIDENCE@1',sourceSha,brandFiles,masterSha256:brandManifest.source.sha256,licenseRef:brandManifest.source.rightsReference,publicationAllowed:false,commercialAllowed:false,providerApproval:'NOT_PROVEN'};
put('licenses','brand-os/BRAND-OS-RIGHTS.json',json(brandRights));

const evidence={schema:'CAPITAL_AI_BRANDING_DRIVE_EXPORT@1',sourceSha,publicationAuthority:false,driveUpload:'NOT_PERFORMED',design:UNIVERSE_VIEW_BRANDING,assetRecords:records,brandOsFiles:brandFiles,licenseDocuments:[...manifests,...licenseDocs].map(path=>({path,sha256:sha(read(path)),bytes:read(path).length})),route:{branding:'PRODUCT_BRANDING',licenses:'LEGAL_LICENSES'},rightsBoundary:'Private archive; original license terms and preview holds unchanged; no sale or publication approval.'};
for(const kind of ['branding','licenses'])put(kind,'ARCHIVE-MANIFEST.json',Buffer.from(JSON.stringify(evidence,null,2)+'\n'));
console.log(JSON.stringify({sourceSha,uniqueBadges:paths.length,aliasFiles:5,licenseDocuments:evidence.licenseDocuments.length,driveUpload:'NOT_PERFORMED'}));
