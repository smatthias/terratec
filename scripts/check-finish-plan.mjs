import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// Package acceptance is separate from the inherited, frozen roadmap estimates.
// Derive the counter from the numbered rows so summaries cannot silently drift.
export function checkFinishPlan(checklist,roadmap){
  const rows=[...checklist.matchAll(/^\| (R\d{2}) \| ([^|]+) \|/gm)].map(([,id,title])=>({id,status:title.trim().startsWith('Accepted —')?'accepted':title.trim().startsWith('In progress —')?'in-progress':'open'}));
  const expected=Array.from({length:18},(_,i)=>'R'+String(i+1).padStart(2,'0'));
  assert.deepEqual(rows.map(r=>r.id),expected,'Finish checklist needs R01–R18 exactly once, in order');
  const accepted=rows.filter(r=>r.status==='accepted').length,remaining=rows.length-accepted;
  for(const [name,text] of [['FINISH_CHECKLIST.md',checklist],['ROADMAP.md',roadmap]]){
    const summary=text.match(/18 work packages total[;,] (\d+)\/18 accepted[;,] (\d+) remain(?:ing)?/);
    assert.ok(summary,`${name} needs an explicit finish-plan counter`);
    assert.equal(Number(summary[1]),accepted,`${name} accepted count differs from package rows`);
    assert.equal(Number(summary[2]),remaining,`${name} remaining count differs from package rows`);
  }
  return {total:rows.length,accepted,remaining,acceptancePercent:Number((accepted/rows.length*100).toFixed(1)),packages:rows};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const root=new URL('../docs/',import.meta.url);
  const [checklist,roadmap]=await Promise.all(['FINISH_CHECKLIST.md','ROADMAP.md'].map(f=>readFile(new URL(f,root),'utf8')));
  const plan=checkFinishPlan(checklist,roadmap);
  if(process.argv.includes('--board')){
    const icons={accepted:'🟩','in-progress':'🟨',open:'⬜'};
    const labels=new Map([...checklist.matchAll(/^\| (R\d{2}) \| ([^|]+) \|/gm)]
      .map(([,id,title])=>[id,title.trim().replace(/^(Accepted|In progress) — /,'')]));
    console.log(plan.accepted+'/'+plan.total+' accepted ('+plan.acceptancePercent+'%)');
    console.log(plan.packages.map(row=>icons[row.status]).join(''));
    console.log('🟩 Accepted   🟨 In progress   ⬜ Open');
    for(const row of plan.packages)console.log(icons[row.status],row.id,labels.get(row.id));
  }else console.log(JSON.stringify(plan,null,2));
}
