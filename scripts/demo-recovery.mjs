import {previewWorkshopSchedule,validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const duration=s=>s.endMinute-s.startMinute;
const compare=(a,b)=>a.date.localeCompare(b.date)||a.startMinute-b.startMinute;
function incident(rows,mode,minutes){
  if(mode==='none')return null;
  const first=rows.flatMap(r=>r.segments.map(s=>({...s,material:r.batches[0].material}))).sort(compare)[0];
  if(!first)return null;
  const site=rows[0].site;
  const kind=mode==='machine'?'Breakdown':['Breakdown','Absence','Shortage'][(Number(site.slice(-2))-1)%3];
  const target=kind==='Breakdown'?first.machineId:kind==='Absence'?first.operatorId:first.material;
  const startMinute=first.startMinute+Math.floor(duration(first)/2);
  return {site,kind,target,date:first.date,startMinute,endMinute:Math.min(1440,startMinute+minutes)};
}

function affected(event,row,slot){
  return event.kind==='Shortage'?row.batches.some(b=>b.material===event.target):
    event.target===slot.machineId||event.target===slot.operatorId;
}

// Keep both sides of each interrupted reservation and protect every other job.
function retain(event,row,slot){
  if(!event||slot.date!==event.date||!affected(event,row,slot)||
    slot.endMinute<=event.startMinute||slot.startMinute>=event.endMinute)return [slot];
  return [{...slot,endMinute:event.startMinute},{...slot,startMinute:event.endMinute}].filter(s=>duration(s)>0);
}

function recover(row,event,schedule,{days,fleet}){
  const local=fleet.filter(r=>r.site===row.site);
  const last=row.kept.at(-1);
  let best=null;
  for(const machine of local.filter(r=>r.kind==='machine')){
    if(!row.batches.every(b=>machine.materials.includes(b.material)&&machine.length>=b.length&&machine.width>=b.width))continue;
    for(const op of local.filter(r=>r.kind==='operator'&&r.models.includes(machine.model))){
      const pair={machineId:machine.id,operatorId:op.id};
      const windows=[];
      for(const date of days){
        if(date<event.date||date>row.dueDate||last&&date<last.date)continue;
        const release=affected(event,row,pair)?event.endMinute:event.startMinute;
        const startMinute=Math.max(op.startMinute,date===event.date?release:0,date===last?.date?last.endMinute:0);
        if(startMinute<op.endMinute)windows.push({date,startMinute,endMinute:op.endMinute});
      }
      if(!windows.length)continue;
      const [candidate]=previewWorkshopSchedule(schedule,{windows,jobs:[{...pair,jobId:row.jobId,requiredMinutes:row.lost}]});
      if(!best||candidate.scheduledMinutes>best.scheduledMinutes)best=candidate;
    }
  }
  return best?.segments??[];
}

export function recoveryPlan({snapshot,schedule},jobs,{mode='mixed',minutes=180}={}){
  if(!['none','mixed','machine'].includes(mode)||![60,180,360].includes(minutes))throw Error('Invalid outage settings');
  const events=[...new Set(snapshot.rows.map(r=>r.site))].map(site=>
    incident(snapshot.rows.filter(r=>r.site===site),mode,minutes)).filter(Boolean);
  const prices=new Map(jobs.map(j=>[j.id,j.revisions.at(-1).quotes[0].costing.totalCents]));
  const next={resources:schedule.resources,reservations:[]};
  const book=(jobId,slots)=>{
    for(const slot of slots)next.reservations.push({...slot,jobId,id:'replay-'+(next.reservations.length+1)});
  };
  const rows=snapshot.rows.map(r=>{
    const event=events.find(e=>e.site===r.site);
    const kept=r.segments.flatMap(s=>retain(event,r,s));
    book(r.jobId,kept);
    const lost=r.requiredMinutes-r.remainingMinutes-kept.reduce((n,s)=>n+duration(s),0);
    return {...r,kept,lost,quoteCents:prices.get(r.jobId)};
  });
  const totals={lost:0,recovered:0,exposed:0,protected:0};
  for(const row of rows){
    const event=events.find(e=>e.site===row.site);
    row.rebooked=row.lost?recover(row,event,next,snapshot):[];
    book(row.jobId,row.rebooked);
    row.recovered=row.rebooked.reduce((n,s)=>n+duration(s),0);
    row.unfilled=row.remainingMinutes+row.lost-row.recovered;
    totals.lost+=row.lost;
    totals.recovered+=row.recovered;
    // Count each previously fully booked quote once, regardless of split shifts.
    if(!row.remainingMinutes&&row.lost){
      totals.exposed+=row.quoteCents;
      if(!row.unfilled)totals.protected+=row.quoteCents;
    }
  }
  return {schedule:{version:1,revision:1,...validateWorkshopSchedule(next)},report:{events,rows,totals}};
}

export function recoveryPage({events,rows,totals:t}){
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const time=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
  const slot=s=>s.date+' '+time(s.startMinute)+'–'+time(s.endMinute);
  const cards=[['Interrupted',t.lost+' min'],['Recovered',t.recovered+' min'],['Additional backlog',(t.lost-t.recovered)+' min'],
    ['Quotes exposed',money(t.exposed)],['Fully rescheduled',money(t.protected)],['Still at risk',money(t.exposed-t.protected)]];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Recovery</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1120px,94%);margin:24px auto}
header,article,details{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}a{color:#aff7dc}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.35rem}summary{cursor:pointer}progress{width:100%;accent-color:#147365}
.risk{border-left:5px solid #bd501e}#open:checked~section .resolved{display:none}
</style><main><header>SYNTHETIC DEMO · UTC<h1>Workshop recovery</h1>
<a href="/fleet.html">Original fleet</a> · <a href="/">Rescheduled workspace</a></header>
<section>${cards.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('')}</section>
<p>Exposure counts pre-tax quotes that lost a full booking. Only restoring all minutes by the due date removes that exposure. These amounts are estimates of work at risk.</p>
<details><summary>Incident log (${events.length})</summary>${events.map(e=>'<p>'+e.site+' · '+e.kind+' · '+e.target+' · '+slot(e)+'</p>').join('')}</details>
<h2>Interrupted jobs</h2><input id="open" type="checkbox"> <label for="open">Show only unrecovered minutes</label>
<section>${rows.filter(r=>r.lost).map(r=>`<article class="${r.recovered===r.lost?'resolved':'risk'}">
<b>${r.name}</b>${r.site} · ${events.find(e=>e.site===r.site).kind}
<progress aria-label="Recovered minutes" value="${r.recovered}" max="${r.lost}"></progress>
${r.recovered} of ${r.lost} min recovered · ${r.remainingMinutes} min prior backlog
<p>${r.rebooked.map(s=>slot(s)+'<br>'+s.machineId+' / '+s.operatorId).join('<br>')||'No replacement slot'}</p></article>`).join('')||'No bookings interrupted.'}</section></main></html>`;
}
