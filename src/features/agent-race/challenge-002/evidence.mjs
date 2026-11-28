// #Agentrunner — byte-based evidence, not a test attestation.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const paths=Object.freeze(['../local-location-challenge.mjs','index.html','style.css','app.mjs','providers.mjs','preview.mjs','challenge.test.mjs','blueprint.json','README.md','evidence.mjs']);
export async function buildEvidence(){
 const files=await Promise.all(paths.map(async path=>{const b=await readFile(new URL(path,import.meta.url));return {path,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};}));
 return {schema:'CAPITAL_AI_CHALLENGE_FILE_EVIDENCE@1',version:'0.1.0',releaseStatus:'NOT_RELEASED',providerCalls:0,files};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)console.log(JSON.stringify(await buildEvidence(),null,2));
