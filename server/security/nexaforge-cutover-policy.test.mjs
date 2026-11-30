import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluatePreparedCutover as evaluate} from './nexaforge-cutover-policy.mjs';
const cutover = {pr:1043,merged:true,repository:'SvenKulessa/Capital-AI',mergeSha:'a'.repeat(40),verifiedOnMain:true};
const owner = {origin:'OWNER_RUNTIME',gameLinked:false,independentlyAuthorized:true};
test('before cutover no authority change',()=>assert.equal(evaluate({cutover:{...cutover,merged:false},principal:owner}).decision,'NO_AUTHORITY_CHANGE'));
test('wrong PR or repo or missing proof does not activate',()=>{for(const c of [{...cutover,pr:1044},{...cutover,repository:'other/repo'},{...cutover,verifiedOnMain:false},{...cutover,mergeSha:'bad'}]) assert.equal(evaluate({cutover:c}).state,'PREPARED');});
test('game and unknown identities denied after cutover',()=>{for(const principal of [undefined,{}, {origin:'GAME',independentlyAuthorized:true},{...owner,gameLinked:true},{...owner,independentlyAuthorized:false}]) assert.equal(evaluate({cutover,principal}).decision,'DENY');});
test('owner still requires existing IAM',()=>assert.equal(evaluate({cutover,principal:owner}).decision,'REQUIRE_EXISTING_IAM'));
