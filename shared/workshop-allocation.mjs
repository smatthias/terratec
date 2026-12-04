import {validateWorkshopCapacity} from './workshop-capacity.mjs';
import {validWorkshopDate,workshopDateOpen} from './workshop-calendar.mjs';
const key=name=>(name??'').trim().toLowerCase(),compare=(a,b)=>a<b?-1:a>b?1:0;
// Read-only forward allocation. Existing active jobs always precede the candidate.
export function workshopAllocationPlan(jobs,settings,{startDate='',horizonDays=366,candidate=null}={}){
 if(!Number.isInteger(horizonDays)||horizonDays<1||horizonDays>3660)throw Error('Planning horizon must be 1–3660 calendar days');
 const limits=new Map(validateWorkshopCapacity(settings).map(s=>[key(s.name),s])),active=jobs.filter(j=>['assigned','in-production'].includes(j.workflowState)),ids=new Set();
 if(active.length>2000)throw Error('Allocation supports up to 2000 active jobs');
 for(const j of active){if(typeof j.id!=='string'||!j.id||ids.has(j.id))throw Error('Active job IDs must be unique');ids.add(j.id);}
 active.sort((a,b)=>(a.workflowState==='in-production'?0:1)-(b.workflowState==='in-production'?0:1)||compare(a.dueDate||'9999',b.dueDate||'9999')||compare(a.id,b.id));
 if(candidate&&(typeof candidate.id!=='string'||!candidate.id))throw Error('Candidate job ID is invalid');
 const proposed=!!candidate&&!ids.has(candidate.id);if(proposed)active.push(candidate);
 const report={format:'terratec-workshop-allocation',version:1,startDate,horizonDays,status:!startDate?'start-date-required':validWorkshopDate(startDate)?'preview':'invalid-start-date',jobs:[],days:[]};if(report.status!=='preview')return report;
 const dates=[];let date=startDate;for(let i=0;i<horizonDays&&validWorkshopDate(date);i++){dates.push(date);date=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);}
 const ledgers=new Map();
 for(const job of active){
  const sheets=job.summary.sheets;if(!Number.isSafeInteger(sheets)||sheets<0)throw Error('Job sheet counts must be nonnegative safe integers');
  const id=key(job.workshop),limit=limits.get(id),row={id:job.id,workshop:job.workshop??'',dueDate:job.dueDate||'',proposed:proposed&&job===candidate,sheets,allocatedSheets:0,unallocatedSheets:sheets,startDate:null,finishDate:null,lastAllocatedDate:null,status:'capacity-not-set',allocations:[]};
  report.jobs.push(row);if(!sheets){row.status='no-sheet-work';continue;}if(!limit)continue;if(!limit.calendar){row.status='calendar-not-set';continue;}if(row.dueDate&&!validWorkshopDate(row.dueDate)){row.status='invalid-date';continue;}
  if(!ledgers.has(id))ledgers.set(id,new Map());const ledger=ledgers.get(id);
  for(const d of dates){if(!workshopDateOpen(d,limit.calendar))continue;if(!ledger.has(d))ledger.set(d,{workshop:limit.name,date:d,capacity:limit.sheetsPerDay,sheets:0,allocations:[]});const day=ledger.get(d),n=Math.min(row.unallocatedSheets,day.capacity-day.sheets);if(!n)continue;day.sheets+=n;day.allocations.push({id:job.id,sheets:n,proposed:row.proposed});row.allocations.push({date:d,sheets:n});row.startDate??=d;row.finishDate=d;row.lastAllocatedDate=d;row.allocatedSheets+=n;row.unallocatedSheets-=n;if(!row.unallocatedSheets)break;}
  row.status=row.unallocatedSheets?(row.allocatedSheets?'partial':'outside-horizon'):!row.dueDate?'undated':row.finishDate>row.dueDate?'late':'on-time';if(row.unallocatedSheets)row.finishDate=null;
 }
 report.days=[...ledgers.values()].flatMap(m=>[...m.values()]).filter(d=>d.sheets).sort((a,b)=>compare(key(a.workshop),key(b.workshop))||compare(a.date,b.date));return report;
}
