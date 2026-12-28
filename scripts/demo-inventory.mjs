import {createHash} from 'node:crypto';
import {inventoryPlan,inventoryAt,dateAfter} from '../shared/inventory-plan.mjs';

export function inventoryDemo({snapshot},jobs,seed){
  const start=dateAfter(snapshot.days[0],-2);
  const plans=[];
  for(const site of new Set(snapshot.rows.map(r=>r.site))){
    const items=new Map();
    for(const row of snapshot.rows.filter(r=>r.site===site)){
      const rev=jobs.find(j=>j.id===row.jobId).revisions.at(-1);
      const date=row.segments[0]?.date??row.dueDate;
      for(const batch of rev.manifest.batches){
        const {stockLengthMm:l,stockWidthMm:w,stockAllowRotation}=batch.layout.stock;
        const sku=batch.material+' '+l+' × '+w+' × '+batch.thickness*1000+' mm'+(stockAllowRotation?'':' grain locked');
        const unitCents=rev.quotes[0].costing.lines.find(q=>q.batch===batch.number).unitCents;
        if(!items.has(sku))items.set(sku,{sku,unitCents,requests:[]});
        items.get(sku).requests.push({date,quantity:batch.layout.sheets.length,job:row.name,unbooked:!row.segments.length});
      }
    }
    const suppliers=[['Bulk',4,4,91,1800],['Regional',2,2,99,2400],['Local',1,1,112,800]]
      .map(([name,days,pack,rate,delivery])=>({name,days,pack,rate,delivery,offers:[]}));
    const moves=[],minimums=[];
    for(const {sku,unitCents} of items.values()){
      const [a,b]=createHash('sha256').update(seed+site+sku).digest();
      if(a%10)moves.push({sku,delta:a%10,reference:'Opening count',at:start+'T00:00:00Z'});
      minimums.push({sku,qty:2});
      for(const s of suppliers)s.offers.push({sku,pack:s.pack,days:s.days+(b%2),cents:Math.round(unitCents*s.pack*s.rate/100)});
    }
    plans.push({site,...inventoryPlan(start,[...items.values()],{version:1,suppliers,moves,minimums})});
  }
  return {start,deadline:snapshot.days.at(-1),end:dateAfter(start,8),plans};
}

function mountInventory(data){
  const el=id=>document.getElementById(id);
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const add=(parent,tag,text)=>{
    const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
  };
  function render(){
    const policy=el('policy').value,delay=+el('delay').value;
    const date=dateAfter(data.start,+el('day').value);
    const {rows,totals}=inventoryAt(data.plans,date,policy,delay);
    el('when').textContent=date+' UTC';
    el('delay').disabled=policy==='none';
    for(const [key,n] of Object.entries(totals))el(key).textContent=['value','spend'].includes(key)?money(n):n;
    for(const key of ['cheapest','timely']){
      const result=inventoryAt(data.plans,data.deadline,key,delay).totals;
      el(key).textContent=money(result.spend)+' · '+result.backlog+' sheets short';
    }
    const list=el('stockList');
    list.replaceChildren();
    for(const r of rows){
      if(el('short').checked&&!r.backlog)continue;
      const card=add(list,'details','');
      if(r.backlog)card.className='risk';
      const head=add(card,'summary','');
      add(head,'strong',r.site+' · '+r.sku);
      add(head,'span',r.stock+' in stock · '+r.backlog+' short');
      add(card,'p','Opening '+r.opening+' · Received '+r.received+' · Issued '+r.issued+' · Value '+money(r.value));
      add(card,'p','Demand '+r.need+' · Reserve '+r.min+' · Reorder need '+r.buy+
        (r.firstShortage?' · First shortage without supply '+r.firstShortage:''));
      add(card,'p',r.supplier?r.supplier+' · '+r.ordered+' sheets · Expected '+r.eta:'No order planned');
      add(card,'strong','Supplier offers before delivery');
      const offers=add(card,'ul','');
      for(const o of r.offers)add(offers,'li',o.name+' · '+o.packs+' packs × '+o.pack+' · '+money(o.cost)+
        ' · '+o.days+' days · '+money(o.delivery)+' delivery per workshop order');
      add(card,'strong','Sheet requests');
      const requests=add(card,'ul','');
      for(const q of r.requests)add(requests,'li',q.date+' · '+q.job+' · '+q.quantity+(q.unbooked?' (unbooked)':''));
    }
    if(!list.children.length)list.textContent='No outstanding shortages on this date.';
  }
  for(const key of ['policy','delay','short'])el(key).onchange=render;
  el('day').oninput=render;
  el('resetPlan').onclick=()=>{el('settings').reset();el('short').checked=false;render();};
  render();
}

export function inventoryPage(data){
  const metrics={opening:'Opening sheets',ordered:'Ordered',received:'Received',issued:'Issued',stock:'On hand',
    backlog:'Currently short',late:'Missed original date',value:'Stock value',spend:'Planned spend'};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Inventory and suppliers</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1120px,94%);margin:24px auto}
header,article,details,form{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}a{color:#aff7dc}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr));gap:10px;margin:16px 0}
form,summary{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
details,form{margin-top:12px}summary{cursor:pointer}select,button{padding:7px;font:inherit;color:inherit}
input{accent-color:#147365}b{display:block;font-size:1.28rem;font-variant-numeric:tabular-nums}.risk{border-left:5px solid #bd501e}
</style><main><header>SYNTHETIC DEMO · <a href="/fleet.html">Fleet plan</a> · <a href="/">Workspace</a>
<h1>Inventory and suppliers</h1>Simulated sheet movements. No purchases are sent or saved.</header>
<form id="settings"><label>Order plan <select id="policy"><option value="timely">Delivery first</option>
<option value="cheapest">Lowest cost</option><option value="none">No orders</option></select></label>
<label>Extra delay <select id="delay"><option value="0">None</option><option value="1">1 day</option>
<option value="2">2 days</option><option value="3">3 days</option></select></label>
<label>Day <input id="day" type="range" min="0" max="8" value="3"> <output id="when"></output></label>
<button type="button" id="resetPlan">Reset</button></form>
<section>${Object.entries(metrics).map(([id,label])=>'<article>'+label+'<b id="'+id+'"></b></article>').join('')}</section>
<h2>Comparison at ${data.deadline}</h2><section>
<article>Lowest cost<b id="cheapest"></b></article><article>Delivery first<b id="timely"></b></article></section>
<p>Orders start on ${data.start}. Extra delay applies after supplier selection. Purchases include delivery before tax.
Stock uses quoted sheet prices. Requests use the first booked day or the job due date if unbooked.
Late receipts clear outstanding requests without erasing missed dates.</p>
<h2>Workshop stock</h2><label><input id="short" type="checkbox"> Only current shortages</label>
<div id="stockList"></div></main><script>${inventoryAt.toString()}
${dateAfter.toString()}
${mountInventory.toString()}
mountInventory(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
