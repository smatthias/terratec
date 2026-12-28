import {previewWorkshopSchedule,validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';
import {workshopDateOpen} from '../shared/workshop-calendar.mjs';

export const sites=Array.from({length:10},(_,i)=>'DEMO Works '+String(i+1).padStart(2,'0'));
const days=['2026-12-23','2026-12-24'];
const types=[
  {model:'Compact',length:2100,width:1050,materials:['white','birch']},
  {model:'Standard',length:2500,width:1300,materials:['oak','white','birch']},
  {model:'Wide',length:3100,width:1600,materials:['white','birch']}
];

export function fleetCase(index){
  const site=index%sites.length;
  const stock=index%5===1?[2100,1050]:index%5===4?[2800,1400]:[2440,1220];
  return {workshop:sites[site],dueDate:days[index%3===0?0:1],
    state:index%3===0?'in-production':'assigned',
    stock:{stockLengthMm:stock[0],stockWidthMm:stock[1],
      material:index%5===4?'white':index%5===1?'birch':['oak','white','birch'][index%3]}};
}

function resources(){
  const list=[];
  sites.forEach((site,i)=>{
    const prefix='demo-'+(i+1)+'-';
    const calendar=closedDates=>({workingDays:[1,2,3,4,5],closedDates});
    for(const spec of types){
      const reason=spec.model==='Standard'&&i%3===0?'Maintenance':
        spec.model==='Wide'&&i%3===1?'Breakdown':'';
      list.push({...spec,site,id:prefix+spec.model,name:site+' CNC '+spec.model,kind:'machine',
        reason,calendar:calendar(reason?[days[0]]:[])});
    }
    for(const early of [true,false]){
      const reason=!early&&i%4===0?'Leave':'';
      list.push({site,id:prefix+(early?'early':'late'),name:site+(early?' early':' late'),kind:'operator',
        models:early?['Compact','Standard']:['Standard','Wide'],
        startMinute:early?420:720,endMinute:early?900:1200,
        reason,calendar:calendar(reason?[days[0]]:[])});
    }
  });
  return list;
}

export function fleetRequest(job){
  const revision=job?.revisions?.at(-1),{manifest,fulfilment}=revision??{};
  if(revision?.status!=='reviewed'||!['assigned','in-production'].includes(fulfilment?.status)||
    manifest?.validation?.status!=='review-required'||!manifest.batches?.length)throw Error('Expected reviewed active panel work');
  return {jobId:job.id,name:job.name,site:fulfilment.workshop,dueDate:fulfilment.dueDate,
    requiredMinutes:30+manifest.summary.sheets*32+manifest.summary.panels*4,
    batches:manifest.batches.map(b=>({material:b.material,length:b.layout.stock.stockLengthMm,width:b.layout.stock.stockWidthMm}))};
}

// One machine and one qualified operator per job. Prefer the least unfinished
// work, then earliest finish. Keep due-date priority even for partial bookings.
export function planFleet(requests,peopleAndMachines){
  const schedule=validateWorkshopSchedule({resources:peopleAndMachines,reservations:[]});
  const rows=[];
  for(const job of [...requests].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.name.localeCompare(b.name))){
    const local=peopleAndMachines.filter(r=>r.site===job.site);
    const machines=local.filter(r=>r.kind==='machine'&&job.batches.every(b=>
      r.materials.includes(b.material)&&r.length>=b.length&&r.width>=b.width));
    const operators=local.filter(r=>r.kind==='operator');
    const horizon=days.filter(day=>day<=job.dueDate);
    let best=null,available=false;
    for(const m of machines){
      if(!horizon.some(date=>workshopDateOpen(date,m.calendar)))continue;
      available=true;
      for(const op of operators){
        if(!op.models.includes(m.model))continue;
        const windows=horizon.filter(date=>workshopDateOpen(date,m.calendar)&&workshopDateOpen(date,op.calendar))
          .map(date=>({date,startMinute:op.startMinute,endMinute:op.endMinute}));
        if(!windows.length)continue;
        const [candidate]=previewWorkshopSchedule(schedule,{windows,jobs:[{jobId:job.jobId,
          machineId:m.id,operatorId:op.id,requiredMinutes:job.requiredMinutes}]});
        const last=candidate.segments.at(-1);
        const finish=last?days.indexOf(last.date)*1440+last.endMinute:Infinity;
        if(!best||candidate.remainingMinutes<best.remainingMinutes||
          (candidate.remainingMinutes===best.remainingMinutes&&finish<best.finish))best={...candidate,finish};
      }
    }
    const reason=!machines.length?'No compatible CNC':!available?'Machine unavailable':
      !best?'No qualified shift':best.remainingMinutes?'Insufficient shift time':'Scheduled';
    const segments=best?.segments??[];
    for(const segment of segments)schedule.reservations.push({id:'demo-slot-'+(schedule.reservations.length+1),jobId:job.jobId,...segment});
    rows.push({...job,reason,segments,remainingMinutes:best?.remainingMinutes??job.requiredMinutes});
  }
  return {rows,schedule:validateWorkshopSchedule(schedule)};
}

