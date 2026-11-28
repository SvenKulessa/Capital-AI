// #Agentrunner — local simulation, never an identity authority.
const spec=(id,label,protocol,scopes,docs,checks)=>Object.freeze({id,label,protocol,scopes:Object.freeze(scopes),docs,checks:Object.freeze(checks),status:'MOCK_ONLY'});
export const PROVIDERS=Object.freeze([
 spec('telegram','Telegram','OIDC + PKCE',['openid'],'https://core.telegram.org/bots/telegram-login',['issuer','audience','signature','nonce','state','PKCE']),
 spec('metamask','MetaMask','SIWE / EIP-4361',[],'https://docs.metamask.io/metamask-connect/evm/guides/sign-data/siwe/',['domain','uri','chain','nonce','expiry','signature']),
 spec('instagram','Instagram','Professional account OAuth',['instagram_business_basic'],'https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/',['state','exact callback','professional account','server-side token']),
 spec('youtube','YouTube / Google','Google OIDC',['openid'],'https://developers.google.com/identity/openid-connect/openid-connect',['issuer','audience','signature','nonce','state','separate YouTube consent']),
 spec('tiktok','TikTok','Login Kit Web',['user.info.basic'],'https://developers.tiktok.com/docs/en/login-kit-web',['state','exact callback','server-side secret']),
 spec('x','X','OAuth 2.0 PKCE',['users.read','tweet.read'],'https://docs.x.com/',['state','PKCE','verified subject','separate publishing grant'])
]);
export function createMockIdentityAdapters({random,now=Date.now}={}){
 if(typeof random!=='function')throw Error('MOCK_RANDOM_REQUIRED');
 const pending=new Map(),connected=new Set();
 function provider(id){if(!PROVIDERS.some(p=>p.id===id))throw Error('UNKNOWN_PROVIDER');}
 return Object.freeze({
  begin(id){provider(id);const state=random();if(typeof state!=='string'||!/^[a-f0-9]{32,128}$/.test(state))throw Error('MOCK_STATE_INVALID');pending.set(id,{state,expiresAt:now()+120000});return Object.freeze({id,state,mode:'MOCK_ONLY'});},
  finish(id,state){provider(id);const p=pending.get(id);pending.delete(id);
   if(!p||p.state!==state||now()>=p.expiresAt)throw Error('MOCK_STATE_REJECTED');
   connected.add(id);return Object.freeze({id,status:'SIMULATED',authenticated:false,providerCalls:0});},
  disconnect(id){provider(id);pending.delete(id);connected.delete(id);},
  clear(){pending.clear();connected.clear();},
  status(id){provider(id);return connected.has(id)?'SIMULATED':'DISCONNECTED';}
 });
}
export function bindLocationLifecycle({document,window,stop}){
 const hidden=()=>{if(document.visibilityState!=='visible')stop();};
 const events=[[document,'visibilitychange',hidden],[document,'freeze',stop],[window,'pagehide',stop]];
 for(const [target,name,handler] of events)target.addEventListener(name,handler);
 return ()=>{for(const [target,name,handler] of events)target.removeEventListener(name,handler);stop();};
}
