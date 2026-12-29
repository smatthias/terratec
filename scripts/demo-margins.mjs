import {deliveryDemo} from './demo-delivery.mjs';
import {deliveryMargins} from '../shared/delivery-margins.mjs';

export function marginsDemo(plan,jobs){
  const delivery=deliveryDemo(plan,jobs);
  const quotes=jobs.map(j=>{
    const c=j.revisions.at(-1).quotes[0].costing;
    return {id:j.id,currency:c.pricing.currency,revenueCents:c.totalCents,costCents:c.subtotalCents};
  });
  return {small:deliveryMargins(delivery.small,quotes),large:deliveryMargins(delivery.large,quotes)};
}

function mountMargins(data){
  const el=id=>document.getElementById(id);
  const money=n=>n===null?'Pending':new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  function render(){
    const report=data[el('vehicle').value],t=report.totals;
    el('metrics').textContent=t.covered+' / '+t.jobs+' jobs with delivery costs · '+t.pending+' pending · '+
      t.belowTarget+' below 15% · Estimated contribution '+money(t.marginCents)+' after '+money(t.freightCents)+' freight';
    el('rows').replaceChildren();
    for(const r of report.rows){
      if(el('risks').checked&&r.belowTarget===false)continue;
      const tr=document.createElement('tr');
      for(const value of [r.name,r.site,r.status,money(r.revenueCents),money(r.costCents),money(r.quoteMarginCents),
        money(r.freightCents),money(r.marginCents),r.marginBps===null?'—':(r.marginBps/100).toFixed(2)+'%',
        r.belowTarget===null?'Delivery cost pending':r.belowTarget?'Below target':'Meets target']){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      el('rows').append(tr);
    }
  }
  el('vehicle').onchange=render;el('risks').onchange=render;render();
}

export function marginsPage(data){
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Delivery costs and margins</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1350px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:#aff7dc}
section{overflow:auto;background:white;margin-top:18px;padding:12px;border-radius:12px}td,th{padding:10px;text-align:left;border-bottom:1px solid #dce5e2;white-space:nowrap}
label{display:inline-block;margin:16px 16px 0 0}select{font:inherit;padding:6px}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace</a>
<h1>Delivery costs and margins</h1><p id="metrics"></p></header>
<p>Estimated contribution uses quoted revenue minus quoted materials, hardware and labour, then allocated delivery cost.
Each workshop has one daily 09:00 UTC departure for seven calendar days, including holidays. Only jobs released by
simulated production and quality inspection can depart. Trips take four hours and cost €120 before tax for either vehicle.</p>
<p>Trip costs are allocated by source sheet counts, with every cent reconciled using largest remainders and job ID ties.
Sheet equivalents are synthetic load proxies, not measured cargo capacity. Jobs without a trip keep delivery costs pending
and are excluded from contribution totals. Changing vehicle size may change the covered jobs; compare each job before interpreting totals.</p>
<p>The target is 15% of quoted revenue. These estimates exclude tax, overhead, additional rework costs, late penalties,
and collection risk. No actual profit or cash receipt is recorded. Saved jobs, quotes and dispatches remain unchanged.</p>
<label>Vehicle capacity <select id="vehicle"><option value="small">8 sheet equivalents</option><option value="large">16 sheet equivalents</option></select></label>
<label><input id="risks" type="checkbox"> Only below target or pending</label>
<section><table><thead><tr>${['Job','Workshop','Delivery','Quoted revenue','Quoted cost','Before freight','Freight','After freight','Margin','Target'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody id="rows"></tbody></table></section>
</main><script>${mountMargins.toString()}
mountMargins(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
