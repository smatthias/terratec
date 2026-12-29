import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {workshopNesting} from '../shared/workshop-nesting.mjs';

const config=options(['--scenario','nesting','--count','50']);
const {manifest:{nesting:n,links},files}=await generateDemo(config);
const jobs=links.map(l=>JSON.parse(files.get('jobs/'+l.job+'.json')));

test('joint cutting and reusable rectangles leave the original fleet untouched',async()=>{
  assert.deepEqual(files,(await generateDemo({scenario:'fleet',count:50})).files);
  assert.deepEqual(workshopNesting(jobs),n.standard);
  assert.equal(n.standard.totals.before,283);
  assert.equal(n.standard.totals.after,234);
  assert.equal(n.standard.totals.reused,11);
  assert.equal(n.standard.totals.savedCents,390400);
  assert.ok(n.standard.rows.some(r=>r.method==='Joint nesting'));
});

test('each panel keeps its site, identity, size, kerf and grain across sheets',()=>{
  const source=new Map();
  for(const job of jobs){
    const rev=job.revisions[0];
    for(const b of rev.manifest.batches)for(const p of b.layout.sheets.flatMap(s=>s.panels))
      source.set(job.id+'/'+b.number+'/'+p.id,{site:rev.fulfilment.workshop,material:b.material,
        dims:p.rotated?[p.height,p.width]:[p.width,p.height]});
  }
  for(const plan of [n.standard,n.locked]){
    const seen=new Set();
    for(const r of plan.rows){
      const {stockTrimMm:t,stockLengthMm:w,stockWidthMm:h,stockKerfMm:k}=r.stock;
      assert.equal(r.chosen.length,Math.min(r.baseline.length,r.rolling,r.pooled));
      assert.equal(r.savedCents,(r.baseline.length-r.chosen.length)*r.price);
      for(const sheet of r.chosen)for(const [i,p] of sheet.entries()){
        assert.ok(!seen.has(p.id));seen.add(p.id);
        assert.deepEqual(source.get(p.id),{site:r.site,material:r.material,dims:p.rotated?[p.height,p.width]:[p.width,p.height]});
        if(plan===n.locked)assert.equal(p.rotated,false);
        assert.ok(p.x>=t&&p.y>=t&&p.x+p.width<=w-t+1e-6&&p.y+p.height<=h-t+1e-6);
        for(const q of sheet.slice(i+1))assert.ok(p.x+p.width+k<=q.x+1e-6||q.x+q.width+k<=p.x+1e-6||
          p.y+p.height+k<=q.y+1e-6||q.y+q.height+k<=p.y+1e-6);
      }
    }
    assert.equal(seen.size,source.size);
    assert.equal(plan.totals.beforeUnused-plan.totals.afterUnused,plan.rows.reduce((a,r)=>
      a+(r.baseline.length-r.chosen.length)*r.stock.stockLengthMm*r.stock.stockWidthMm,0));
  }
});

test('duplicate jobs, incomplete blanks and unpriced stock cannot claim savings',()=>{
  const j=structuredClone(jobs[0]);
  assert.throws(()=>workshopNesting([j,j]),/Duplicate/);
  j.revisions[0].manifest.batches[0].panelCount++;
  assert.throws(()=>workshopNesting([j]),/Incomplete/);
  j.revisions[0].quotes[0].costing.lines=[];
  assert.throws(()=>workshopNesting([j]),/price/);
});

test('demo links the material comparison and serves both scenarios',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-nesting-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({...config,count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/nesting.html/);
  assert.match(await (await fetch(demo.url+'/nesting.html')).text(),/Lock grain/);
});
