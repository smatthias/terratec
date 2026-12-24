import {dashboard,board,html} from './acceptance-dashboard.mjs';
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
  const data=dashboard(plan,JSON.parse(await readFile(new URL('release-scope.json',root),'utf8')));
  const args=process.argv.slice(2);
  if(args.length>1)throw Error('Choose a single format');
  switch(args[0]){
    case undefined: console.log(JSON.stringify(plan,null,2));break;
    case '--board': console.log(board(data));break;
    case '--dashboard': console.log(JSON.stringify(data,null,2));break;
    case '--html': console.log(html(data));break;
    case '--scope':
      console.log(JSON.stringify({decisions:data.decisions,pending:data.pending},null,2));
      if(data.pending.length)process.exitCode=1;
      break;
    default: throw Error('Expected --board, --dashboard, --html or --scope');
  }
}
