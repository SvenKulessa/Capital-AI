// Server-only single-owner/customer evidence boundary. No host or IAM mutation.
import {createPublicKey,randomBytes,verify} from 'node:crypto';
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const version=v=>typeof v==='string'&&/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(v);
const empty=()=>Object.freeze({schema:'CAI_ACT_UPDATE_HISTORY@1',state:'NOT_PROVEN',rows:Object.freeze([]),readOnly:true,authorityGranted:false});
export function receiptSigningBytes(challenge,p){
 return Buffer.from(JSON.stringify(['CAI_ACT_PROFILE_HOST_RECEIPT@1','SvenKulessa/Capital-AI',challenge.nonce,challenge.expiresAt,p.profileId,p.kind,p.pluginId,p.connectionDigest,p.sourceSha,p.artifactDigest,p.catalogDigest,p.version,p.observedAt]),'utf8');
}
export function createProfileHostReader({readPin,readHost,now=Date.now}={}){
 // Both adapters must be independently authorized server-side. No default provider or caller key.
 return async function read(principal){
  try{
   if(!id(principal?.profileId)||!['OWNER','CUSTOMER'].includes(principal.kind)||typeof readPin!=='function'||typeof readHost!=='function')return empty();
   const pin=await readPin(principal);
   if(!pin||pin.profileId!==principal.profileId||pin.kind!==principal.kind||pin.pluginId!=='cai-act'||!hex(pin.connectionDigest,64)||!hex(pin.sourceSha,40)||!hex(pin.artifactDigest,64)||!hex(pin.catalogDigest,64)||!version(pin.version)||pin.releaseAdmitted!==true)return empty();
   const key=createPublicKey({key:Buffer.from(pin.publicKeySpki,'base64url'),format:'der',type:'spki'});
   if(key.asymmetricKeyType!=='ed25519'||key.export({format:'der',type:'spki'}).toString('base64url')!==pin.publicKeySpki)return empty();
   const issued=now(),challenge=Object.freeze({nonce:randomBytes(32).toString('hex'),expiresAt:issued+30000});
   const p=await readHost(principal,challenge);
   const end=now();
   if(!p||end<issued||end>challenge.expiresAt||p.nonce!==challenge.nonce||!Number.isSafeInteger(p.observedAt)||p.observedAt<issued||p.observedAt>end)return empty();
   for(const k of ['profileId','kind','pluginId','connectionDigest','sourceSha','artifactDigest','catalogDigest','version'])if(p[k]!==pin[k])return empty();
   if(typeof p.signature!=='string'||!(/^[A-Za-z0-9_-]{86}$/).test(p.signature)||!verify(null,receiptSigningBytes(challenge,p),key,Buffer.from(p.signature,'base64url')))return empty();
   return Object.freeze({...empty(),state:'READ_ONLY',rows:Object.freeze([Object.freeze({receiptId:challenge.nonce,sourceSha:p.sourceSha,artifactDigest:p.artifactDigest,version:p.version,observedAt:p.observedAt,state:'OBSERVED'})])});
  }catch{return empty();}
 };
}
// Reuses authenticated profile and live paid-tier checks; never accepts a requested profile ID.
// Paid platform tier is not evidence of a separate CAI-ACT SKU entitlement.
export async function customerPrincipal(auth,req,res){
 try{
 const u=await auth?.verify?.(req,res);
 if(!id(u?.userId)||u.emailVerified!==true||!await auth?.authorizeIamRole?.(req,res,'user'))return null;
 const tier=await auth?.resolvePaidTier?.(req,res);
 if(!['starter','pro','enterprise'].includes(tier))return null;
 const again=await auth.verify(req,res);
 if(again?.userId!==u.userId||again.emailVerified!==true)return null;
 return Object.freeze({profileId:u.userId,kind:'CUSTOMER',tier});
 }catch{return null;}
}
// Trusted composition only. No default purchase authority exists in production.
export async function readProductEntitlement(principal,readLicense,now=Date.now){
 try{
 if(principal?.kind!=='CUSTOMER'||!id(principal.profileId)||typeof readLicense!=='function')return 'NOT_PROVEN';
 const x=await readLicense(principal.profileId);
 const t=now();
 if(!x||x.profileId!==principal.profileId||x.product!=='CAI-ACT'||x.status!=='active'||x.providerVerified!==true||!Number.isSafeInteger(x.observedAt)||!Number.isSafeInteger(x.expiresAt)||!Number.isSafeInteger(t)||x.observedAt>t||t-x.observedAt>60000||x.expiresAt<=t)return 'NOT_PROVEN';
 return 'VERIFIED';
 }catch{return 'NOT_PROVEN';}
}
export async function customerAnalytics(auth,req,res,{readLicense,readPin,readHost,now=Date.now}={}){
 const p=await customerPrincipal(auth,req,res);
 if(!p)return null;
 const productEntitlement=await readProductEntitlement(p,readLicense,now);
 let updateHistory=empty();
 if(productEntitlement==='VERIFIED')updateHistory=await createProfileHostReader({readPin,readHost,now})(p);
 const again=await customerPrincipal(auth,req,res);
 if(!again||again.profileId!==p.profileId||again.tier!==p.tier)return null;
 if(productEntitlement==='VERIFIED'&&await readProductEntitlement(again,readLicense,now)!=='VERIFIED')return null;
 return Object.freeze({schema:'CAI_ACT_CUSTOMER_ANALYTICS@1',private:true,readOnly:true,authorityGranted:false,profileId:p.profileId,platformTier:p.tier,productEntitlement,updateHistory});
}
