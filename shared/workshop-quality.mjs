export const checks=['Dimensions','Material and grain','Machining','Surface and finish'];
export const severities=['Minor','Major','Critical'];
const valid=(s,max)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=max;
const keys=['index','action','actor','lot','note','checked','severity','category','owner','number','at'];

// A revision has one ordered history. Current status is derived only by replay.
export function qualityState(revision,parts){
  const events=revision.quality===undefined?[]:revision.quality;
  if(!Array.isArray(events)||events.length>5000||events.length&&revision.status!=='reviewed')
    throw Error('Invalid quality history');
  const components=parts.map((p,index)=>({...p,index,status:'Unchecked',lot:'',defect:null}));
  const lots=new Map();
  let time=Date.parse(revision.review?.reviewedAt),defects=0;
  for(const [i,e] of events.entries()){
    if(!e||Object.keys(e).length!==keys.length||keys.some(k=>!Object.hasOwn(e,k))||
      !Number.isInteger(e.index)||!components[e.index]?.placed||e.number!==i+1||
      !valid(e.actor,80)||!valid(e.lot,80)||!valid(e.note,500)||!valid(e.at,40)||
      !Number.isFinite(time)||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)<time||
      !Array.isArray(e.checked)||new Set(e.checked).size!==e.checked.length||e.checked.some(c=>!checks.includes(c)))
      throw Error('Invalid quality entry. Check component, inspector, lot, notes and sequence.');
    time=Date.parse(e.at);
    const part=components[e.index];
    if(e.action!=='reject'&&(e.category!==''||e.owner!==''||e.severity!==''))throw Error('Unexpected defect details');
    if(e.action==='reject'){
      if(part.status==='Rework'||!checks.includes(e.category)||e.checked.includes(e.category)||
        !severities.includes(e.severity)||!valid(e.owner,80))throw Error('Choose a failed check, severity and rework owner');
      part.status='Rework';part.defect=e;defects++;
    }else if(e.action==='repair'){
      if(part.status!=='Rework'||e.checked.length)throw Error('Only open defects can be reworked');
      part.status='Reinspect';
    }else if(e.action==='pass'){
      if(part.status==='Rework'||e.checked.length!==checks.length)throw Error('Record rework and pass every check first');
      if(part.status==='Reinspect'&&e.lot!==part.lot)throw Error('Reinspect the lot recorded during rework');
      part.status='Passed';part.defect=null;
    }else throw Error('Unknown quality action');
    part.lot=e.lot;
    if(!lots.has(e.lot))lots.set(e.lot,new Set());
    lots.get(e.lot).add(e.index+1);
  }
  const passed=components.filter(p=>p.status==='Passed').length;
  const open=components.filter(p=>p.defect);
  return {events,components,passed,defects,open:open.length,critical:open.filter(p=>p.defect.severity==='Critical').length,
    lots:[...lots].map(([lot,indices])=>({lot,parts:[...indices]})),
    complete:!!parts.length&&passed===parts.length&&revision.manifest.validation.status!=='blocked'};
}
export function qualityReport(job,revision,parts){
  return {format:'terratec-workshop-quality',version:1,jobId:job.id,name:job.name,revision:revision.number,
    manifestSha256:revision.manifest.manifestSha256,...qualityState(revision,parts)};
}

export function qualityCsv(report){
  const cell=value=>{
    const text=String(value).replace(/[\r\n\t]/g,' ');
    return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  };
  const rows=report.events.map(e=>{
    const p=report.components[e.index];
    return [report.jobId,report.revision,report.manifestSha256,e.number,e.at,e.index+1,p.name,p.material,
      p.stock,e.lot,e.action,e.actor,e.checked.join(' / '),e.category,e.severity,e.owner,e.note].map(cell).join(',');
  });
  return ['job,revision,manifest,event,utc,component,name,material,stock,lot,action,actor,checks,defect,severity,owner,note',...rows].join('\r\n')+'\r\n';
}
