import {createHash} from 'node:crypto';
import {maintenanceForecast} from '../shared/maintenance-forecast.mjs';

export function maintenanceDemo(plan,seed){
  const counters={};
  for(const machine of plan.snapshot.fleet.filter(r=>r.kind==='machine')){
    const digest=createHash('sha256').update(seed+'/'+machine.id).digest();
    counters[machine.id]={machine:digest.readUInt32BE(0)%4800,tool:digest.readUInt32BE(4)%960};
  }
  return maintenanceForecast(plan,counters);
}

const clock=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
const pct=n=>(100*n).toFixed(1)+'%';
const hours=n=>(n/60).toFixed(2)+' h';
const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);

export function maintenancePage({rows,totals:t,assumptions:a}){
  const cards=[['Booked operation',hours(t.booked)],['Threshold reached',t.due],['Proposed visits',t.visits],
    ['No slot',t.due-t.visits],['Still at threshold',t.unresolved],['Expected downtime cost',money(t.beforeCents)],
    ['After visits',money(t.afterCents)],['Visit costs',money(t.visitCents)],['Net expected saving',money(t.netCents)]];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Machine health</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1140px,94%);margin:24px auto}
header,article,details{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}a{color:#aff7dc}
h1{margin:8px 0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.35rem}summary{cursor:pointer}p{margin:6px 0}meter{width:100%;height:22px}
select{font:inherit;padding:6px;color:inherit}article.open{border-left:5px solid #b64c23}article.planned{border-left:5px solid #14846e}
[hidden]{display:none}
</style><main><header>SYNTHETIC DEMO · 23–24 DEC 2026 UTC · <a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace</a>
<h1>Machine health</h1>Illustrative probabilities from simulated wear and bookings. No sensor readings or service instructions.</header>
<section>${cards.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('')}</section>
<details><summary>Forecast assumptions</summary>
<p>Booked minutes count as operating time. Seeded starting counters represent use since the last tool change and service.
The simulated threshold is ${pct(a.threshold)} of ${hours(a.toolLife)} tool life or ${hours(a.serviceInterval)} between visits.
Each workshop has one technician from 07:00 to 20:00. One ${a.serviceMinutes}-minute visit resets both counters.
A machine may reach the threshold again.</p>
<p>The model integrates an hourly hazard of 0.002 + 0.07 × tool wear² + 0.02 × service use² with wear expressed as fractions.
Risk is the chance of at least one failure during booked work. The calculation charges one ${hours(a.downtimeMinutes)} interruption at ${money(a.hourlyCents)}/h and ${money(a.visitCents)} per visit. Proposals leave the production schedule unchanged.</p></details>
<h2>Machines</h2><label>Show <select id="filter"><option value="all">All machines</option><option value="open">Still at threshold</option>
<option value="visit">Proposed visits</option><option value="missing">No service slot</option></select></label> <output id="count"></output>
<section id="machines">${rows.map(r=>{
    const v=r.visit,open=r.booked>0&&r.postWear>=a.threshold;
    const label=v?'Visit '+v.date+' · '+clock(v.startMinute)+'–'+clock(v.endMinute):r.due?'No service slot':'No visit projected';
    return `<article class="${open?'open':v?'planned':''} ${v?'visit':r.due?'missing':''}">
<strong>${r.name}</strong><p>${hours(r.booked)} booked · ${hours(r.start.machine+r.booked)} since service before intervention</p>
<p>Tool wear ${pct(r.toolWear)} · Service use ${pct(r.serviceUse)}</p>
<meter min="0" max="1" high="0.8" optimum="0" aria-label="Projected tool wear" value="${Math.min(r.toolWear,1)}"></meter>
<p>Failure risk ${pct(r.risk)} → ${pct(r.postRisk)}</p>
<p>Downtime cost ${money(r.beforeCents)} → ${money(r.afterCents)}</p>
${r.due?'<p>Threshold '+r.due.date+' · '+clock(r.due.startMinute)+'</p>':''}
<strong>${label}</strong>${v&&open?'<p>Threshold reached again after visit</p>':''}</article>`;
  }).join('')}</section></main>
<script>
const filter=document.getElementById('filter');
filter.onchange=()=>{
  let count=0;
  for(const card of document.querySelectorAll('#machines article')){
    card.hidden=filter.value!=='all'&&!card.classList.contains(filter.value);
    if(!card.hidden)count++;
  }
  document.getElementById('count').textContent=count+' machines';
};
filter.onchange();
</script></html>`;
}
