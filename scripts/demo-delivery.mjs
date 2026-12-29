import {simulateLifecycle} from './demo-lifecycle.mjs';
import {deliveryPlan} from '../shared/delivery-plan.mjs';

export function deliveryDemo(plan,jobs){
  // Quality simulation edits its input jobs; preserve the saved fleet fixtures.
  const replay=simulateLifecycle(plan.snapshot,structuredClone(jobs));
  const start=Math.floor(replay.start/1440)*1440;
  return {start,small:deliveryPlan(replay.lines,{start,capacity:8}),large:deliveryPlan(replay.lines,{start,capacity:16})};
}

function mountDelivery(data){
  const el=id=>document.getElementById(id);
  const when=n=>n===null?'—':new Date(n*60000).toISOString().slice(0,16).replace('T',' ');
  function render(){
    const plan=data[el('vehicle').value];
    const t=plan.totals;
    el('metrics').textContent=t.scheduled+' / '+t.jobs+' scheduled · '+t.late+' late · '+t.unassigned+
      ' unassigned · '+t.trips+' trips · €'+(t.cents/100).toFixed(2)+' · '+
      (t.capacity?Math.round(t.load/t.capacity*100):0)+'% load utilization';
    el('rows').replaceChildren();
    for(const r of plan.rows){
      if(el('risks').checked&&r.reason==='On time')continue;
      const tr=document.createElement('tr');
      for(const value of [r.name,r.site,r.load,when(r.ready),when(r.departure),when(r.arrival),when(r.due),r.reason]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      el('rows').append(tr);
    }
  }
  el('vehicle').onchange=render;el('risks').onchange=render;render();
}

export function deliveryPage(data){
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Delivery planning</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1200px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:#aff7dc}
section{overflow:auto;background:white;margin-top:18px;padding:12px;border-radius:12px}td,th{padding:10px;text-align:left;border-bottom:1px solid #dce5e2;white-space:nowrap}
label{display:inline-block;margin:16px 16px 0 0}select{font:inherit;padding:6px}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace</a>
<h1>Delivery planning</h1><p id="metrics"></p></header>
<p>One vehicle per workshop, one departure daily at 09:00 UTC for seven calendar days, including holidays.
Each trip takes four hours and costs €120 before tax for either vehicle. Loads use source sheet counts as synthetic
flat-pack equivalents. They are not cargo volume, weight or a vehicle fit check. Jobs stay together and within their workshop.
Earliest due dates take priority; smaller jobs may fill space when an earlier job does not fit.</p>
<p>Dispatch waits for simulated production and quality inspection, including rework. Due dates are exclusive midnight UTC.
This compares planning assumptions; it does not calculate routes, contact carriers, save dispatches or confirm delivery.</p>
<label>Vehicle capacity <select id="vehicle"><option value="small">8 sheet equivalents</option><option value="large">16 sheet equivalents</option></select></label>
<label><input id="risks" type="checkbox"> Only late or unassigned jobs</label>
<section><table><thead><tr>${['Job','Workshop','Load','Quality passed UTC','Departure UTC','Arrival UTC','Due UTC','Status'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody id="rows"></tbody></table></section>
</main><script>${mountDelivery.toString()}
mountDelivery(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
