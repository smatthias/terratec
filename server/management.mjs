import {jobSummary,filterJobs} from '../shared/job-register.mjs';
import {profitability} from '../shared/order-costs.mjs';
import {workshopCapacityPlan} from '../shared/workshop-capacity.mjs';
import {productionParts} from '../shared/production-board.mjs';
import {qualityState} from '../shared/workshop-quality.mjs';

export function managementReport(records,day,settings,sales){
  const originals=records.filter(r=>!r.restoredFrom);
  const revisions=new Map(originals.map(r=>[r.id,r.revisions.at(-1)]));
  const jobs=filterJobs(originals.map(jobSummary),{sort:'due'});
  const loads=settings===null?null:workshopCapacityPlan(jobs,settings).flatMap(group=>
    group.days.map(d=>({name:group.name,date:d.date,sheets:d.sheets,limit:d.date?(d.availableSheets??group.sheetsPerDay):null,
      utilization:d.utilization,overbooked:d.overbooked})))
    .sort((a,b)=>Number(b.overbooked)-Number(a.overbooked)||(a.date||'9999').localeCompare(b.date||'9999'));
  const financial=sales===null?null:profitability(sales.filter(q=>revisions.has(q.jobId)));
  const rows=jobs.map(({id,name,workflowState:state,revision,workshop,dueDate,blockingIssues})=>{
    const current=revisions.get(id),issues=[];
    const closed=state==='completed'||state==='cancelled';
    const overdue=!!dueDate&&!closed&&dueDate<day;
    const sent=closed?0:(current.quotes??[]).filter(q=>q.lifecycle?.status==='sent').length;
    if(state==='blocked')issues.push('Blocked · '+blockingIssues+' issues');
    if(overdue)issues.push('Overdue');
    if(state==='planned')issues.push('Needs workshop review');
    if(state==='reviewed')issues.push('Assign workshop');
    if(sent)issues.push('Awaiting customer · '+sent);
    if(!closed&&current.quality!==undefined){
      const quality=qualityState(current,productionParts(current.manifest));
      if(!quality.complete)issues.push(quality.open?'Open defects · '+quality.open:'Inspection incomplete');
    }
    if(['assigned','in-production'].includes(state)){
      const load=loads?.find(d=>d.name.toLowerCase()===workshop.trim().toLowerCase()&&d.date===dueDate);
      if(!dueDate)issues.push('Set due date');
      else if(load?.overbooked)issues.push(load.limit===0?'Workshop closed':'Over capacity');
      else if(loads&&load?.limit==null)issues.push('Set capacity');
    }
    const profits=financial?.projects.filter(p=>p.jobId===id).map(({currency,estimatedProfit,actualProfit})=>
      ({currency,estimatedProfit,actualProfit}))??[];
    return {id,name,profits,state,revision,workshop,dueDate,overdue,sent,issues};
  });
  const count=fn=>rows.filter(fn).length;
  return {day,at:new Date().toISOString(),excluded:records.length-originals.length,rows,loads,
    reviews:count(r=>r.state==='planned'),sent:rows.reduce((sum,r)=>sum+r.sent,0),
    overdue:count(r=>r.overdue),attention:count(r=>r.issues.length),
    finance:financial?.currencies??null};
}
