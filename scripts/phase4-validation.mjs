import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {generateDemo,options} from './demo-seed.mjs';
import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';
import {scenarioComparison} from '../shared/scenario-comparison.mjs';
import {costStress} from '../shared/cost-stress.mjs';
import {inventoryAt,dateAfter} from '../shared/inventory-plan.mjs';
import {checkFinishPlan} from './check-finish-plan.mjs';
import {dashboard} from './acceptance-dashboard.mjs';

const scenarios=['fleet','fill','optimize','nesting','maintenance','inventory','delivery','margins','pricing','comparison','stress'];
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export async function collectPhase4({seed='workshop-01',count=50}={}){
  const scenes={};
  for(const scenario of scenarios)scenes[scenario]=await generateDemo({seed,count,scenario});
  return scenes;
}

export function checkPhase4(scenes){
  const checks=[];
  const check=(name,run)=>{
    try{checks.push({name,pass:!!run()});}
    catch(error){checks.push({name,pass:false,error:error.message});}
  };
  const base=scenes.fleet,ids=new Set(base.manifest.fleet.rows.map(r=>r.jobId));
  const sameIds=(rows,key='id')=>rows.length===ids.size&&new Set(rows.map(r=>r[key])).size===ids.size&&rows.every(r=>ids.has(r[key]));
  check('Source data preservation',()=>ids.size===base.manifest.count&&scenarios.every(key=>{
    const scene=scenes[key];
    return scene.manifest.seed===base.manifest.seed&&scene.manifest.count===ids.size&&scene.files.size===base.files.size&&
      [...base.files].every(([path,bytes])=>['fill','optimize'].includes(key)&&path==='workshop-schedule.json'||scene.files.get(path)===bytes);
  })&&['pricing','comparison','stress'].every(key=>equal(scenes[key].manifest.margins,scenes.margins.manifest.margins)));
  check('Production optimization reconciles booked minutes',()=>{
    const fixed=scenes.fill.manifest.optimization,flex=scenes.optimize.manifest.optimization;
    return sameIds(fixed.rows,'jobId')&&sameIds(flex.rows,'jobId')&&equal(flex.fixed,fixed.totals)&&
      flex.sites.every(site=>site.minutes>=fixed.sites.find(s=>s.site===site.site).minutes)&&
      ['fill','optimize'].every(key=>{
        const reservations=JSON.parse(scenes[key].files.get('workshop-schedule.json')).reservations;
        return scenes[key].manifest.optimization.rows.every(r=>
          sum(reservations.filter(s=>s.jobId===r.jobId).map(s=>({minutes:s.endMinute-s.startMinute})),'minutes')+r.remainingMinutes===r.requiredMinutes);
      });
  });
  check('Material nesting preserves every panel',()=>{
    const source=[];
    for(const id of ids){
      const job=JSON.parse(base.files.get('jobs/'+id+'.json'));
      for(const b of job.revisions.at(-1).manifest.batches)
        for(const p of b.layout.sheets.flatMap(s=>s.panels))source.push(id+'/'+b.number+'/'+p.id);
    }
    return ['standard','locked'].every(key=>{
      const plan=scenes.nesting.manifest.nesting[key],panels=plan.rows.flatMap(r=>r.chosen.flat());
      return panels.length===source.length&&new Set(panels.map(p=>p.id)).size===source.length&&
        source.every(id=>panels.some(p=>p.id===id))&&plan.rows.every(r=>r.chosen.length<=r.baseline.length)&&
        plan.totals.savedCents===sum(plan.rows,'savedCents');
    });
  });
  check('Maintenance forecast reconciles machine use and fees',()=>{
    const m=scenes.maintenance.manifest.maintenance;
    const slots=JSON.parse(base.files.get('workshop-schedule.json')).reservations;
    return m.rows.length===base.manifest.fleet.fleet.filter(r=>r.kind==='machine').length&&
      m.totals.booked===slots.reduce((n,s)=>n+s.endMinute-s.startMinute,0)&&
      m.rows.every(r=>r.postRisk>=0&&r.postRisk<=r.risk&&r.risk<=1)&&
      m.totals.visits===m.rows.filter(r=>r.visit).length&&
      m.totals.netCents===m.totals.beforeCents-m.totals.afterCents-m.totals.visitCents;
  });
  check('Inventory balances reconcile throughout replay',()=>{
    const d=scenes.inventory.manifest.inventory;
    return ['none','cheapest','timely'].every(policy=>[0,1,2,3,4,5,6,7,8].every(day=>{
      const {rows,totals}=inventoryAt(d.plans,dateAfter(d.start,day),policy);
      return rows.length>0&&rows.every(r=>r.opening+r.received===r.issued+r.stock&&
        r.stock>=0&&r.backlog>=0&&r.value===r.stock*r.unitCents)&&totals.stock===sum(rows,'stock');
    }));
  });
  check('Delivery respects capacity and quality release',()=>['small','large'].every(key=>{
    const plan=scenes.delivery.manifest.delivery[key],assigned=plan.trips.flatMap(t=>t.jobs);
    return sameIds(plan.rows)&&new Set(assigned).size===assigned.length&&assigned.length===plan.totals.scheduled&&
      plan.totals.scheduled+plan.totals.unassigned===ids.size&&sum(plan.trips,'cents')===plan.totals.cents&&
      plan.trips.every(t=>t.load<=t.capacity&&t.jobs.every(id=>{
        const r=plan.rows.find(r=>r.id===id);
        return r&&r.site===t.site&&r.ready!==null&&r.departure===t.departure&&r.arrival===t.arrival&&r.departure>=r.ready;
      })&&t.load===sum(t.jobs.map(id=>plan.rows.find(r=>r.id===id)),'load'));
  }));
  check('Allocated freight reconciles to every trip',()=>['small','large'].every(key=>{
    const d=scenes.delivery.manifest.delivery[key],m=scenes.margins.manifest.margins[key];
    return sameIds(m.rows)&&m.totals.freightCents===d.totals.cents&&m.totals.covered+m.totals.pending===ids.size&&
      m.totals.marginCents===m.totals.quoteMarginCents-m.totals.freightCents&&
      d.trips.every(t=>sum(m.rows.filter(r=>t.jobs.includes(r.id)),'freightCents')===t.cents)&&
      m.rows.every(r=>(r.freightCents===null)===(d.rows.find(j=>j.id===r.id).arrival===null));
  }));
  check('Suggested quotes meet margin targets after discount',()=>['small','large'].every(key=>{
    const p=pricingSensitivity(scenes.pricing.manifest.margins[key],{targetBps:2500,discountBps:1000});
    return sameIds(p.rows)&&p.totals.covered+p.totals.pending===ids.size&&p.rows.every(r=>r.freightCents===null?
      r.suggestedListCents===null:r.suggestedListCents>=r.listCents&&
      BigInt(r.suggestedMarginCents)*10000n>=BigInt(r.suggestedNetCents)*2500n);
  }));
  check('Comparison totals use identical common jobs',()=>{
    const report=scenarioComparison(scenes.comparison.manifest.margins);
    const expected=scenes.margins.manifest.margins.small.rows.filter(r=>r.freightCents!==null&&
      scenes.margins.manifest.margins.large.rows.find(j=>j.id===r.id).freightCents!==null).map(r=>r.id);
    return report.jobs===ids.size&&equal(report.commonIds,expected)&&report.scenarios.length===4&&
      report.scenarios.every(s=>equal(s.rows.map(r=>r.id),expected)&&s.totals.jobs===expected.length&&
        s.totals.currentMarginCents===sum(s.rows,'currentMarginCents'));
  });
  check('Stress loss reconciles to production and freight increases',()=>['small','large'].every(key=>{
    const r=costStress(scenes.stress.manifest.margins[key]),t=r.totals;
    return sameIds(r.rows)&&t.covered+t.pending===ids.size&&
      t.lossCents===t.productionIncreaseCents+t.freightIncreaseCents&&t.lossCents===t.baselineMarginCents-t.stressedMarginCents&&
      t.lossCents===r.rows.reduce((n,row)=>n+(row.lossCents??0),0)&&r.rows.every(row=>
        row.freightCents===null?row.stressedMarginCents===null:row.stressedMarginCents<=row.baselineMarginCents);
  }));
  return checks;
}

