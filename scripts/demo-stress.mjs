import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';
import {costStress} from '../shared/cost-stress.mjs';

function mountStress(data){
  const el=id=>document.getElementById(id);
  const money=n=>n===null?'Pending':new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  function render(){
    const report=costStress(data[el('vehicle').value],{productionBps:+el('production').value,
      freightBps:+el('freight').value,targetBps:+el('target').value,discountBps:+el('discount').value});
    const t=report.totals;
    el('metrics').textContent=t.covered+' / '+t.jobs+' costed jobs · '+t.pending+' pending · '+t.lossMaking+
      ' loss-making at current prices · Contribution '+money(t.baselineMarginCents)+' → '+money(t.stressedMarginCents);
    el('bridge').textContent='Contribution decrease '+money(t.lossCents)+' = production cost increase '+
      money(t.productionIncreaseCents)+' + freight increase '+money(t.freightIncreaseCents)+
      '. Suggested list-price increase '+money(t.increaseCents)+'; hypothetical contribution after repricing '+money(t.suggestedMarginCents)+'.';
    el('rows').replaceChildren();
    for(const r of report.rows){
      if(el('risks').checked&&r.stressedMarginCents!==null&&r.stressedMarginCents>=0)continue;
      const tr=document.createElement('tr');
      for(const value of [r.name,r.site,money(r.currentNetCents),money(r.costCents),money(r.stressedCostCents),
        money(r.freightCents),money(r.stressedFreightCents),money(r.baselineMarginCents),money(r.stressedMarginCents),
        money(r.lossCents),money(r.suggestedListCents),money(r.suggestedMarginCents),
        r.freightCents===null?'Delivery cost pending':r.stressedMarginCents<0?'Loss-making':'Non-negative contribution']){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      el('rows').append(tr);
    }
  }
  for(const id of ['vehicle','production','freight','target','discount','risks'])el(id).onchange=render;
  el('resetStress').onclick=()=>{el('settings').reset();render();};
  render();
}

export function stressPage(data){
  const choices=(values,selected)=>values.map(n=>'<option value="'+n*100+'"'+(n===selected?' selected':'')+'>'+n+'%</option>').join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Cost stress testing</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1500px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:#aff7dc}
section{overflow:auto;background:white;margin-top:18px;padding:12px;border-radius:12px}td,th{padding:10px;text-align:left;border-bottom:1px solid #dce5e2;white-space:nowrap}
label{display:inline-block;margin:12px 16px 0 0}select,button{font:inherit;padding:6px}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/margins.html">Margins</a> · <a href="/">Workspace</a>
<h1>Cost stress testing</h1><p id="metrics"></p></header>
<p>Increase estimated production and freight costs while keeping quotes, delivery bookings and the selected job cohort fixed.
Production stress applies to all quoted production costs, including materials, hardware and labour. Freight stress applies to
each job's previously allocated freight. Stressed amounts round per job to the nearest cent, halves upward.</p>
<p>The contribution decrease reconciles to the production and freight increases. Jobs without delivery costs stay pending
and remain outside contribution totals. Changing vehicle size may change the cohort. Suggested prices use the selected
margin target after discount; customer acceptance, actual profit and future cost changes are not forecast.</p>
<p>The synthetic delivery plan uses sheet-equivalent loads, one daily workshop departure for seven calendar days,
four-hour trips and €120 per trip before stress. Production costs exclude additional rework, overhead, penalties,
tax and collection risk. Per-job stressed freight is a valuation estimate, not a recalculated carrier invoice.
Saved jobs, quotes and dispatches remain unchanged.</p>
<form id="settings"><label>Vehicle <select id="vehicle"><option value="small">8 sheet equivalents</option><option value="large">16 sheet equivalents</option></select></label>
<label>Production increase <select id="production">${choices([0,10,20,50,100],10)}</select></label>
<label>Freight increase <select id="freight">${choices([0,25,50,100],25)}</select></label>
<label>Margin target <select id="target">${choices([0,15,25,50],15)}</select></label>
<label>Discount <select id="discount">${choices([0,10],0)}</select></label>
<label><input id="risks" type="checkbox"> Only loss-making or pending</label>
<button id="resetStress" type="button">Reset</button></form>
<p id="bridge"></p><section><table><thead><tr>${['Job','Workshop','Net revenue','Base production','Stressed production','Base freight','Stressed freight','Base contribution','Stressed contribution','Decrease','Suggested list','Suggested contribution','Status'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody id="rows"></tbody></table></section>
</main><script>${pricingSensitivity.toString()}
${costStress.toString()}
${mountStress.toString()}
mountStress(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
