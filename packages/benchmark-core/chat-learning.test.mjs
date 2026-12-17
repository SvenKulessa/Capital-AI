import test from 'node:test';
import assert from 'node:assert/strict';
import {learningCadence,createVocabularyFlashcard} from './chat-learning.mjs';
test('cadence preserves 3/5/7 and all coincident outputs without inventing a counter',()=>{
 for(const [n,due] of [[0,[]],[3,['VOCABULARY']],[5,['PR_OVERVIEW']],[7,['ARCHITECTURE']],[15,['VOCABULARY','PR_OVERVIEW']],[21,['VOCABULARY','ARCHITECTURE']],[35,['PR_OVERVIEW','ARCHITECTURE']],[105,['VOCABULARY','PR_OVERVIEW','ARCHITECTURE']]])assert.deepEqual(learningCadence(n).due,due);
 for(const n of [null,undefined,-1,1.5,'3'])assert.equal(learningCadence(n).status,'NOT_PROVEN');
});
const fixture={id:'fixture',term:'Test term',sourceStatus:'CANDIDATE',sourceRef:null,question:'Question?',options:['A','B','C','D'].map((id,i)=>({id,text:'Option '+i})),correct:'B',explanation:'Explanation',practice:'Practice'};
test('exactly four distinct choices and feedback after selection',()=>{
 const f=createVocabularyFlashcard(fixture);assert.equal(f.card.options.length,4);assert.equal(Object.hasOwn(f.card,'correct'),false);assert.equal(f.evaluate('B').correct,true);assert.equal(f.evaluate('A').correct,false);assert.equal(f.evaluate('D').correctOption,'B');assert.equal(f.evaluate('C').practice,'Practice');assert.equal(f.evaluate('B').authorityGranted,false);assert.throws(()=>f.evaluate('E'),/ANSWER/);
 for(const invalid of [{...fixture,options:fixture.options.slice(0,3)},{...fixture,options:[...fixture.options,{id:'E',text:'Fifth'}]},{...fixture,options:fixture.options.map(o=>({...o,text:'Same'}))},{...fixture,correct:['A','B']},{...fixture,correct:'E'},{...fixture,sourceStatus:'VERIFIED'}])assert.throws(()=>createVocabularyFlashcard(invalid),/FLASHCARD_/);
});
