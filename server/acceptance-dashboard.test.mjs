import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {board,dashboard,html} from '../scripts/acceptance-dashboard.mjs';
import {checkFinishPlan} from '../scripts/check-finish-plan.mjs';

const doc=name=>readFile(new URL('../docs/'+name,import.meta.url),'utf8');
const plan=checkFinishPlan(await doc('FINISH_CHECKLIST.md'),await doc('ROADMAP.md'));
const scope=JSON.parse(await doc('release-scope.json'));
const run=(...args)=>spawnSync(process.execPath,['scripts/check-finish-plan.mjs',...args],{encoding:'utf8'});

test('default CLI stays compatible and all 18 stages agree across views',()=>{
  assert.deepEqual(JSON.parse(run().stdout),plan);
  const data=JSON.parse(run('--dashboard').stdout);
  assert.deepEqual(data,dashboard(plan,scope));
  assert.equal(run('--board').stdout.trim(),board(data));
  assert.equal(run('--html').stdout.trim(),html(data));
  assert.equal(data.stages.length,18);
  for(const row of plan.packages)assert.ok(html(data).includes('id="'+row.id+'"'));
  assert.equal(run('--scope').status,data.pending.length?1:0);
});
test('choosing all scope targets never grants acceptance',()=>{
  const draft=structuredClone(plan);
  draft.packages[0].status='in-progress';
  const complete={...scope,interchange:'DXF',machine:'Workshop asset',pilotOwner:'Team'};
  const data=dashboard(draft,complete);
  assert.deepEqual(data.pending,[]);
  assert.equal(data.stages[0].status,'in-progress');
  draft.packages[0].status='accepted';
  assert.throws(()=>dashboard(draft,{...complete,machine:null}),/unresolved/);
  assert.throws(()=>dashboard(draft,{...complete,pilotOwner:'pending'}),/Use null/);
  assert.throws(()=>dashboard(draft,{...complete,unexpected:true}),/fields/);
  assert.ok(!html(dashboard(draft,{...complete,pilotOwner:'<script>alert(1)</script>'})).includes('<script>alert'));
});
test('workshop dependencies change only with acceptance and invalid downstream closure fails',()=>{
  const draft=structuredClone(plan);
  const stage=id=>draft.packages.find(r=>r.id===id);
  for(const id of ['R08','R15','R16','R17','R18'])stage(id).status='open';
  const waiting=()=>dashboard(draft,scope).stages.find(r=>r.id==='R16').waiting;
  assert.deepEqual(waiting(),['R08','R15']);
  stage('R08').status='accepted';
  assert.deepEqual(waiting(),['R15']);
  stage('R16').status='accepted';
  assert.throws(waiting,/prerequisites/);
  stage('R15').status='accepted';
  assert.deepEqual(waiting(),[]);
});

test('snapshot filters and stage links switch views offline',async()=>{
  const {runInNewContext}=await import('node:vm');
  const page=html(dashboard(plan,scope));
  const buttons=['remaining','engineering','all','release'].map(filter=>({dataset:{filter},setAttribute(){}}));
  const cards=[...page.matchAll(/<article id="(R\d+)" class="([^"]+)">([\s\S]*?)<\/article>/g)]
    .map(([,id,status,body])=>({id,classList:{contains:s=>s===status},querySelector:()=>body.includes('class="work"')}));
  const link={};
  const document={querySelectorAll:key=>({button:buttons,article:cards,'nav a':[link]})[key]};
  runInNewContext(page.match(/<script>([\s\S]+)<\/script>/)[1],{document});
  const visible=()=>cards.filter(card=>!card.hidden).map(card=>card.id);
  buttons[0].onclick();
  assert.equal(visible().length,plan.remaining);
  buttons[1].onclick();
  assert.deepEqual(visible(),['R01','R02','R03','R07','R08','R09','R15','R16','R17']);
  buttons[3].onclick();
  assert.deepEqual(visible(),['R08','R09','R15','R16','R17','R18']);
  link.onclick();
  assert.equal(visible().length,18);
});

test('Release keeps its six stages as evidence is accepted',()=>{
  const draft=structuredClone(plan);
  const ids=['R08','R09','R15','R16','R17','R18'];
  for(const row of draft.packages)row.status=ids.includes(row.id)?'open':'accepted';
  for(let i=0;i<=ids.length;i++){
    draft.accepted=12+i;
    draft.acceptancePercent=Number((100*draft.accepted/18).toFixed(1));
    const data=dashboard(draft,scope);
    assert.deepEqual(data.milestone,{name:'Release',ids,accepted:i,total:6,percent:Number((100*i/6).toFixed(1))});
    assert.equal(data.total,18);
    assert.ok(board(data).includes('Release milestone · '+i+'/6'));
    assert.ok(html(data).includes('Release milestone · '+i+'/6'));
    if(i<ids.length)draft.packages.find(r=>r.id===ids[i]).status='accepted';
  }
});
