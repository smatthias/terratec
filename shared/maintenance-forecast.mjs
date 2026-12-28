import {validateWorkshopSchedule} from './workshop-schedule.mjs';
import {workshopDateOpen} from './workshop-calendar.mjs';

// Illustrative parameters for a synthetic two-day horizon. No controller inputs.
export const assumptions=Object.freeze({serviceMinutes:45,shiftStart:420,shiftEnd:1200,
  toolLife:1200,serviceInterval:6000,threshold:0.8,downtimeMinutes:240,hourlyCents:9000,visitCents:4500});

const chronological=(a,b)=>a.date.localeCompare(b.date)||a.startMinute-b.startMinute;
const duration=s=>s.endMinute-s.startMinute;
const sum=(list,fn)=>list.reduce((v,r)=>v+fn(r),0);
const {toolLife,serviceInterval,threshold,serviceMinutes,shiftStart,shiftEnd}=assumptions;
const wear=(start,minutes)=>Math.max((start.tool+minutes)/toolLife,(start.machine+minutes)/serviceInterval);

// Integrated synthetic hazard per booked hour. Service resets both counters.
function hazard(start,minutes){
  const integrated=(initial,life)=>minutes*(initial**2+initial*minutes+minutes**2/3)/life**2;
  return (0.002*minutes+0.07*integrated(start.tool,toolLife)+0.02*integrated(start.machine,serviceInterval))/60;
}
const probability=h=>-Math.expm1(-h);
const expectedCents=p=>Math.round(p*assumptions.downtimeMinutes*assumptions.hourlyCents/60);

function inspect(machine,slots,start){
  if(!start||![start.machine,start.tool].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1e7))
    throw Error('Invalid synthetic counters for '+machine.id);
  const booked=sum(slots,duration);
  let remaining=Math.max(0,Math.ceil(Math.min(threshold*toolLife-start.tool,threshold*serviceInterval-start.machine)));
  let due=null;
  for(const slot of slots){
    if(remaining<=duration(slot)){
      due={date:slot.date,startMinute:slot.startMinute+remaining};
      break;
    }
    remaining-=duration(slot);
  }
  return {id:machine.id,name:machine.name,site:machine.site,start,booked,due,
    toolWear:(start.tool+booked)/toolLife,serviceUse:(start.machine+booked)/serviceInterval,
    risk:probability(hazard(start,booked))};
}

function findVisit(machine,slots,visits,days,due){
  for(const date of days){
    if(date>due.date||!workshopDateOpen(date,machine.calendar))continue;
    const end=date===due.date?Math.min(shiftEnd,due.startMinute):shiftEnd;
    const busy=[...slots,...visits.filter(v=>v.site===machine.site)].filter(s=>s.date===date).sort(chronological);
    let startMinute=shiftStart;
    for(const s of busy){
      if(startMinute+serviceMinutes<=s.startMinute)break;
      startMinute=Math.max(startMinute,s.endMinute);
    }
    if(startMinute+serviceMinutes<=end)
      return {site:machine.site,machineId:machine.id,date,startMinute,endMinute:startMinute+serviceMinutes};
  }
  return null;
}

export function maintenanceForecast({snapshot,schedule},counters){
  const {reservations}=validateWorkshopSchedule(schedule);
  const machines=snapshot.fleet.filter(r=>r.kind==='machine');
  const work=new Map(machines.map(m=>[m.id,reservations.filter(s=>s.machineId===m.id).sort(chronological)]));
  const rows=machines.map(m=>inspect(m,work.get(m.id),counters[m.id]));
  rows.sort((a,b)=>a.due&&b.due?chronological(a.due,b.due)||b.risk-a.risk:a.due?-1:b.due?1:b.risk-a.risk);
  const visits=[];
  for(const row of rows){
    const machine=machines.find(m=>m.id===row.id),slots=work.get(row.id);
    row.visit=row.due?findVisit(machine,slots,visits,snapshot.days,row.due):null;
    row.postRisk=row.risk;
    row.postWear=wear(row.start,row.booked);
    if(row.visit){
      visits.push(row.visit);
      const prior=sum(slots.filter(s=>chronological(s,row.visit)<0),duration);
      const after=row.booked-prior,reset={machine:0,tool:0};
      row.postRisk=probability(hazard(row.start,prior)+hazard(reset,after));
      row.postWear=wear(reset,after);
    }
    row.beforeCents=expectedCents(row.risk);
    row.afterCents=expectedCents(row.postRisk);
  }
  const totals={booked:sum(rows,r=>r.booked),due:rows.filter(r=>r.due).length,visits:visits.length,
    unresolved:rows.filter(r=>r.booked&&r.postWear>=threshold).length,
    beforeCents:sum(rows,r=>r.beforeCents),afterCents:sum(rows,r=>r.afterCents),
    visitCents:visits.length*assumptions.visitCents};
  totals.netCents=totals.beforeCents-totals.afterCents-totals.visitCents;
  return {synthetic:true,assumptions,rows,totals};
}
