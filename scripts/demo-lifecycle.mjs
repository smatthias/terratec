import {checks,qualityState} from '../shared/workshop-quality.mjs';
import {productionParts} from '../shared/production-board.mjs';

const minute=date=>Date.parse(date)/60000;
const iso=t=>new Date(t*60000).toISOString();
const actor='DEMO production';
const note='SYNTHETIC · manufacturing replay';

// Only the generated end-state copies are edited. The clock reads an immutable event history.
export function simulateLifecycle(fleet,jobs){
  const start=minute(fleet.days[0])+360;
  const byId=new Map(jobs.map(j=>[j.id,j]));
  const lines=fleet.rows.map(row=>{
    const job=byId.get(row.jobId),revision=job.revisions.at(-1),{manifest}=revision;
    const slots=row.segments.map(s=>({start:minute(s.date)+s.startMinute,end:minute(s.date)+s.endMinute,
      machine:s.machineId,operator:s.operatorId}));
    const booked=slots.reduce((n,s)=>n+s.end-s.start,0);
    if(booked+row.remainingMinutes!==row.requiredMinutes||slots.some((s,i)=>s.start>=s.end||
      s.start<(i?slots[i-1].end:start)))throw Error('Invalid production bookings');
    const due=minute(row.dueDate)+1440;
    const sheets=manifest.batches.flatMap(b=>b.layout.sheets.map(()=>b.material));
    if(sheets.length!==manifest.summary.sheets)throw Error('Sheet count mismatch');
    return {id:job.id,name:job.name,site:row.site,due,slots,sheets,required:row.requiredMinutes,
      unfilled:row.remainingMinutes,finish:row.remainingMinutes?null:slots.at(-1).end};
  });
  const bench=new Map();
  for(const line of [...lines].sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity))){
    const job=byId.get(line.id),rev=job.revisions.at(-1),f=rev.fulfilment;
    // Begin with the original assignment. Start only when an actual slot opens.
    f.events=f.events.slice(0,1);f.status='assigned';
    function advance(status,t){
      f.status=status;
      f.events.push({number:f.events.length+1,status,actor,note,at:iso(t)});
      job.updatedAt=iso(t);
    }
    if(!line.slots.length)continue;
    advance('in-production',line.slots[0].start);
    if(line.finish===null)continue;
    const parts=productionParts(rev.manifest);
    const defect=parseInt(line.id.slice(0,4),16)%4===0;
    line.inspect=Math.max(bench.get(line.site)??0,line.finish);
    const checkedAt=line.inspect+Math.max(10,parts.length*2);
    rev.quality=[];
    function check(index,action,t){
      const reject=action==='reject';
      rev.quality.push({number:rev.quality.length+1,index,action,actor,at:iso(t),note,
        lot:'DEMO-'+line.id.slice(0,8),checked:action==='pass'?[...checks]:[],
        severity:reject?'Minor':'',category:reject?'Surface and finish':'',owner:reject?actor:''});
    }
    parts.forEach((_,i)=>check(i,defect&&i===0?'reject':'pass',checkedAt));
    if(defect){
      line.reject=checkedAt;
      line.repair=checkedAt+45;
      check(0,'repair',line.repair);
      check(0,'pass',line.repair+10);
    }
    const result=qualityState(rev,parts);
    if(!result.complete||result.open)throw Error('Unresolved quality hold');
    line.passed=defect?line.repair+10:checkedAt;
    line.components=result.passed;
    bench.set(line.site,line.passed);
    advance('completed',line.passed);
    line.arrival=line.passed+240+(parseInt(line.id.slice(4,8),16)%4===0?720:0);
  }
  const end=Math.max(minute(fleet.days.at(-1))+1440,...lines.map(j=>j.arrival??0));
  return {synthetic:true,start,end,lines};
}

// Recompute from the requested minute so jumping backwards cannot double-count stock.
export function lifecycleAt(plan,at){
  if(!Number.isInteger(at)||at<plan.start||at>plan.end)throw Error('Clock outside replay');
  const materials={},totals={sheets:0,defects:0,repaired:0,passed:0,delivered:0,late:0,overdue:0,backlog:0};
  const rows=plan.lines.map(j=>{
    const elapsed=j.slots.reduce((sum,s)=>sum+Math.max(0,Math.min(at,s.end)-s.start),0);
    const active=j.slots.find(s=>s.start<=at&&at<s.end);
    const consumed=Math.max(0,Math.min(j.sheets.length,Math.ceil((elapsed-30)/32)));
    for(const material of j.sheets.slice(0,consumed))materials[material]=(materials[material]??0)+1;
    totals.sheets+=consumed;
    let state=active?'Machining':elapsed?'Between shifts':'Queued';
    if(j.unfilled&&at>=(j.slots.at(-1)?.end??j.due))state='Awaiting capacity';
    if(j.finish!==null&&at>=j.finish)state='Inspection queue';
    if(at>=j.inspect)state='Inspecting';
    if(at>=j.reject){state='Rework';totals.defects++;}
    if(at>=j.repair){state='Reinspection';totals.repaired++;}
    if(at>=j.passed){state='In transit';totals.passed++;}
    if(at>=j.arrival){
      state='Delivered';totals.delivered++;
      if(j.arrival>=j.due)totals.late++;
    }else if(at>=j.due)totals.overdue++;
    if(state==='Awaiting capacity')totals.backlog++;
    return {id:j.id,name:j.name,site:j.site,state,elapsed,required:j.required,consumed,
      machine:active?.machine,operator:active?.operator,due:j.due,
      arrival:state==='Delivered'?j.arrival:null,late:Math.min(at,j.arrival??at)>=j.due};
  });
  return {at,rows,totals,materials};
}

