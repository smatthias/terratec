import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';
import {scenarioComparison} from '../shared/scenario-comparison.mjs';

function mountComparison(data){
  const el=id=>document.getElementById(id);
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  function appendRow(parent,values){
    const tr=document.createElement('tr');
    for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td);}
    parent.append(tr);
  }
  function render(){
    const report=scenarioComparison(data,{targetBps:+el('target').value});
    el('metrics').textContent=report.commonIds.length+' / '+report.jobs+' jobs in every comparison · '+
      (report.jobs-report.commonIds.length)+' excluded · Four vehicle and discount choices';
    el('empty').hidden=report.commonIds.length>0;
    el('comparisons').replaceChildren();
    for(const s of report.scenarios){
      const t=s.totals;
      appendRow(el('comparisons'),[s.capacity+' units',s.discountBps/100+'%',s.covered,s.pending,t.jobs,
        ...['freightCents','currentNetCents','currentMarginCents','suggestedNetCents','suggestedMarginCents','increaseCents'].map(k=>money(t[k])),t.belowTarget]);
    }
    el('coverage').replaceChildren();
    for(const r of report.coverage){
      if(el('excluded').checked&&r.group==='Common')continue;
      appendRow(el('coverage'),[r.name,r.site,r.group,r.smallStatus,r.largeStatus]);
    }
    el('details').replaceChildren();
    const selected=report.scenarios.find(s=>s.id===el('scenario').value);
    for(const r of selected.rows)appendRow(el('details'),[r.name,r.site,money(r.freightCents),money(r.currentNetCents),
      money(r.currentMarginCents),money(r.suggestedListCents),money(r.suggestedNetCents),money(r.suggestedMarginCents)]);
  }
  for(const id of ['target','scenario','excluded'])el(id).onchange=render;
  el('resetComparison').onclick=()=>{el('settings').reset();render();};
  render();
}

export function comparisonPage(data){
  const heads=labels=>'<thead><tr>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead>';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Scenario comparison</title><style>
body{margin:0;background:#edf3f1;color:#12383b;font:16px/1.5 system-ui}main{width:min(1450px,94%);margin:24px auto}
header{background:#103b43;color:white;padding:24px;border-radius:12px}a{color:#aff7dc}
section{overflow:auto;background:white;margin-top:18px;padding:12px;border-radius:12px}td,th{padding:10px;text-align:left;border-bottom:1px solid #dce5e2;white-space:nowrap}
label{display:inline-block;margin:12px 16px 0 0}select,button{font:inherit;padding:6px}[hidden]{display:none}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/margins.html">Margins</a> · <a href="/">Workspace</a>
<h1>Scenario comparison</h1><p id="metrics"></p></header>
<p>Compare eight- and sixteen-unit vehicles at 0% and 10% discounts using only jobs with delivery costs in both vehicle plans.
The quoted production costs and job identities must match. Full-plan coverage counts remain visible; every money total below covers only the common jobs.</p>
<p>Freight retains its allocation from the original full-fleet plan. Excluding jobs from this report does not remove trips or recalculate freight.
Suggested quote prices meet the selected contribution target after discount using batch 7's cent rounding. Higher prices are hypothetical;
customer acceptance and actual profit are not forecast. No automatic winner is selected.</p>
<p>The original synthetic delivery assumptions apply: one daily trip per workshop over seven calendar days, four-hour trips,
€120 per trip and sheet-equivalent load proxies. Quoted costs exclude additional rework, overhead, penalties, tax and collection risk.
Saved jobs, quotes and dispatches remain unchanged.</p>
<form id="settings"><label>Margin target <select id="target">${[0,10,15,20,25,30,50].map(n=>'<option value="'+n*100+'"'+(n===15?' selected':'')+'>'+n+'%</option>').join('')}</select></label>
<label>Job details <select id="scenario">${[['small',8],['large',16]].flatMap(([key,n])=>[0,1000].map(d=>'<option value="'+key+'-'+d+'">'+n+' units · '+d/100+'% discount</option>')).join('')}</select></label>
<label><input id="excluded" type="checkbox" checked> Only excluded jobs in coverage list</label>
<button id="resetComparison" type="button">Reset</button></form>
<p id="empty" hidden>No common costed jobs. The zero totals do not establish any financial advantage.</p>
<h2>Same-job comparison</h2><section><table>${heads(['Vehicle','Discount','All costed','All pending','Common jobs','Allocated freight','Current net revenue','Current contribution','Suggested net revenue','Suggested contribution','List increase','Below target'])}<tbody id="comparisons"></tbody></table></section>
<h2>Coverage and exclusions</h2><section><table>${heads(['Job','Workshop','Coverage','8-unit delivery','16-unit delivery'])}<tbody id="coverage"></tbody></table></section>
<h2>Selected scenario · common jobs only</h2><section><table>${heads(['Job','Workshop','Freight','Current net revenue','Current contribution','Suggested list','Suggested net revenue','Suggested contribution'])}<tbody id="details"></tbody></table></section>
</main><script>${pricingSensitivity.toString()}
${scenarioComparison.toString()}
${mountComparison.toString()}
mountComparison(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