export function buildFleet(jobs){
  const fleet=resources(),requests=jobs.map(fleetRequest);
  const {rows,schedule}=planFleet(requests,fleet);
  const baseline=planFleet(requests,fleet.map(r=>({...r,calendar:{...r.calendar,closedDates:[]}})));
  const total=list=>list.reduce((sum,j)=>sum+j.remainingMinutes,0);
  return {schedule:{version:1,revision:1,...schedule},snapshot:{synthetic:true,days,fleet,
    rows:rows.map((row,i)=>({...row,baselineRemaining:baseline.rows[i].remainingMinutes})),
    remaining:total(rows),baselineRemaining:total(baseline.rows)}};
}

const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
export function fleetPage({fleet:report}){
  const {fleet,rows,remaining,baselineRemaining}=report;
  const byId=new Map(fleet.map(r=>[r.id,r]));
  const total=rows.reduce((n,j)=>n+j.requiredMinutes,0);
  const completed=rows.filter(j=>!j.remainingMinutes).length;
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Virtual fleet</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f1f5f4;color:#163438;font:16px/1.5 system-ui}
main{width:min(1060px,94%);margin:28px auto}header,details{padding:clamp(16px,3vw,30px);border-radius:16px}
header{background:#113941;color:white}header small{color:#ffdc88;font-weight:bold;letter-spacing:.08em}
a{color:#95f0dc}h1{font-size:clamp(26px,5vw,46px);margin:12px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:16px}
strong{font-size:26px;display:block;font-variant-numeric:tabular-nums}
details{margin:14px 0;background:white}summary{cursor:pointer;font-weight:700}
article{border-top:1px solid #dfe9e8;padding:12px 0}article span,article small{display:block}
small{font-size:14px}.risk{color:#983f10}progress{display:block;width:100%;accent-color:#167862;margin:8px 0}
label{display:block;margin:20px 0}main:has(input:checked) details.clear{display:none}
</style><main><header><small>SYNTHETIC DEMO · INITIAL PLAN · UTC</small>
<h1>Virtual workshop fleet</h1>
<p>23–24 December 2026 · 10 workshops · 30 CNC machines · 20 operators</p>
<div class="grid"><div>Fully booked jobs<strong>${completed} / ${rows.length}</strong></div>
<div>Minutes booked<strong>${total-remaining} / ${total}</strong></div>
<div>Unfilled minutes<strong>${remaining}</strong></div>
<div>Without outages or leave<strong>${baselineRemaining}</strong></div></div>
<p><a href="/">Open the workspace</a> · See Resource schedule for the generated bookings.</p></header>
<p>Each job stays with one qualified operator and one machine. The comparison removes closures while keeping shifts and deadlines fixed. The estimates are synthetic. Manual schedule edits do not update this snapshot.</p>
<label><input type="checkbox"> Only workshops with unfilled time</label>
${sites.map(site=>{
    const local=rows.filter(j=>j.site===site),resources=fleet.filter(r=>r.site===site);
    const shortage=local.reduce((n,j)=>n+j.remainingMinutes,0);
    return `<details class="${shortage?'short':'clear'}" ${shortage?'open':''}>
    <summary>${site} · ${local.length} jobs · ${shortage?'<span class="risk">'+shortage+' min unfilled</span>':'No backlog'}</summary>
    <h3>Resources</h3><div class="grid">${resources.map(r=>`<article><b>${r.name}</b>
    <small>${r.kind==='machine'?r.length+' × '+r.width+' mm · '+r.materials.join(', '):
      clock(r.startMinute)+'–'+clock(r.endMinute)+' · '+r.models.join(', ')}</small>
    ${r.reason?'<small class="risk">'+r.reason+' · '+r.calendar.closedDates.join(', ')+'</small>':''}</article>`).join('')}</div>
    <h3>Job reservations</h3>${local.map(j=>`<article><b>${j.name} · due ${j.dueDate}</b>
    <span class="${j.remainingMinutes?'risk':''}">${j.reason} · ${j.requiredMinutes-j.remainingMinutes} / ${j.requiredMinutes} min booked</span>
    <progress aria-label="${j.name} minutes booked" value="${j.requiredMinutes-j.remainingMinutes}" max="${j.requiredMinutes}"></progress>
    <small>Unfilled · ${j.remainingMinutes} min with closures · ${j.baselineRemaining} min without</small>
    ${j.segments.map(s=>`<small>${s.date} · ${clock(s.startMinute)}–${clock(s.endMinute)} · ${byId.get(s.machineId).model} · ${byId.get(s.operatorId).name}</small>`).join('')}</article>`).join('')||'No assigned jobs'}</details>`;
  }).join('')}</main></html>`;
}
