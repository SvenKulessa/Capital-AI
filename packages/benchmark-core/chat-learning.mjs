// Pure learning projection. The existing authenticated host supplies the
// deduplicated completed-run count. This module is not a counter or a store.
export function learningCadence(completedRuns) {
 if(!Number.isSafeInteger(completedRuns)||completedRuns<0)return Object.freeze({status:'NOT_PROVEN',due:[]});
 const due=[];if(completedRuns>0){if(completedRuns%3===0)due.push('VOCABULARY');if(completedRuns%5===0)due.push('PR_OVERVIEW');if(completedRuns%7===0)due.push('ARCHITECTURE');}
 return Object.freeze({status:'PROJECTED',due:Object.freeze(due)});
}
const ids=['A','B','C','D'];
const text=(x,max)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
export function createVocabularyFlashcard({id,term,sourceStatus,sourceRef,question,options,correct,explanation,practice}={}){
 if(!text(id,128)||!text(term,160)||!['VERIFIED','CANDIDATE'].includes(sourceStatus)||!(sourceStatus==='VERIFIED'?text(sourceRef,1024):sourceRef===null||text(sourceRef,1024))||!text(question,1000)||!text(explanation,2000)||!text(practice,2000))throw Error('FLASHCARD_METADATA');
 if(!Array.isArray(options)||options.length!==4||!options.every((o,i)=>o&&Object.keys(o).sort().join(',')==='id,text'&&o.id===ids[i]&&text(o.text,1000))||new Set(options.map(o=>o.text.normalize('NFKC').toLowerCase().replace(/\s+/g,' '))).size!==4||!ids.includes(correct))throw Error('FLASHCARD_OPTIONS');
 // Source authenticity is a host responsibility. This projection does not verify it.
 const card=Object.freeze({id,term,sourceStatus,sourceRef,question,options:Object.freeze(options.map(o=>Object.freeze({id:o.id,text:o.text}))),authorityGranted:false});
 return Object.freeze({card,evaluate(answer){if(!ids.includes(answer))throw Error('FLASHCARD_ANSWER');return Object.freeze({id,answer,correct:answer===correct,correctOption:correct,explanation,practice,authorityGranted:false});}});
}
