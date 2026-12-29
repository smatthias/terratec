import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';

function mountPricing(data){
  const el=id=>document.getElementById(id);
  const money=n=>n===null?'Pending':new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  function render(){
    const plan=pricingSensitivity(data[el('vehicle').value],{targetBps:+el('target').value,discountBps:+el('discount').value});
    const t=plan.totals;
    el('metrics').textContent=t.covered+' / '+t.jobs+' costed jobs · '+t.pending+' pending · '+t.belowTarget+
      ' below target · Suggested list-price increase '+money(t.increaseCents)+
      ' · Estimated contribution '+money(t.currentMarginCents)+' → '+money(t.suggestedMarginCents);
    el('rows').replaceChildren();
    for(const r of plan.rows){
      if(el('risks').checked&&r.belowTarget===false)continue;
      const tr=document.createElement('tr');
      for(const value of [r.name,r.site,money(r.listCents),money(r.currentNetCents),money(r.currentMarginCents),
        money(r.suggestedListCents),money(r.increaseCents),money(r.suggestedNetCents),money(r.suggestedMarginCents),
        r.suggestedMarginBps===null?'—':(r.suggestedMarginBps/100).toFixed(2)+'%',
        r.belowTarget===null?'Delivery cost pending':r.belowTarget?'Price review':'Meets target']){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      el('rows').append(tr);
    }
  }
  for(const id of ['vehicle','target','discount','risks'])el(id).onchange=render;
  el('resetPricing').onclick=()=>{el('settings').reset();el('risks').checked=false;render();};
  render();
}

export function pricingPage(data){
  const choices=(values,selected)=>values.map(n=>'<option value="'+n*100+'"'+(n===selected?' selected':'')+'>'+n+'%</option>').join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Pricing sensitivity</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1400px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:#aff7dc}
section{overflow:auto;background:white;margin-top:18px;padding:12px;border-radius:12px}td,th{padding:10px;text-align:left;border-bottom:1px solid #dce5e2;white-space:nowrap}
label{display:inline-block;margin:12px 16px 0 0}select,button{font:inherit;padding:6px}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace</a>
<h1>Pricing sensitivity</h1><p id="metrics"></p></header>
<p>Review quote prices against a contribution target after estimated production and freight costs.
Margin is contribution divided by revenue after discount, before tax. Revenue after discount rounds to the nearest cent, halves upward.
Suggested prices conservatively round up twice and never reduce the original list quote. A positive target needs positive revenue.</p>
<p>Delivery follows the seven-day synthetic plan: one daily departure per workshop, four-hour trips and €120 per trip.
Vehicle loads use sheet-equivalent proxies. Unscheduled jobs have pending freight and pricing suggestions and are excluded from totals.
Vehicle choices may cover different jobs. Existing prices are not changed and acceptance of a higher price is not forecast.</p>
<p>Quoted production costs exclude additional rework, overhead, penalties, tax and collection risk.
This estimates contribution, not actual profit. Saved quotes, jobs and dispatches remain unchanged.</p>
<form id="settings"><label>Vehicle <select id="vehicle"><option value="small">8 sheet equivalents</option><option value="large">16 sheet equivalents</option></select></label>
<label>Margin target <select id="target">${choices([0,10,15,20,25,30,50],15)}</select></label>
<label>Discount <select id="discount">${choices([0,5,10,20,50],0)}</select></label>
<label><input id="risks" type="checkbox"> Only price review or pending</label>
<button id="resetPricing" type="button">Reset</button></form>
<section><table><thead><tr>${['Job','Workshop','Current list','After discount','Current contribution','Suggested list','List increase','Suggested after discount','Suggested contribution','Suggested margin','Status'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody id="rows"></tbody></table></section>
</main><script>${pricingSensitivity.toString()}
${mountPricing.toString()}
mountPricing(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
