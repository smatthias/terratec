import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {lifecycleAt} from '../scripts/demo-lifecycle.mjs';

const config=options(['--scenario','lifecycle','--count','50']);
const {manifest:{lifecycle:plan},files}=await generateDemo(config);
const row=(job,t)=>lifecycleAt(plan,t).rows.find(r=>r.id===job.id);

test('replay is deterministic and reversible within the simulation window',async()=>{
  assert.deepEqual((await generateDemo(config)).manifest.lifecycle,plan);
  const initial=lifecycleAt(plan,plan.start);
  assert.ok(initial.rows.every(r=>r.state==='Queued'));
  assert.deepEqual(initial.materials,{});
  const end=lifecycleAt(plan,plan.end);
  assert.deepEqual(end.totals,{sheets:243,defects:8,repaired:8,passed:37,delivered:37,late:12,overdue:13,backlog:13});
  assert.deepEqual(end.materials,{birch:131,white:73,oak:39});
  assert.deepEqual(lifecycleAt(plan,plan.start),initial);
  for(const t of [plan.start-1,plan.end+1,NaN])assert.throws(()=>lifecycleAt(plan,t),/outside replay/);
});

test('setup and gaps between booked shifts do not consume sheets',()=>{
  const j=plan.lines.find(j=>j.slots.length>1&&j.slots[0].end-j.slots[0].start>31);
  const [a,b]=j.slots;
  assert.equal(row(j,a.start+30).consumed,0);
  assert.equal(row(j,a.start+31).consumed,1);
  assert.equal(row(j,a.end).state,'Between shifts');
  assert.equal(row(j,a.end).consumed,row(j,b.start).consumed);
  assert.equal(row(j,b.start).elapsed,a.end-a.start);
});

test('partial and missing reservations never trigger inspection or delivery',()=>{
  const pending=plan.lines.filter(j=>j.unfilled);
  assert.ok(pending.some(j=>j.slots.length)&&pending.some(j=>!j.slots.length));
  for(const j of pending){
    const r=row(j,plan.end);
    assert.equal(r.state,'Awaiting capacity');
    assert.equal(r.elapsed+j.unfilled,j.required);
    assert.equal(j.arrival,undefined);
    const rev=JSON.parse(files.get('jobs/'+j.id+'.json')).revisions.at(-1);
    assert.equal(rev.fulfilment.status,j.slots.length?'in-production':'assigned');
    assert.equal(rev.quality?.length??0,0);
  }
});

test('one bench per workshop holds rejected parts through repair and reinspection',()=>{
  const benches=new Map();
  for(const j of plan.lines.filter(j=>!j.unfilled).sort((a,b)=>a.inspect-b.inspect)){
    assert.ok(j.inspect>=j.finish&&j.inspect>=(benches.get(j.site)??0));
    benches.set(j.site,j.passed);
    const rev=JSON.parse(files.get('jobs/'+j.id+'.json')).revisions.at(-1);
    assert.equal(rev.quality.filter(e=>e.action==='pass').length,j.components);
    assert.equal(Date.parse(rev.fulfilment.events.at(-1).at)/60000,j.passed);
    if(j.reject){
      assert.deepEqual(rev.quality.filter(e=>e.index===0).map(e=>e.action),['reject','repair','pass']);
      assert.equal(row(j,j.reject).state,'Rework');
      assert.equal(row(j,j.repair).state,'Reinspection');
      assert.equal(row(j,j.passed-1).state,'Reinspection');
    }
    assert.equal(row(j,j.passed).state,'In transit');
    assert.equal(row(j,j.arrival).state,'Delivered');
  }
});

test('temporary demo links the clock to the final saved job records',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-clock-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'lifecycle'},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/href="\/lifecycle.html"/);
  const html=await (await fetch(demo.url+'/lifecycle.html')).text();
  assert.match(html,/SYNTHETIC DEMO/);
  const j=demo.manifest.lifecycle.lines.find(j=>j.reject);
  const saved=await (await fetch(demo.url+'/api/jobs/'+j.id)).json();
  assert.equal(saved.revisions.at(-1).fulfilment.status,'completed');
});
