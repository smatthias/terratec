import {validateWorkshopSchedule} from './workshop-schedule.mjs';
import {workshopDateOpen} from './workshop-calendar.mjs';

const chronological=(a,b)=>a.date.localeCompare(b.date)||a.startMinute-b.startMinute;
const length=s=>s.endMinute-s.startMinute;
const sum=slots=>slots.reduce((n,s)=>n+length(s),0);

// Subtract occupied intervals from a qualified shift, including simultaneous
// work on this job with a different pair. Preserve every existing reservation.
function gaps(start,end,blocked){
  const free=[];
  for(const s of blocked.sort((a,b)=>a.startMinute-b.startMinute)){
    if(s.startMinute>=end)break;
    if(s.startMinute>start)free.push([start,s.startMinute]);
    start=Math.max(start,s.endMinute);
  }
  if(start<end)free.push([start,end]);
  return free;
}

function allocate(job,pairs,days,events,bookings,pending){
  const added=[];

  for(const date of days){
    if(date>job.dueDate||!pending)break;
    const outages=events.filter(e=>e.date===date);
    const windows=[];
    for(const [m,op] of pairs){
      if(!workshopDateOpen(date,m.calendar)||!workshopDateOpen(date,op.calendar))continue;
      const blocked=bookings.filter(s=>s.date===date&&
        (s.machineId===m.id||s.operatorId===op.id||s.jobId===job.jobId));
      for(const e of outages){
        if(e.target===m.id||e.target===op.id||job.batches.some(b=>b.material===e.target))blocked.push(e);
      }
      for(const [startMinute,endMinute] of gaps(op.startMinute,op.endMinute,blocked)){
        windows.push({date,startMinute,endMinute,machineId:m.id,operatorId:op.id});
      }
    }
    // A longer window wins when two qualified pairs become free together.
    let cursor=0;
    for(const w of windows.sort((a,b)=>chronological(a,b)||length(b)-length(a))){
      const startMinute=Math.max(cursor,w.startMinute);
      if(!pending||startMinute>=w.endMinute)continue;
      const endMinute=Math.min(w.endMinute,startMinute+pending);
      added.push({...w,startMinute,endMinute});
      pending-=endMinute-startMinute;
      cursor=endMinute;
    }
  }
  return added;
}

export function optimizeProduction({fleet,days},{schedule,report},{flexible=false}={}){
  const base=validateWorkshopSchedule(schedule);
  const reservations=[],sites=[],rows=[];
  const jobIds=new Set(report.rows.map(j=>j.jobId));
  if(base.reservations.some(r=>!jobIds.has(r.jobId)))throw Error('Unknown reservation');
  for(const site of new Set(report.rows.map(j=>j.site))){
    const jobs=report.rows.filter(j=>j.site===site);
    const events=report.events.filter(e=>e.site===site);
    const local=fleet.filter(r=>r.site===site);
    const machines=local.filter(r=>r.kind==='machine'),operators=local.filter(r=>r.kind==='operator');
    const pairs=new Map(jobs.map(j=>[j.jobId,machines.filter(m=>j.batches.every(b=>
      m.materials.includes(b.material)&&m.length>=b.length&&m.width>=b.width))
      .flatMap(m=>operators.filter(o=>o.models.includes(m.model)).map(o=>[m,o]))]));
    const strategies={
      'Shortest remaining':(a,b)=>a.unfilled-b.unfilled,
      'Fewest qualified pairs':(a,b)=>pairs.get(a.jobId).length-pairs.get(b.jobId).length,
      'Highest quote':(a,b)=>b.quoteCents-a.quoteCents
    };
    let best,minimumGain=0;
    const movable=new Set(jobs.filter(j=>j.unfilled).map(j=>j.jobId));
    const candidates=Object.entries(strategies);
    const attempts=candidates.map(([strategy,priority])=>({strategy,priority,shift:false}));
    if(flexible)attempts.push(...attempts.map(a=>({...a,shift:true})));
    for(const [index,{strategy,priority,shift}] of attempts.entries()){
      if(index===candidates.length)minimumGain=best.minutes;
      const bookings=base.reservations.filter(r=>!shift||!movable.has(r.jobId));
      const result={site,strategy,shift,completed:0,minutes:0,value:0,rows:[]};
      for(const j of [...jobs].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||priority(a,b)||a.name.localeCompare(b.name))){
        const moved=shift&&movable.has(j.jobId);
        const pending=moved?j.requiredMinutes:j.unfilled;
        const added=allocate(j,pairs.get(j.jobId),days,events,bookings,pending);
        for(const s of added)bookings.push({...s,jobId:j.jobId});
        const remainingMinutes=pending-sum(added);
        const segments=(moved?[...added]:[...j.kept,...j.rebooked,...added]).sort(chronological);
        if(sum(segments)+remainingMinutes!==j.requiredMinutes||segments.some((s,i)=>s.date>j.dueDate||
          (i&&s.date===segments[i-1].date&&s.startMinute<segments[i-1].endMinute)))throw Error('Invalid optimized workload');
        result.rows.push({...j,moved,added,segments,remainingMinutes});
        result.minutes+=j.unfilled-remainingMinutes;
        if(j.unfilled&&!remainingMinutes){result.completed++;result.value+=j.quoteCents;}
      }
      if(result.minutes<minimumGain)continue;
      if(!best||result.completed>best.completed||result.completed===best.completed&&
        (result.minutes>best.minutes||result.minutes===best.minutes&&result.value>best.value))best=result;
    }
    const {rows:selected,...summary}=best;
    sites.push(summary);
    for(const j of selected){
      rows.push(j);
      if(!j.moved)reservations.push(...base.reservations.filter(r=>r.jobId===j.jobId));
      for(const s of j.added)reservations.push({...s,jobId:j.jobId,id:'extra-'+(reservations.length+1)});
    }
  }
  const totals={before:rows.filter(r=>!r.unfilled).length,after:rows.filter(r=>!r.remainingMinutes).length,
    minutes:rows.reduce((n,r)=>n+r.unfilled-r.remainingMinutes,0),remaining:rows.reduce((n,r)=>n+r.remainingMinutes,0)};
  return {schedule:{version:1,revision:1,...validateWorkshopSchedule({...base,reservations})},rows,sites,totals};
}
