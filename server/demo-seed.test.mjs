import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {generateDemo,createSandbox,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

test('seeded workspaces repeat byte for byte and growth preserves the original sample',async()=>{
  const a=await generateDemo(),b=await generateDemo(),c=await generateDemo({count:50});
  assert.deepEqual(a,b);
  assert.equal(c.manifest.links.length,50);
  for(const [name,bytes] of a.files){
    assert.equal(c.files.get(name),bytes);
    assert.equal(a.manifest.files[name],createHash('sha256').update(bytes).digest('hex'));
  }
  const other=await generateDemo({seed:'alternate'});
  assert.notEqual(a.manifest.links[0].job,other.manifest.links[0].job);
  assert.equal(new Set(c.manifest.links.map(r=>r.job)).size,50);
});
test('limits and CLI reject malformed counts, ambiguous flags and output overrides',async()=>{
  for(const count of [0,51,2.1,'12'])await assert.rejects(generateDemo({count}));
  for(const seed of ['','../live',null,'_'.repeat(49)])await assert.rejects(generateDemo({seed}));
  for(const args of [['--out','data'],['--seed'],['--count','2.1'],['--seed','a','--seed','b']])
    assert.throws(()=>options(args));
  assert.deepEqual(options(['--count','4','--seed','bench']),{seed:'bench',count:4});
});
test('fresh sample folders have matching file inventories and never reuse a workspace',async t=>{
  const a=await createSandbox({count:1});
  t.after(()=>rm(a.root,{recursive:true,force:true}));
  const b=await createSandbox({count:1});
  t.after(()=>rm(b.root,{recursive:true,force:true}));
  assert.notEqual(a.root,b.root);
  assert.deepEqual(a.counts,{projects:1,customers:1,jobs:1,timelines:0});
  assert.deepEqual(JSON.parse(await readFile(join(a.root,'synthetic.json'),'utf8')),b.manifest);
  for(const [name,hash] of Object.entries(a.manifest.files)){
    assert.equal(createHash('sha256').update(await readFile(join(a.dataDir,name))).digest('hex'),hash);
  }
});
test('demo API links customers, projects, jobs and quotes without changing live storage or static assets',async t=>{
  const temp=await mkdtemp(join(tmpdir(),'tt-demo-test-'));
  const original=process.env.TERRATEC_DATA_DIR;
  t.after(async()=>{
    if(original===undefined)delete process.env.TERRATEC_DATA_DIR;
    else process.env.TERRATEC_DATA_DIR=original;
    await rm(temp,{recursive:true,force:true});
  });
  process.env.TERRATEC_DATA_DIR=tmpdir();
  await assert.rejects(createSandbox({count:1}),/overlaps/);
  const live=join(temp,'live'),web=join(temp,'web');
  await mkdir(live);await mkdir(web);
  await writeFile(join(live,'sentinel'),'private');
  process.env.TERRATEC_DATA_DIR=live;
  const page='<title>Workspace</title><body>test</body>';
  await writeFile(join(web,'index.html'),page);
  const demo=await launchDemo({},web);
  t.after(demo.close);
  const get=async path=>{
    const response=await fetch(demo.url+'/api/'+path);
    assert.equal(response.status,200);return response.json();
  };
  assert.match(demo.url,/^http:\/\/127\.0\.0\.1:/);
  assert.match(await (await fetch(demo.url)).text(),/SYNTHETIC DEMO/);
  const [customers,projects,jobs,sales,report]=await Promise.all(
    ['customers','projects','jobs','sales','management?day='+demo.manifest.day].map(get));
  assert.equal(customers.length,12);assert.equal(projects.length,12);assert.equal(jobs.length,12);
  for(const link of demo.manifest.links){
    const customer=customers.find(c=>c.id===link.customer);
    assert.match(customer.email,/@example\.invalid$/);
    const job=await get('jobs/'+link.job);
    assert.equal(jobs.find(j=>j.id===job.id).workflowState,link.state);
    assert.deepEqual((await get('projects/'+link.project)).project,job.revisions[0].manifest.source);
    if(link.quote)assert.equal(sales.find(q=>q.quoteId===link.quote).customerId,customer.id);
  }
  assert.equal(report.rows.length,12);
  assert.ok(report.reviews&&report.sent&&report.overdue);
  assert.ok(report.loads.some(l=>l.overbooked));
  assert.equal(report.finance[0].orders,0);
  assert.deepEqual(await readdir(live),['sentinel']);
  assert.equal(await readFile(join(live,'sentinel'),'utf8'),'private');
  assert.equal((await fetch(demo.url+'/sentinel')).status,404);
  assert.equal(await readFile(join(web,'index.html'),'utf8'),page);
  await demo.close();
  await assert.rejects(readdir(demo.root),{code:'ENOENT'});
});
