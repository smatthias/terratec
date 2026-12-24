import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkFinishPlan} from './check-finish-plan.mjs';
import {dashboard,milestoneLabel} from './acceptance-dashboard.mjs';
import {validProjectId} from '../server/project-store.mjs';
import {salesRegister} from '../server/sales-store.mjs';
import {workshopScheduleStore} from '../server/workshop-schedule-store.mjs';
import {productionParts} from '../shared/production-board.mjs';
import {qualityState} from '../shared/workshop-quality.mjs';
import {profitability} from '../shared/order-costs.mjs';
import {exportJobBackup,validateJobBackup} from '../shared/job-backup.mjs';

export async function overview(dir){
  const start=performance.now();
  const docs=name=>readFile(new URL('../docs/'+name,import.meta.url),'utf8');
  const release=dashboard(checkFinishPlan(await docs('FINISH_CHECKLIST.md'),await docs('ROADMAP.md')),
    JSON.parse(await docs('release-scope.json')));
  const issues=[],records=[],jobs=[];
  await readdir(dir);
  const files=await readdir(join(dir,'jobs')).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
  let restored=0;
  for(const file of files.filter(f=>f.endsWith('.json')).sort()){
    const id=file.slice(0,-5);
    try{
      const record=JSON.parse(await readFile(join(dir,'jobs',file),'utf8'));
      if(!validProjectId(id)||record.id!==id)throw Error('Identity mismatch');
      const backup=JSON.parse(await exportJobBackup(record));
      const revision=(await validateJobBackup(backup)).revisions.at(-1);
      const parts=productionParts(revision.manifest);
      const q=qualityState(revision,parts);
      records.push(record);
      if(record.restoredFrom){restored++;continue;}
      const status=revision.fulfilment?.status??'unassigned';
      jobs.push({id,name:record.name,revision:revision.number,status,parts:parts.length,
        passed:q.passed,open:q.open,critical:q.critical,tracked:!!q.events.length,
        blocked:revision.manifest.validation.status==='blocked'});
    }catch{issues.push('Check job file and backup replay · '+file);}
  }
  let currencies=null,schedule=null;
  if(!issues.length){
    try{currencies=profitability(await salesRegister(dir,records)).currencies;}
    catch{issues.push('Check order ledger, source quotes and cost history');}
  }else issues.push('Sales withheld until all jobs validate');
  try{
    const {revision,reservations}=await workshopScheduleStore(dir).read();
    const ids=new Set(jobs.map(j=>j.id));
    const unmatched=[...new Set(reservations.map(r=>r.jobId).filter(id=>!ids.has(id)))];
    schedule={revision,reservations:reservations.length,unmatched};
  }catch{issues.push('Check schedule format and resource conflicts');}
  return {generated:new Date().toISOString(),release,jobs,restored,verified:records.length,
    currencies,schedule,issues,elapsedMs:Math.round(performance.now()-start)};
}

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function table(head,rows){
  const cells=(row,tag)=>'<tr>'+row.map(v=>'<'+tag+'>'+esc(v)+'</'+tag+'>').join('')+'</tr>';
  return '<div><table><thead>'+cells(head,'th')+'</thead><tbody>'+rows.map(r=>cells(r,'td')).join('')+'</tbody></table></div>';
}
export function renderOverview({generated,release,jobs,verified,restored,currencies,schedule,issues,elapsedMs}){
  const {accepted,total,acceptancePercent,stages}=release;
  const sum=key=>jobs.reduce((n,j)=>n+j[key],0);
  const amount=n=>n===null?'—':(n/100).toFixed(2);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>TerraTec · Workshop overview</title><style>
body{max-width:1100px;margin:auto;padding:4%;font:16px/1.5 system-ui;color:#172e42;background:#f4f7fa}
h1,h2{line-height:1.15}h2{margin-top:2em}div{overflow:auto}table{width:100%;border-collapse:collapse;background:white}
td,th{text-align:left;padding:.6em;border-bottom:1px solid #dfe7ef}th{background:#193952;color:white}
progress{width:100%;accent-color:#007869}strong{color:#a63617}small{color:#445a70}
@media print{div{overflow:visible}table{font-size:9pt}tr,h2{break-inside:avoid}h2{break-after:avoid}}
</style><main><small>TERRATEC · ${esc(generated)} · ${elapsedMs} ms</small>
<h1>Workshop overview</h1>
<h2>Formal acceptance · ${accepted}/${total} (${acceptancePercent}%)</h2>
<progress aria-label="Accepted stages" value="${accepted}" max="${total}"></progress>
<p>${stages.filter(s=>s.status!=='accepted'&&!s.waiting.length).map(s=>esc(s.id+' '+s.name)).join(' · ')||'No independent open stages'}</p>
<h2>Workshop checks</h2>
${issues.map(i=>'<p><strong>'+esc(i)+'</strong></p>').join('')}
<p>${verified?verified+' job backups replayed in memory · '+restored+' restored copies excluded from totals':'No verified job data'}</p>
<p>${schedule?schedule.reservations+' reservations · '+schedule.unmatched.length+' unmatched job references '+esc(schedule.unmatched.join(', ')):'Schedule unavailable'}</p>
<h2>Latest revisions · ${jobs.length} verified original jobs</h2>
<p>${sum('passed')}/${sum('parts')} parts passed · ${sum('open')} open defects · ${sum('critical')} critical</p>
${table(['Job','Rev','Production','Checks','Open','Critical'],jobs.map(j=>[j.name,j.revision,j.blocked?'Manifest blocked':j.status,j.tracked?j.passed+'/'+j.parts:'Untracked',j.open,j.critical]))}
<h2>Sales by currency</h2>
${currencies?.length?table(['Currency','Quotes','Orders','Net','Tax','Paid','Due','Costed','Profit¹'],currencies.map(g=>[g.currency,g.quotes,g.orders,...[g.net,g.tax,g.paid,g.balance].map(amount),g.recorded+'/'+g.orders,amount(g.actualProfit)]))+'<small>¹ Only orders with recorded costs contribute to profit. Payments include tax.</small>':currencies?'No sales data':'Sales unavailable'}
<h2>${milestoneLabel(release.milestone)}</h2>
<p>Outstanding evidence</p>
${table(['Stage','Waiting for','Next evidence'],stages.filter(s=>release.milestone.ids.includes(s.id)&&s.status!=='accepted').map(s=>[s.id+' '+s.name,s.waiting.join(', ')||'—',s.next]))}
</main></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [dir,format,...extra]=process.argv.slice(2);
  if(!dir||dir.startsWith('--')||extra.length||(format!==undefined&&format!=='--json'))
    throw Error('Usage: node scripts/executive-dashboard.mjs DATA_DIR [--json]');
  const report=await overview(dir);
  console.log(format?JSON.stringify(report,null,2):renderOverview(report));
  if(report.issues.length)process.exitCode=1;
}
