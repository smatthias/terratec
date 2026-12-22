import {previewWorkshopSchedule,validateWorkshopSchedule} from './workshop-schedule.mjs';
import {workshopDateOpen,validWorkshopDate} from './workshop-calendar.mjs';

export function demand(job,record){
  const revision=record.revisions.at(-1);
  if(job.id!==record.id||job.updatedAt!==record.updatedAt||revision?.number!==job.revision||
    !['assigned','in-production'].includes(job.workflowState)||revision.fulfilment?.status!==job.workflowState)
    throw Error('Job changed. Reload the job register and preview again.');
  const sheets=new Map();
  for(const b of revision.manifest.batches){
    const {stockLengthMm:x,stockWidthMm:y}=b.layout.stock;
    const key=JSON.stringify([(job.workshop??'').trim().toLowerCase(),b.material,b.thickness,x,y]);
    const entry=sheets.get(key)??{key,label:(job.workshop||'Workshop')+' · '+b.materialLabel+' · '+Number((b.thickness*1000).toFixed(3))+' mm · '+x+' × '+y+' mm',count:0};
    entry.count+=b.layout.sheets.length;
    sheets.set(key,entry);
  }
  return {...job,sheets:[...sheets.values()],priority:0,after:[],transit:0};
}
const end=(a,b)=>!a||a.date<b.date||a.date===b.date&&a.endMinute<b.endMinute?b:a;
const duration=s=>s.endMinute-s.startMinute;
function workload(source,windows,rows){
  const slots=rows.flatMap(r=>r.segments);
  const used=new Set(rows.flatMap(r=>[r.machineId,r.operatorId]));
  return source.resources.filter(r=>used.has(r.id)).map(resource=>{
    const dates=windows.filter(w=>workshopDateOpen(w.date,resource.calendar));
    const interval=new Map(dates.map(w=>[w.date,w]));
    const relevant=s=>resource.id===s.machineId||resource.id===s.operatorId;
    const capacity=dates.reduce((sum,w)=>sum+duration(w),0);
    const reserved=source.reservations.reduce((sum,s)=>{
      const w=interval.get(s.date);
      return !w||!relevant(s)?sum:sum+Math.max(0,Math.min(w.endMinute,s.endMinute)-Math.max(w.startMinute,s.startMinute));
    },0);
    const planned=slots.reduce((sum,s)=>sum+(relevant(s)?duration(s):0),0);
    return {id:resource.id,name:resource.name,kind:resource.kind,capacity,reserved,planned,
      free:capacity-reserved-planned,load:capacity?(reserved+planned)/capacity:null};
  }).sort((a,b)=>(b.load??2)-(a.load??2));
}

// A dependency ends after both its new work and any already booked time.
function allocate(source,windows,jobs,inventory,optimized){
  const stock=new Map(inventory),reservations=[...source.reservations],done=new Map();
  const waiting=[...jobs];
  while(waiting.length){
    const ready=waiting.filter(j=>j.after.every(id=>done.has(id)));
    if(!ready.length)throw Error('Circular job dependency. Remove a prerequisite.');
    if(optimized)ready.sort((a,b)=>b.priority-a.priority||
      (a.dueDate||'9999-12-31').localeCompare(b.dueDate||'9999-12-31')||a.requiredMinutes-b.requiredMinutes);
    const job=ready[0],{jobId,machineId,operatorId,requiredMinutes}=job;
    waiting.splice(waiting.indexOf(job),1);
    const row={jobId,machineId,operatorId,name:job.name,segments:[],remainingMinutes:requiredMinutes,
      dueDate:job.dueDate,finish:null,delivery:null,status:'Waiting for prerequisite',shortages:[]};
    done.set(jobId,row);
    const previous=job.after.map(id=>done.get(id));
    if(previous.some(p=>!p.finish))continue;
    const release=previous.reduce((latest,p)=>end(latest,p.finish),null);
    const open=windows.map(w=>!release||w.date>release.date?w:{...w,startMinute:w.date<release.date?1440:Math.max(w.startMinute,release.endMinute)})
      .filter(w=>duration(w)>0);
    for(const s of job.sheets){
      const available=stock.get(s.key);
      if(available<s.count)row.shortages.push({label:s.label,missing:s.count-available});
    }
    if(row.shortages.length){row.status='Sheet shortage';continue;}
    row.status='Insufficient capacity';
    if(!open.length)continue;
    const [result]=previewWorkshopSchedule({...source,reservations},{windows:open,jobs:[job]});
    row.remainingMinutes=result.remainingMinutes;
    row.segments=result.segments;
    if(!row.segments.length)continue;
    for(const s of job.sheets)stock.set(s.key,stock.get(s.key)-s.count);
    reservations.push(...row.segments);
    if(row.remainingMinutes)continue;
    row.finish=source.reservations.filter(s=>s.jobId===jobId).reduce(end,row.segments.at(-1));
    const arrival=new Date(Date.parse(row.finish.date)+job.transit*86400000).toISOString().slice(0,10);
    if(!validWorkshopDate(arrival))throw Error('Delivery outside supported dates');
    row.delivery=arrival;
    row.status=!job.dueDate?'Undated':arrival>job.dueDate?'Late':'On time';
  }
  const rows=[...done.values()];
  const load=workload(source,windows,rows);
  for(const row of rows.filter(r=>r.status==='Insufficient capacity')){
    const constrained=load.filter(r=>(r.id===row.machineId||r.id===row.operatorId)&&!r.free);
    row.bottleneck=constrained.map(r=>r.name+(r.capacity?' full':' closed')).join(', ')||
      'No further joint time in eligible windows';
  }
  return {rows,load,remaining:Object.fromEntries(stock),
    late:rows.filter(r=>r.status==='Late').length,incomplete:rows.filter(r=>!r.finish).length};
}

export function dispatch(schedule,input,details,available){
  const source=validateWorkshopSchedule(schedule);
  // Reuse the normal preview's window, ID and request validation.
  previewWorkshopSchedule(source,input);
  if(input.jobs.some(j=>!source.resources.some(r=>r.id===j.machineId&&r.kind==='machine')||
    !source.resources.some(r=>r.id===j.operatorId&&r.kind==='operator')))throw Error('Reload resource calendars');
  const ids=new Set(input.jobs.map(j=>j.jobId)),stock=new Map();
  const jobs=input.jobs.map(request=>{
    const job=details.find(j=>j.id===request.jobId);
    if(!job||!['assigned','in-production'].includes(job.workflowState))throw Error('Choose an active job');
    if(!Number.isInteger(job.priority)||job.priority<0||job.priority>9||
      !Number.isInteger(job.transit)||job.transit<0||job.transit>365||
      job.dueDate&&!validWorkshopDate(job.dueDate))throw Error('Check priority, delivery days and due date');
    if(!Array.isArray(job.after)||job.after.some(id=>!ids.has(id)))throw Error('Unknown prerequisite');
    for(const s of job.sheets){
      const n=available[s.key];
      if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(s.count)||s.count<0)
        throw Error('Enter whole, nonnegative sheet quantities');
      stock.set(s.key,n);
    }
    return {...job,...request};
  });
  return {revision:schedule.revision,queue:allocate(source,input.windows,jobs,stock,false),
    priority:allocate(source,input.windows,jobs,stock,true)};
}
