import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {headState,stateAt,validateTimeline} from '../shared/timeline.mjs';
import {validateProject} from '../shared/project.mjs';
import {customerKey} from '../shared/sales.mjs';

const config={scenario:'portfolio'};
test('portfolio is opt-in and repeatable, including incomplete customer groups',async()=>{
  assert.deepEqual(options(['--scenario','portfolio']),config);
  await assert.rejects(generateDemo({scenario:'unknown'}),/scenario|portfolio/);
  const basic=await generateDemo({count:1});
  assert.equal(basic.manifest.portfolios,undefined);
  assert.deepEqual(basic,await generateDemo({count:1,scenario:'basic'}));
  const short=await generateDemo({...config,count:5});
  const large=await generateDemo({...config,count:50});
  assert.deepEqual(short,await generateDemo({...config,count:5}));
  assert.deepEqual(short.manifest.portfolios.map(p=>p.projects.length),[3,2]);
  assert.equal(large.manifest.portfolios.length,17);
  for(const [name,bytes] of short.files)assert.equal(bytes,large.files.get(name));
  assert.deepEqual(short.manifest.links,large.manifest.links.slice(0,5));
  assert.equal(new Set(large.manifest.links.map(x=>x.project)).size,50);
  assert.equal(large.manifest.links.filter(x=>x.quote!==null).length,46);
});
test('all generated histories replay to the saved layout and the same job manifest',async()=>{
  const {manifest,files}=await generateDemo({...config,seed:'trial-2'});
  const read=name=>JSON.parse(files.get(name+'.json'));
  for(const link of manifest.links){
    const project=read('projects/'+link.project),job=read('jobs/'+link.job);
    const history=validateTimeline(read('projects/'+link.project+'.timeline'),validateProject);
    assert.deepEqual(history.entries.map(v=>v.seq),[1,2,3]);
    assert.deepEqual(headState(history),project.project);
    assert.deepEqual(project.project,job.revisions[0].manifest.source);
    assert.equal(stateAt(history,1).room.furniture.length,0);
    assert.ok(stateAt(history,2).room.furniture.length>0);
    assert.notDeepEqual(stateAt(history,2),project.project);
    assert.equal(history.entries.at(-1).at,project.updatedAt);
    assert.ok(project.updatedAt<job.createdAt);
    assert.equal(project.project.room.furniture.length===0,link.state==='blocked');
  }
});
test('workspace APIs and portfolio page agree on customer grouping, decisions and amounts',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-portfolio-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  const get=async path=>{
    const response=await fetch(demo.url+'/api/'+path);
    assert.equal(response.status,200);
    return response.json();
  };
  const page=await (await fetch(demo.url+'/portfolio.html')).text();
  assert.match(await (await fetch(demo.url)).text(),/href="\/portfolio.html"/);
  assert.match(page,/SYNTHETIC DEMO/);
  const customers=await get('customers'),sales=await get('sales'),report=await get('management?day=2026-12-23');
  assert.equal(customers.length,4);assert.equal(sales.length,11);
  assert.equal(new Set(sales.map(customerKey)).size,4);
  assert.equal(report.finance[0].orders,0);
  assert.equal(report.finance[0].accepted,8);
  assert.deepEqual(new Set(demo.manifest.portfolios.map(p=>p.segment)),new Set(['Residential','Commercial']));
  for(const account of demo.manifest.portfolios){
    assert.ok(page.includes(account.name));
    assert.ok(customers.find(c=>c.id===account.id).notes.includes(account.segment));
    const quotes=sales.filter(q=>q.customerId===account.id);
    assert.equal(quotes.length,account.quotes);
    const accepted=quotes.filter(q=>q.status==='accepted');
    assert.equal(accepted.length,account.accepted);
    assert.equal(accepted.reduce((n,q)=>n+q.totalCents,0),account.acceptedCents);
    assert.equal(account.projects.length,3);
    let at='';
    for(const entry of account.projects){
      assert.ok(entry.at>at);at=entry.at;
      const history=await get('projects/'+entry.project+'/timeline');
      assert.ok(headState(history).room.furniture.every(item=>item.material===account.material));
      if(entry.quote){
        const quote=quotes.find(q=>q.jobId===entry.job);
        assert.equal(quote.quoteId,entry.quote);
        assert.equal(quote.status,entry.decision);
      }
    }
  }
});
