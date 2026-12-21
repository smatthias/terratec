import {filterJobs} from './job-register.mjs';

export const lanes=['blocked','planned','reviewed','assigned','in-production','completed','cancelled'];
const active=job=>['assigned','in-production'].includes(job.workflowState);
export function productionBoard(jobs,day,reservations=null){
  const closed=job=>['completed','cancelled'].includes(job.workflowState);
  const items=filterJobs(jobs,{sort:'due'}).map(job=>{
    const slots=reservations?.filter(r=>r.jobId===job.id&&r.date===day)??null;
    const minutes=slots?.reduce((sum,r)=>sum+r.endMinute-r.startMinute,0)??null;
    const deadline=closed(job)?'':!job.dueDate?'Undated':job.dueDate<day?'Overdue':job.dueDate===day?'Due on date':'Upcoming';
    return {...job,minutes,deadline};
  });
  const running=items.filter(active);
  return {
    active:running.length,overdue:items.filter(j=>j.deadline==='Overdue').length,
    due:items.filter(j=>j.deadline==='Due on date').length,
    sheets:running.reduce((sum,j)=>sum+j.summary.sheets,0),
    reserved:reservations===null?null:items.reduce((sum,j)=>sum+j.minutes,0),
    lanes:lanes.map(state=>({state,jobs:items.filter(j=>j.workflowState===state)}))
  };
}

export function productionParts(manifest){
  const rows=[];
  for(const batch of manifest.batches){
    const material=batch.materialLabel+' · '+Number((batch.thickness*1000).toFixed(3))+' mm';
    for(const sheet of batch.layout.sheets)for(const p of sheet.panels)
      rows.push({name:p.cabinetName+' / '+p.part,material,stock:'B'+batch.number+' · sheet '+sheet.number,
        size:p.width+' × '+p.height+' mm',placed:true});
    for(const p of batch.layout.unplaced)
      rows.push({name:p.cabinetName+' / '+p.part,material,stock:'Unplaced',size:p.length+' × '+p.width+' mm',placed:false});
  }
  for(const group of manifest.profiles??[])for(const p of group.pieces)
    rows.push({name:p.itemName+' / '+p.part,material:group.label,stock:'Profile',size:p.lengthMm+' mm',placed:true});
  return rows;
}

export function quoteBreakdown(revision){
  const quote=revision.quotes?.at(-1),c=quote?.costing;
  if(!c||c.sourceSha256!==revision.manifest.sourceSha256||c.revision!==revision.number)return [];
  const money=new Intl.NumberFormat('en',{style:'currency',currency:c.pricing.currency});
  return [['Latest quote',quote.lifecycle?.status??'draft'],['Handles',String(c.handles)],
    ['Labour time',c.labourMinutes+' min'],...[
      ['Sheets',c.materialCents],['Profiles',c.profiles?.totalCents??0],['Hardware',c.hardwareCents],
      ['Edging',c.edging?.totalCents??0],['Labour',c.labourCents],['Markup',c.markupCents],
      ['Total before tax',c.totalCents]
    ].map(([label,value])=>[label,money.format(value/100)])];
}

export function inspectionKey(jobId,revision){
  return 'terratec:inspection:v1:'+JSON.stringify([jobId,revision.number,revision.manifest.manifestSha256]);
}
function validate(entry,parts){
  const {index,actor,at,outcome,note}=entry;
  if(!Number.isInteger(index)||!parts[index]?.placed||!['passed','rejected'].includes(outcome)||
     typeof actor!=='string'||!actor.trim()||actor.length>80||typeof note!=='string'||note.length>500||
     (outcome==='rejected'&&!note.trim())||typeof at!=='string'||!Number.isFinite(Date.parse(at)))
    throw Error('Invalid inspection. Provide an inspector and a reason for rejection.');
}
export function readInspections(raw,parts){
  const events=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(events)||events.length>5000)throw Error('Invalid inspection history');
  const latest=new Map();
  for(const event of events){validate(event,parts);latest.set(event.index,event);}
  const passed=[...latest.values()].filter(e=>e.outcome==='passed').length;
  return {events,latest,passed,rejected:latest.size-passed};
}
export function saveInspection(storage,key,raw,parts,event){
  const {events}=readInspections(raw,parts);
  validate(event,parts);
  if(events.length>=5000)throw Error('Inspection history is full');
  if(storage.getItem(key)!==raw)throw Error('Inspection history changed. Reload inspections first.');
  const next=JSON.stringify([...events,event]);
  storage.setItem(key,next);
  return next;
}

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function productionSheet(name,revision,history){
  const {manifest:m,fulfilment:f}=revision;
  const rows=productionParts(m).map((part,i)=>[i+1,part.name,part.material,part.stock,part.size,
    history.latest.get(i)?.outcome??'Unchecked']);
  function table(headers,lines){
    return '<table><thead><tr>'+headers.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+
      lines.map(line=>'<tr>'+line.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  }
  const costs=quoteBreakdown(revision);
  return '<!doctype html><meta charset="utf-8"><title>Workshop sheet</title>'+
    '<style>body{font:14px system-ui;color:#122d39;margin:4%;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px;border-bottom:1px solid #abc}tr{break-inside:avoid}h2{break-after:avoid}@page{size:A4 landscape}</style>'+
    '<h1>'+escape(name)+' · r'+revision.number+'</h1><p>'+escape(f?.workshop??'Unassigned')+' · '+escape(f?.status??revision.status)+
    ' · Due '+escape(f?.dueDate||'unset')+'</p><p>Manifest '+escape(m.manifestSha256)+'</p>'+
    '<h2>Validation · '+escape(m.validation.status)+'</h2>'+m.validation.issues.map(i=>'<p>'+escape(i.message)+'</p>').join('')+
    '<p>Local inspection notes only. This sheet does not authorize production.</p>'+
    '<h2>Component list</h2>'+table(['#','Part','Material','Stock','Layout size','Inspection'],rows)+
    '<h2>Saved pricing</h2>'+(costs.length?table(['Item','Value'],costs):'No matching quote')+
    '<h2>Inspection history</h2>'+table(['Part #','Time','Inspector','Result','Notes'],
      history.events.map(e=>[e.index+1,e.at,e.actor,e.outcome,e.note]));
}
