// Original first-party square VIE profile asset. Fixed brand tokens, local rendering only.
import { BRAND_COLORS } from '../../../../shared/hub-branding.mjs';
import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-wasm';
import { ensureResvgWasmInitialized } from './ResvgWasmRuntime.mjs';
const HOME='https://capital-ai.online/agent-race';
const animals=['fox','owl','wolf','cheetah','turtle','raven','dolphin'];
let resources;
export async function renderRaceProfileAvatar(profile){
 const name=profile?.name,animal=profile?.animal;
 if(typeof name!=='string'||name!==name.normalize('NFKC').trim()||! /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,39}$/u.test(name)||!animals.includes(animal))throw Error('RACE_PROFILE_AVATAR_INVALID');
 resources??=Promise.all([ensureResvgWasmInitialized(),readFile(new URL('../../../../public/fonts/PlusJakartaSans-Regular.ttf',import.meta.url)),readFile(new URL('../../../../public/branding/asset-pack/meta/social-render-tokens.json',import.meta.url),'utf8')]).then(([,font,raw])=>{
  const tokens=JSON.parse(raw);if(tokens.schemaVersion!=='CAPITAL_AI_SOCIAL_RENDER_TOKENS@1'||tokens.publishReady!==false)throw Error('RACE_PROFILE_TOKENS_INVALID');
  const palette=Object.keys(BRAND_COLORS).map(n=>tokens.color?.universe?.[n]?.$value);
  if(palette.some((c,i)=>c!==Object.values(BRAND_COLORS)[i]))throw Error('RACE_PROFILE_CANONICAL_PALETTE_MISMATCH');
  if(palette.some(c=>!/^#[a-fA-F0-9]{6}$/.test(c)))throw Error('RACE_PROFILE_PALETTE_INVALID');
  return {font,palette};
 });
 const {font,palette}=await resources,accent=palette[animals.indexOf(animal)],fontName='Plus Jakarta Sans';
 function text(y,size,value,width=760,fill='#F5F8FF'){
  const probe=new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="8192" height="256"><text y="100" font-family="'+fontName+'" font-size="'+size+'">'+value+'</text></svg>',{font:{fontBuffers:[font],defaultFontFamily:fontName}});
  try{const bounds=probe.innerBBox();try{const fitted=bounds?.width?Math.min(size,size*width/(bounds.width+4)):size;if(fitted<20)throw Error('RACE_PROFILE_TEXT_TOO_WIDE');return '<text x="540" y="'+y+'" font-size="'+fitted.toFixed(2)+'" fill="'+fill+'" text-anchor="middle">'+value+'</text>'}finally{bounds?.free()}}finally{probe.free()}
 }
 const arcs=palette.map((c,i)=>'<circle cx="540" cy="540" r="468" fill="none" stroke="'+c+'" stroke-width="10" stroke-linecap="round" pathLength="700" stroke-dasharray="86 614" transform="rotate('+(i*360/7-90)+' 540 540)"/>').join('');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" font-family="'+fontName+'" role="img"><title>'+name+' · #Agentrunner</title><desc>Original Universe-7 Profilavatar; '+HOME+'</desc><defs><radialGradient id="bg"><stop stop-color="#1B2C48"/><stop offset="1" stop-color="#050B18"/></radialGradient></defs><rect width="1080" height="1080" fill="url(#bg)"/><circle cx="540" cy="540" r="485" fill="none" stroke="#344860" stroke-width="2"/>'+arcs+'<circle cx="540" cy="420" r="182" fill="#081229" stroke="'+accent+'" stroke-width="7"/><path d="M420 360 470 292 540 324 610 292 660 360 650 503 540 552 430 503Z" fill="#13243D" stroke="'+accent+'" stroke-width="6" stroke-linejoin="round"/><path d="M464 405 516 424 464 444Z M616 405 564 424 616 444Z" fill="'+accent+'"/><circle cx="540" cy="480" r="14" fill="'+accent+'"/>'+text(205,42,'CAPITAL-AI · UNIVERSE 7',650,'#BECDE0')+text(660,72,name,660)+text(720,39,'#Agentrunner',600,accent)+text(790,32,'capital-ai.online/agent-race',630,'#D9E3F1')+'</svg>';
 const engine=new Resvg(svg,{font:{fontBuffers:[font],defaultFontFamily:fontName}});
 const image=engine.render();try{return {svg,png:Buffer.from(image.asPng()),width:1080,height:1080,homepage:HOME,altText:name+' · #Agentrunner · '+HOME,publicationAllowed:false}}finally{image.free();engine.free()}
}
