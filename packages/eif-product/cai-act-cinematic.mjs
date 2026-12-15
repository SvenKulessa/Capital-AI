import { validateMediaProjectV2 } from '../../src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts';
import { planCinematicMedia } from '../../src/platform/SocialMediaEngine/Adapters/CinematicMediaPipeline.ts';
import audioRegistry from '../../docs/product/vie-audio-registry.json' with { type: 'json' };
// Local synthetic planning only. No provider, filesystem, network or execution.
export const ENGINE_TOPICS = Object.freeze({GIE:Object.freeze(['seo','marketing-automation','analytics']),VIE:Object.freeze(['3d-rendering','video-editing','text-to-speech','speech-recognition']),SPE:Object.freeze(['social-media','video-editing','oauth']),CINEMATIC:Object.freeze(['opentimelineio','ffmpeg','storyboard'])});
export function planStoryboard({format='9:16',seconds=30}={}) {
  const dimensions={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080]};
  if (!Object.hasOwn(dimensions,format)||![15,30,60,120].includes(seconds)) throw Error('CINEMATIC_INVALID_INPUT');
  const durationFrames=seconds*24;
  const [width,height]=dimensions[format];
  const layers=['Einstieg','Kontext','Produktnutzen','Abschluss'].map((title,i)=>({id:'scene-'+i,kind:'scene',title,body:'Synthetische Vorschau',enabled:true,range:{startFrame:durationFrames*i/4,durationFrames:durationFrames/4}}));
  const project = {schemaVersion:'2.0.0',projectId:'cai-act-preview',slug:'cai-act-preview',title:'ACTION INTELLIGENCE CENTER',timebase:{numerator:24,denominator:1},canvas:{width,height,aspectRatio:format},durationFrames,tracks:[{id:'storyboard',kind:'video',enabled:true,layers}],assets:[],transitions:[],renderRecipe:{templateId:'cinematic-preview',templateVersion:'1.0.0',rendererProfile:'metadata-only',brandTokenSource:'public/branding/asset-pack/meta/social-render-tokens.json',brandTextMode:'deterministic',networkPolicy:'offline',publishReady:false},source:{type:'manual',reference:'synthetic-preview'},disclosure:{requireAtProjectEdges:false}};
  if (!validateMediaProjectV2(project).ok) throw Error('CINEMATIC_INVALID_PROJECT');
  planCinematicMedia(project,'opentimelineio');
  return project;
}
export function radarPreview() {return Object.entries(ENGINE_TOPICS).map(([engine,topics])=>({engine,topics,state:'NOT_SCANNED',installAllowed:false,activationAllowed:false,commercialRights:'NOT_PROVEN'}));}

export function audioPreview() {
  if (audioRegistry.productionActivation !== false || audioRegistry.publicationAllowed !== false) throw Error('AUDIO_REGISTRY_POLICY_MISMATCH');
  return audioRegistry.candidates.map(c=>({id:c.id,task:c.task,state:'HOLD',executionEnabled:false,installed:false}));
}
