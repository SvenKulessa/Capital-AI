import {nextLeitnerReview} from '../../../shared/vocabulary-companion/core.mjs';
console.log('package online.capitalai.vocabulary\nfun main() {');
let count=0;
for(let box=1;box<=5;box++)for(const correct of [true,false])for(const now of [0,99,100,101,1786000000000]){
  const expected=nextLeitnerReview({box,nextReviewAt:100},correct,now);
  console.log('  check(nextReview('+box+',100L,'+correct+','+now+'L) == ('+expected.box+' to '+expected.nextReviewAt+'L))');
  count++;
}
console.log('  println("PASS · '+count+' Leitner cases")\n}');
