import {qualityState} from '../shared/workshop-quality.mjs';
import {productionParts} from '../shared/production-board.mjs';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkFinishPlan} from './check-finish-plan.mjs';
import {dashboard} from './acceptance-dashboard.mjs';
import {createSandbox} from './demo-seed.mjs';
import {validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const docs=new URL('../docs/',import.meta.url);
const sum=(list,field)=>list.reduce((n,r)=>n+r[field],0);

export async function evidence({manifest:m,dataDir}){
  const [checklist,roadmap,scope]=await Promise.all(['FINISH_CHECKLIST.md','ROADMAP.md','release-scope.json']
    .map(name=>readFile(new URL(name,docs),'utf8')));
  const {accepted,total,acceptancePercent,milestone,stages}=dashboard(checkFinishPlan(checklist,roadmap),JSON.parse(scope));
  const checks=[];
  async function check(name,run){
    try{checks.push({name,pass:!!await run()});}catch{checks.push({name,pass:false});}
  }
  const load=async path=>JSON.parse(await readFile(join(dataDir,path),'utf8'));
  const {cases}=m.business,lines=m.lifecycle.lines,items=m.commercial.items,s=m.commercial.summary;
  const ids=new Set(cases.filter(c=>c.decision==='accepted').map(c=>c.job));
  await check('Seed file checksums',async()=>{
    for(const [path,digest] of Object.entries(m.files)){
      if(hash(await readFile(join(dataDir,path)))!==digest)return false;
    }
    return Object.keys(m.files).length>0;
  });
  await check('Enquiries and order identities',()=>cases.length===m.count&&new Set(cases.map(c=>c.job)).size===m.count&&
    ids.size===s.orders&&[lines.map(l=>l.id),items.map(i=>i.jobId)].every(keys=>
      keys.length===ids.size&&new Set(keys).size===ids.size&&keys.every(k=>ids.has(k))));
  await check('Reservations and backlog',async()=>{
    const {reservations}=validateWorkshopSchedule(await load('workshop-schedule.json'));
    return reservations.every(r=>ids.has(r.jobId))&&lines.every(l=>{
      const booked=reservations.filter(r=>r.jobId===l.id).reduce((n,r)=>n+r.endMinute-r.startMinute,0);
      return booked+l.unfilled===l.required;
    });
  });
  await check('Interrupted and restored minutes',()=>m.recovery.rows.every(r=>
    r.recovered>=0&&r.recovered<=r.lost&&r.unfilled===r.remainingMinutes+r.lost-r.recovered)&&
    ['lost','recovered'].every(k=>sum(m.recovery.rows,k)===m.recovery.totals[k]));
  await check('Quality before delivery',async()=>{
    for(const l of lines){
      const rev=(await load('jobs/'+l.id+'.json')).revisions.at(-1);
      const completed=rev.fulfilment.status==='completed';
      if(completed!==!!l.arrival||completed!==(l.unfilled===0))return false;
      if(completed&&(!qualityState(rev,productionParts(rev.manifest)).complete||!(l.passed<l.arrival)||rev.quality.at(-1).action!=='pass'||
        Date.parse(rev.quality.at(-1).at)!==l.passed*60000))return false;
    }
    return lines.filter(l=>l.arrival).length===m.business.delivered;
  });
  await check('Invoices and receipts',async()=>{
    const {orders}=await load('sales-orders.json');
    return orders.length===items.length&&new Set(orders.map(o=>o.id)).size===orders.length&&orders.every(o=>{
      const i=items.find(r=>r.orderId===o.id),l=lines.find(r=>r.id===o.jobId);
      return i.jobId===o.jobId&&i.gross===o.total&&o.paid===i.paid&&sum(o.payments,'amount')===o.paid&&
        i.balance+i.paid===i.gross&&o.payments.slice(1).every(p=>Date.parse(p.at)>=l.arrival*60000);
    })&&['paid','gross','balance'].every(k=>sum(items,k)===s[k]);
  });
  return {version:1,synthetic:true,seed:m.seed,count:m.count,revision:process.env.GITHUB_SHA||null,
    snapshot:hash(JSON.stringify(m)),checks,passed:checks.every(c=>c.pass),
    acceptance:{accepted,total,acceptancePercent,milestone,stages}};
}

export function evidencePage(report){
  const {checks,acceptance:a}=report;
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const cards=[['Simulation checks',checks.filter(c=>c.pass).length,checks.length],
    ['Formal acceptance',a.accepted,a.total],['Release milestone',a.milestone.accepted,a.milestone.total]];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Validation and evidence</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1060px,94%);margin:24px auto}
header,article{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white;overflow-wrap:anywhere}
a{color:#aff7dc}h1{margin:8px 0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.25rem}progress{width:100%;accent-color:#147365}.pass{color:#146a53}.fail{color:#a03916}
#open:checked~section .accepted{display:none}p{margin:6px 0}
</style><main><header>SYNTHETIC · ${esc(report.seed)} · ${report.count} enquiries<h1>Validation and evidence</h1>
<p>Initial snapshot only. Simulation results cannot approve release stages.</p>
<p>Revision · ${esc(report.revision||'Local run')}</p><p>Snapshot SHA-256 · ${report.snapshot}</p>
<a download="validation.json" href="data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(report,null,2))}">Download JSON report</a></header>
<section>${cards.map(([name,n,total])=>`<article>${name}<b>${n} / ${total} · ${+(100*n/total).toFixed(1)}%</b>
<progress aria-label="${name}" max="${total}" value="${n}"></progress></article>`).join('')}</section>
<h2>Simulation checks</h2><section>${checks.map(c=>`<article class="${c.pass?'pass':'fail'}">${c.pass?'Pass':'Failed'} · ${esc(c.name)}</article>`).join('')}</section>
<h2>Acceptance stages</h2><input id="open" type="checkbox" checked> <label for="open">Show outstanding stages only</label>
<section id="stages">${a.stages.map(r=>`<article class="${r.status}"><b>${r.id} · ${esc(r.name)}</b>
<p>${r.status==='accepted'?'Accepted':r.waiting.length?'Waiting for '+r.waiting.join(', '):'Evidence needed'}</p>
${r.next?'<p>'+esc(r.next)+'</p>':''}</article>`).join('')}</section></main></html>`;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const demo=await createSandbox({scenario:'business',count:50});
  try{
    const report=await evidence(demo);
    await mkdir('test-results',{recursive:true});
    await writeFile('test-results/validation.json',JSON.stringify(report,null,2));
    await writeFile('test-results/validation.html',evidencePage(report));
    console.log(report.checks);
    if(!report.passed)process.exitCode=1;
  }finally{await rm(demo.root,{recursive:true,force:true});}
}