export async function phase4Report(scenes){
  const docs=new URL('../docs/',import.meta.url);
  const [checklist,roadmap,scope]=await Promise.all(['FINISH_CHECKLIST.md','ROADMAP.md','release-scope.json']
    .map(name=>readFile(new URL(name,docs),'utf8')));
  const a=dashboard(checkFinishPlan(checklist,roadmap),JSON.parse(scope));
  const checks=checkPhase4(scenes),m=scenes.fleet.manifest;
  return {version:1,synthetic:true,phase:'IV',seed:m.seed,count:m.count,revision:process.env.GITHUB_SHA||null,
    snapshots:Object.fromEntries(scenarios.map(key=>[key,createHash('sha256').update(JSON.stringify(scenes[key].manifest)).digest('hex')])),
    checks,passed:checks.every(c=>c.pass),acceptance:{accepted:a.accepted,total:a.total,percent:a.acceptancePercent,stages:a.stages}};
}

export function phase4Page(report){
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const a=report.acceptance;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Phase IV validation</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1100px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:inherit}article,section{background:white;margin:14px 0;padding:16px;border-radius:12px}
table{width:100%;border-collapse:collapse}td,th{padding:9px;text-align:left;border-bottom:1px solid #dce5e2}.fail{border-left:5px solid #ae421c}[hidden]{display:none}
code{overflow-wrap:anywhere}button{font:inherit;padding:6px}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Baseline fleet</a> · <a href="/">Workspace</a>
<h1>Phase IV validation</h1><p>${report.checks.filter(c=>c.pass).length}/${report.checks.length} consistency checks passed · ${report.passed?'Passed':'Failed'}</p>
<p>Release acceptance: ${a.accepted}/${a.total} · ${a.percent}%</p></header>
<p>Seed <code>${escape(report.seed)}</code> · ${report.count} jobs per scenario · Revision ${escape(report.revision??'not recorded')}.
This snapshot compares independently generated scenarios, not edits made after launch. The workspace holds the baseline fleet.</p>
<p>These are synthetic consistency checks, not physical CNC evidence, provider runs, workshop pilot results or release approval.
The report does not promote release stages or replace the full regression suite and browser checks.</p>
<p><a href="/phase4.json" download="terratec-phase4-validation.json">Download JSON report</a> ·
<code>npm run check:phase4 -- --seed ${escape(report.seed)} --count ${report.count}</code></p>
<label><input id="failed" type="checkbox"> Only failed checks</label>
<section id="checks">${report.checks.map(c=>'<article data-pass="'+c.pass+'" class="'+(c.pass?'':'fail')+'"><strong>'+escape(c.name)+'</strong> · '+(c.pass?'Passed':'Failed')+(c.error?'<p>'+escape(c.error)+'</p>':'')+'</article>').join('')}</section>
<h2>Formal release stages</h2><section><table><thead><tr><th>Stage</th><th>Name</th><th>Acceptance</th></tr></thead><tbody>${a.stages.map(s=>'<tr><td>'+escape(s.id)+'</td><td>'+escape(s.name)+'</td><td>'+escape(s.status)+'</td></tr>').join('')}</tbody></table></section>
<details><summary>Scenario snapshot identifiers</summary>${Object.entries(report.snapshots).map(([key,digest])=>'<p>'+escape(key)+' · <code>'+escape(digest)+'</code></p>').join('')}</details>
</main><script>document.getElementById('failed').onchange=function(){for(const item of document.querySelectorAll('#checks article'))item.hidden=this.checked&&item.dataset.pass==='true';};</script></html>`;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const config=options(process.argv.slice(2));
  if(config.scenario!==undefined)throw Error('Use --seed and --count only');
  const report=await phase4Report(await collectPhase4(config));
  console.log(JSON.stringify(report,null,2));
  if(!report.passed)process.exitCode=1;
}
