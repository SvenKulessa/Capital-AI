import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluatePreparedCutover as evaluate} from './nexaforge-cutover-policy.mjs';
// Synthetic fixtures only; neither a GitHub receipt nor live IAM evidence.
const sha = 'a'.repeat(40);
const cutover = {pr:1066,merged:true,repository:'SvenKulessa/Capital-AI',baseRef:'main',mergeSha:sha,verifiedOnMain:true,verifiedMergeSha:sha};
const owner = {origin:'OWNER_RUNTIME',gameLinked:false,independentlyAuthorized:true};
const prepared = {state:'PREPARED',decision:'NO_AUTHORITY_CHANGE'};
test('before cutover no authority change',()=>assert.deepEqual(evaluate({cutover:{...cutover,merged:false},principal:owner}),prepared));
test('absent receipt is not a cutover',()=>assert.deepEqual(evaluate({principal:owner}),prepared));
test('legacy and unrelated PRs cannot activate the successor',()=>{for(const pr of [1043,1044,1045,1065,'1066',undefined]) assert.deepEqual(evaluate({cutover:{...cutover,pr},principal:owner}),prepared);});
test('wrong repository or target branch cannot activate',()=>{for(const c of [{...cutover,repository:'other/repo'},{...cutover,baseRef:'feature'},{...cutover,baseRef:undefined}]) assert.deepEqual(evaluate({cutover:c,principal:owner}),prepared);});
test('missing or malformed merge proof cannot activate',()=>{for(const c of [{...cutover,verifiedOnMain:false},{...cutover,verifiedOnMain:'true'},{...cutover,verifiedOnMain:undefined},{...cutover,mergeSha:'bad'},{...cutover,mergeSha:[sha]},{...cutover,mergeSha:'0'.repeat(40),verifiedMergeSha:'0'.repeat(40)},{...cutover,merged:'true'}]) assert.deepEqual(evaluate({cutover:c,principal:owner}),prepared);});
test('ancestry proof must bind the same merge SHA',()=>{for(const verifiedMergeSha of [undefined,'b'.repeat(40),[sha]]) assert.deepEqual(evaluate({cutover:{...cutover,verifiedMergeSha},principal:owner}),prepared);});
test('game and unknown identities denied after cutover',()=>{for(const principal of [undefined,{}, {origin:'GAME',independentlyAuthorized:true},{...owner,gameLinked:true},{...owner,independentlyAuthorized:false},{...owner,gameLinked:undefined},{...owner,independentlyAuthorized:'true'}]) assert.deepEqual(evaluate({cutover,principal}),{state:'CUTOVER',decision:'DENY'});});
test('owner still requires existing IAM; no access grant',()=>assert.deepEqual(evaluate({cutover,principal:owner}),{state:'CUTOVER',decision:'REQUIRE_EXISTING_IAM'}));