function mountClock(plan){
  const el=id=>document.getElementById(id);
  const slider=el('minute');
  const stamp=t=>new Date(t*60000).toISOString().slice(5,16).replace('T',' ');
  let timer=null;
  function pause(){
    clearInterval(timer);timer=null;el('play').textContent='Play';
  }
  function draw(t){
    const time=Math.max(plan.start,Math.min(plan.end,t));
    if(time===plan.end)pause();
    slider.value=time;
    const {rows,totals,materials}=lifecycleAt(plan,time);
    el('clock').textContent=stamp(time)+' UTC';
    for(const key of Object.keys(totals))el(key).textContent=totals[key];
    el('materials').textContent=Object.entries(materials).map(([m,n])=>m+' × '+n).join(' · ')||'No stock issued yet';
    const list=el('jobs');
    list.replaceChildren();
    for(const r of rows){
      if(el('attention').checked&&!r.late&&!['Rework','Reinspection','Awaiting capacity'].includes(r.state))continue;
      const item=document.createElement('article');
      const add=(tag,value)=>{
        const child=document.createElement(tag);child.textContent=value;item.append(child);return child;
      };
      add('b',r.name+' · '+r.site);
      add('strong',r.state+(r.late?(r.arrival?' · late':' · overdue'):''));
      const bar=add('progress','');
      bar.max=r.required;bar.value=r.elapsed;bar.setAttribute('aria-label',r.name+' machining');
      add('span',r.elapsed+' / '+r.required+' min · '+r.consumed+' sheets');
      add('span','Due '+stamp(r.due-1)+(r.arrival?' · Arrived '+stamp(r.arrival):''));
      if(r.machine)add('small',r.machine+' · '+r.operator);
      if(r.late||r.state==='Rework')item.className='risk';
      list.append(item);
    }
    if(!list.children.length)list.textContent='No matching jobs at this time.';
  }
  slider.min=plan.start;slider.max=plan.end;
  slider.oninput=()=>{pause();draw(+slider.value);};
  el('play').onclick=()=>{
    if(timer!==null)return pause();
    if(+slider.value===plan.end)draw(plan.start);
    el('play').textContent='Pause';
    timer=setInterval(()=>draw(+slider.value+Number(el('speed').value)),250);
  };
  el('reset').onclick=()=>{pause();draw(plan.start);};
  el('finish').onclick=()=>draw(plan.end);
  el('attention').onchange=()=>draw(+slider.value);
  const milestones=plan.lines.flatMap(j=>[j.inspect,j.reject,j.repair,j.passed,j.arrival,
    ...j.slots.flatMap(s=>[s.start,s.end])]).filter(Number.isInteger).sort((a,b)=>a-b);
  el('next').onclick=()=>{pause();draw(milestones.find(t=>t>+slider.value)??plan.end);};
  draw(plan.start);
}

export function lifecyclePage(plan){
  const metrics={sheets:'Sheets used',defects:'Defects',repaired:'Repairs',passed:'Jobs passed',delivered:'Delivered',
    late:'Delivered late',overdue:'Still overdue',backlog:'Awaiting capacity'};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Production replay</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f0f4f2;color:#12383b;font:16px/1.5 system-ui}
main{width:min(1100px,94%);margin:24px auto}header{background:#113941;color:white;border-radius:16px;padding:24px}
a{color:#a7f5de}h1{font-size:clamp(24px,5vw,44px);margin:10px 0}
header small{color:#ffdc88;letter-spacing:.08em;font-weight:700}
nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}button,select{font:inherit;background:white;color:#113941;border:none;border-radius:8px;padding:8px;cursor:pointer}
#minute{display:block;width:100%;margin:16px 0;accent-color:#e3b24a}
#clock{font-variant-numeric:tabular-nums;font-weight:bold}
.grid,#jobs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:10px;margin:18px 0}
#jobs{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))}
article{background:white;border-radius:10px;padding:14px;display:grid;gap:5px;font-size:14px}
.grid b{font-size:24px}.risk{border-left:5px solid #c24e23}.risk strong{color:#9e3715}
progress{width:100%;accent-color:#168372}strong{color:#156a60}
</style><main><header><small>SYNTHETIC DEMO · DECEMBER 2026</small><h1>Production replay</h1>
<nav><button id="play">Play</button><button id="next">Next event</button><button id="reset">Reset</button><button id="finish">End</button>
<select aria-label="Minutes per second" id="speed"><option value="1">4 min/s</option><option value="15" selected>60 min/s</option><option value="60">240 min/s</option></select>
<output id="clock"></output></nav>
<input id="minute" aria-label="Simulation minute" type="range" step="1">
<a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace with final job records</a></header>
<div class="grid">${Object.entries(metrics).map(([key,label])=>`<article>${label}<b id="${key}"></b></article>`).join('')}</div>
<p id="materials"></p>
<label><input type="checkbox" id="attention"> Show rework, delays and capacity holds only</label>
<div id="jobs"></div>
<p>Replay uses the original reservations. Moving the clock does not change saved jobs. Due dates end at midnight UTC. Repairs use a separate finishing bench.</p>
</main><script>${lifecycleAt.toString()}
${mountClock.toString()}
mountClock(${JSON.stringify(plan).replaceAll('<','\\u003c')});</script></html>`;
}
