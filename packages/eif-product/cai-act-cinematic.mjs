import { validateMediaProjectV2 } from '../../src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts';
import { planCinematicMedia } from '../../src/platform/SocialMediaEngine/Adapters/CinematicMediaPipeline.ts';
import audioRegistry from '../../docs/product/vie-audio-registry.json' with { type: 'json' };
// Local synthetic planning only. No provider, filesystem, network or execution.
export const ENGINE_TOPICS = Object.freeze({GIE:Object.freeze(['seo','marketing-automation','analytics']),VIE:Object.freeze(['3d-rendering','video-editing','text-to-speech','speech-recognition']),SPE:Object.freeze(['social-media','video-editing','oauth']),CINEMATIC:Object.freeze(['opentimelineio','ffmpeg','storyboard'])});
export const CAMERAS=Object.freeze(['wide','medium','close-up','pan','dolly']);
export const TRANSITIONS=Object.freeze(['cut','fade','crossfade','wipe']);
export function defaultScenes(){return ['Einstieg','Kontext','Produktnutzen','Abschluss'].map(title=>({title,camera:'medium',transition:'cut'}));}
export function planStoryboard({format='9:16',seconds=30,scenes=defaultScenes()}={}) {
  const dimensions={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080]};
  if (!Object.hasOwn(dimensions,format)||![15,30,60,120].includes(seconds)) throw Error('CINEMATIC_INVALID_INPUT');
  let durationFrames=seconds*24;
  const [width,height]=dimensions[format];
  if(!Array.isArray(scenes)||scenes.length<1||scenes.length>12||scenes.some(s=>!s||typeof s.title!=='string'||!s.title.trim()||s.title.length>200||!CAMERAS.includes(s.camera)||!TRANSITIONS.includes(s.transition)||Object.keys(s).some(k=>!['title','camera','transition','durationFrames'].includes(k)))) throw Error('CINEMATIC_INVALID_SCENES');
  const custom=scenes.some(s=>Object.hasOwn(s,'durationFrames'));
  if(custom){if(scenes.some(s=>!Number.isSafeInteger(s.durationFrames)||s.durationFrames<24||s.durationFrames>2880))throw Error('CINEMATIC_INVALID_DURATION');durationFrames=scenes.reduce((sum,s)=>sum+s.durationFrames,0);if(durationFrames>2880)throw Error('CINEMATIC_DURATION_LIMIT');}
  let cursor=0;
  const layers=scenes.map((s,i)=>{const start=cursor,end=custom?start+s.durationFrames:Math.floor(durationFrames*(i+1)/scenes.length);cursor=end;return {id:'scene-'+i,kind:'scene',title:s.title.trim(),body:'Lokale Vorschau',enabled:true,metadata:{camera:s.camera},range:{startFrame:start,durationFrames:end-start}};});
  const transitions=layers.slice(0,-1).map((l,i)=>({id:'transition-'+i,type:scenes[i].transition,fromLayerId:l.id,toLayerId:layers[i+1].id,durationFrames:scenes[i].transition==='cut'?0:Math.min(12,l.range.durationFrames,layers[i+1].range.durationFrames)}));
  const project = {schemaVersion:'2.0.0',projectId:'cai-act-preview',slug:'cai-act-preview',title:'ACTION INTELLIGENCE CENTER',timebase:{numerator:24,denominator:1},canvas:{width,height,aspectRatio:format},durationFrames,tracks:[{id:'storyboard',kind:'video',enabled:true,layers}],assets:[],transitions,renderRecipe:{templateId:'cinematic-preview',templateVersion:'1.0.0',rendererProfile:'metadata-only',brandTokenSource:'public/branding/asset-pack/meta/social-render-tokens.json',brandTextMode:'deterministic',networkPolicy:'offline',publishReady:false},source:{type:'manual',reference:'synthetic-preview'},disclosure:{requireAtProjectEdges:false}};
  if (!validateMediaProjectV2(project).ok) throw Error('CINEMATIC_INVALID_PROJECT');
  planCinematicMedia(project,'opentimelineio');
  return project;
}
export function radarPreview() {return Object.entries(ENGINE_TOPICS).map(([engine,topics])=>({engine,topics,state:'NOT_SCANNED',installAllowed:false,activationAllowed:false,commercialRights:'NOT_PROVEN'}));}

export function audioPreview() {
  if (audioRegistry.productionActivation !== false || audioRegistry.publicationAllowed !== false) throw Error('AUDIO_REGISTRY_POLICY_MISMATCH');
  return audioRegistry.candidates.map(c=>({id:c.id,task:c.task,state:'HOLD',executionEnabled:false,installed:false}));
}
