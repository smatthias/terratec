import test from 'node:test';
import assert from 'node:assert/strict';
import {createTimeline,appendVersion} from './timeline.mjs';
import {reviewPair,mergeReview,reviewText,localStatus} from './revision-review.mjs';

const a={name:'Shop',room:{height:3,furniture:[{id:'a',name:'Shelf'}]}};
const b={...a,room:{height:4,furniture:[{id:'b',name:'Bench'}]}};
const first=createTimeline(a,{at:0});
const second=appendVersion(first,a,b,{at:5000});
const pair=await reviewPair(second,1);
const entry={author:'Lee',note:'Check shelf',action:'Request changes',key:'furniture:a',at:new Date(1).toISOString()};
const approval={...entry,action:'Approve',note:'',key:''};
test('review compares net changes and earlier pairs remain available',async()=>{
  assert.deepEqual(pair.changes.map(c=>c.action).sort(),['added','changed','removed']);
  const third=appendVersion(second,b,a,{at:10000});
  assert.deepEqual(await reviewPair(third,1,2),pair);
  assert.deepEqual((await reviewPair(third,1)).changes,[]);
  await assert.rejects(reviewPair(third,2,1));
  await assert.rejects(reviewPair(third,1,4));
});
test('same sequence and timestamp with a different design cannot inherit feedback',async()=>{
  const edited=appendVersion(first,a,{...b,name:'Other'},{at:5000});
  const changed=await reviewPair(edited,1);
  assert.throws(()=>mergeReview(changed,[],reviewText(pair,[approval])),/version pair/);
});
test('later local decisions supersede only that reviewer and comments do not vote',()=>{
  const rows=[entry,{...approval,author:'Sam'},{...entry,action:'Comment'}];
  assert.equal(localStatus(rows),'Changes requested');
  assert.equal(localStatus([...rows,approval]),'Approved locally');
  assert.equal(localStatus([approval,entry]),'Changes requested');
});
test('import is idempotent and advisory even when the file claims local approval',()=>{
  const text=reviewText(pair,[{...approval,external:false}]);
  const rows=mergeReview(pair,[],text);
  assert.equal(localStatus(rows),'Pending');
  assert.deepEqual(mergeReview(pair,rows,text),rows);
  const local=mergeReview(pair,rows,reviewText(pair,[entry]),false);
  assert.equal(localStatus(local),'Changes requested');
  assert.deepEqual(mergeReview(pair,[],reviewText(pair,local),false),local);
});
test('invalid targets, oversized notes, malformed decisions and partial imports are rejected',()=>{
  const rows=[];
  for(const bad of [{key:'missing'},{author:' '},{note:'x'.repeat(601)},{action:'Approve'},{at:'bad'},{action:'Release'}])
    assert.throws(()=>mergeReview(pair,rows,reviewText(pair,[approval,{...entry,...bad}])));
  assert.deepEqual(rows,[]);
  assert.throws(()=>mergeReview(pair,rows,reviewText(pair,Array(201).fill(entry))));
  assert.throws(()=>mergeReview(pair,rows,'x'.repeat(524289)));
});
