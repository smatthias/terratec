import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet} from './cabinet-generator.mjs';
import {compareCabinets,approveCabinet,readAdvice} from './cabinet-advisor.mjs';
import {reviewCabinet} from '../scripts/review-cabinet.mjs';

const compare=(recipe,goal='balanced')=>compareCabinets(recipe,goal,generateCabinet);
test('ranking is deterministic, respects the priority and leaves the original intact',()=>{
  const r=cabinetRecipe(), report=compare(r);
  assert.deepEqual(report,compare(r));
  assert.equal(report.rows.length,6);
  assert.equal(report.rows[0].recipe.pitch,0);
  assert.equal(report.rows[0].delta.operations,-4);
  assert.equal(compare(r,'cost').rows[0].delta.cents,-94);
  assert.deepEqual(r,cabinetRecipe());
  assert.throws(()=>compare(r,'constructor'),/priority/);
});
test('infeasible alternatives are excluded with reasons and invalid originals fail',()=>{
  const r=cabinetRecipe();
  r.width=450;
  const report=compare(r);
  assert.ok(report.rejected.length>=2);
  assert.ok(report.rejected.every(x=>x.reason));
  r.width=1;
  assert.throws(()=>compare(r));
});
test('profiled options retain their drawing-only restriction',()=>{
  const r=cabinetRecipe();
  r.bays[0].corner={kind:'fillet',size:10};
  assert.ok(compare(r).rows.every(x=>!x.cam));
});
test('approval regenerates the selected draft and rejects stale or edited options',()=>{
  const r=cabinetRecipe(),report=compare(r),best=report.rows[0];
  const approve=id=>approveCabinet(r,report,id,generateCabinet);
  assert.deepEqual(approve(best.id),best.recipe);
  assert.equal(r.pitch,96);
  assert.throws(()=>approve(0),/current alternative/);
  best.recipe.pitch=128;
  assert.throws(()=>approve(best.id),/current alternative/);
  r.width++;
  assert.throws(()=>approve(best.id),/changed/);
});
test('provider receives only summaries and review import is scoped to the comparison',async()=>{
  const r=cabinetRecipe();
  r.name='Private client';
  let body;
  const review=choice=>reviewCabinet(r,'balanced',{apiKey:'private-token',model:'test',fetchImpl:async(url,opt)=>{
    body=opt.body;
    return new Response(JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',
      content:[{type:'output_text',text:JSON.stringify(choice)}]}]}));
  }});
  const choice={id:0,reason:'Keep existing fittings'};
  const text=JSON.stringify(await review(choice));
  assert.doesNotMatch(body,/Private client|private-token|recipe|rates/);
  assert.equal(JSON.parse(body).store,false);
  assert.deepEqual(readAdvice(compare(r),text),choice);
  assert.throws(()=>readAdvice(compare(r,'stock'),text),/match/);
  assert.throws(()=>readAdvice(compare(cabinetRecipe()),text),/match/);
  await assert.rejects(review({...choice,id:888}),/Invalid/);
  await assert.rejects(review({...choice,recipe:r}),/Invalid/);
  await assert.rejects(review({...choice,reason:''}),/Invalid/);
});
