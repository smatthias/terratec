import {validateWorkshopCapacity} from './workshop-capacity.mjs';
import {validWorkshopDate,workshopDateOpen} from './workshop-calendar.mjs';
const key=name=>(name??'').trim().toLowerCase();
export function workshopDurationPlan(jobs,settings,candidate=null){
 const limits=new Map(validateWorkshopCapacity(settings).map(s=>[key(s.name),s])),active=jobs.filter(j=>['assigned','in-production'].includes(j.workflowState));
 const added=!!candidate&&!active.some(j=>j.id===candidate.id);if(added)active.push(candidate);
 return active.map(job=>{
  const limit=limits.get(key(job.workshop)),sheets=job.summary.sheets;if(!Number.isSafeInteger(sheets)||sheets<0)throw Error('Job sheet counts must be nonnegative safe integers');
  const row={id:job.id,workshop:job.workshop??'',dueDate:job.dueDate||'',sheets,proposed:added&&job===candidate,workingDays:null,startDate:null,finishDate:null,status:'capacity-not-set'};
  if(!limit)return row;if(!limit.calendar)return {...row,status:'calendar-not-set'};if(!validWorkshopDate(row.dueDate))return {...row,status:row.dueDate?'invalid-date':'undated'};
  const days=Math.ceil(sheets/limit.sheetsPerDay);if(!days)return {...row,workingDays:0,status:'no-sheet-work'};if(days>3660)return {...row,workingDays:days,status:'outside-horizon'};
  let date=row.dueDate,count=0,finish=null;
  for(let n=0;n<3660;n++){
   if(workshopDateOpen(date,limit.calendar)){finish??=date;if(++count===days)return {...row,workingDays:days,startDate:date,finishDate:finish,status:'estimated'};}
   const time=Date.parse(date)-86400000;if(!Number.isFinite(time))break;date=new Date(time).toISOString().slice(0,10);if(!validWorkshopDate(date))break;
  }
  return {...row,workingDays:days,status:'outside-horizon'};
 });
}
