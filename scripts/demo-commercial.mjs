import {salesTotals} from '../shared/sales.mjs';
import {profitability} from '../shared/order-costs.mjs';
import {quoteRegister} from '../shared/quote-register.mjs';

const plus=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);

// A fixed opening snapshot. Only posted payments belong in the workspace ledger.
export function commercialSnapshot(jobs,day){
  const sources=new Map(jobs.map(j=>[j.id,j.revisions[0]]));
  const invoices=[],orders=[];
  const rows=quoteRegister(jobs).map(q=>{
    const rev=sources.get(q.jobId),c=rev.quotes[0].costing;
    const costCents=c.subtotalCents;
    if(q.status!=='accepted')return {...q,costCents,order:null};
    const {jobId,revision,quoteId,sourceSha256,currency,totalCents}=q;
    const index=orders.length,number=String(index+1).padStart(3,'0');
    const createdAt=new Date(Date.parse(q.createdAt)+210000).toISOString();
    const order={id:'DEMO-SO-'+number,jobId,revision,quoteId,sourceSha256,currency,totalCents,costCents,
      ...salesTotals({...q,costCents},index%3===0?500:0,1900),createdAt,paid:0,payments:[]};
    const issued=createdAt.slice(0,10),due=plus(issued,30);
    const deposit=Math.round(order.total*0.3);
    const pay=(amount,at,ref)=>{
      order.payments.push({amount,at,reference:order.id+'-'+ref});
      order.paid+=amount;
    };
    pay(deposit,createdAt,'deposit');
    const completed=rev.fulfilment.status==='completed';
    if(completed){
      const repairMinutes=rev.quality?.some(e=>e.action==='repair')?55:0;
      const values={materials:c.materialCents,hardware:c.hardwareCents,other:800,
        labourMinutes:c.labourMinutes+(index%4)*15+repairMinutes,labourRate:c.pricing.labourHourlyCents,
        machineMinutes:rev.manifest.summary.sheets*32,machineRate:1800,targetBps:1500};
      order.costHistory=[{values,note:'SYNTHETIC production cost',at:rev.fulfilment.events.at(-1).at}];
      if(index%3!==0&&due<=day)pay(order.total-deposit,due+'T12:00:00.000Z','balance');
    }
    const balance=order.total-order.paid;
    invoices.push({number:'DEMO-INV-'+number,customer:q.customer,reference:q.reference,issued,due,
      deposit,balance,status:!balance?'Paid':due<day?'Overdue':'Open',
      expectedCost:completed?0:costCents,orderId:order.id});
    orders.push(order);
    return {...q,costCents,order};
  });
  const report=profitability(rows);
  const items=invoices.map(inv=>({...inv,...report.orders.find(o=>o.orderId===inv.orderId)}));
  const overdue=items.reduce((sum,i)=>sum+(i.status==='Overdue'?i.balance:0),0);
  return {orders,snapshot:{day,synthetic:true,summary:report.currencies[0],items,overdue,
    base:forecast(items,day,false),stress:forecast(items,day,true)}};
}

export function forecast(items,day,stress){
  const weeks=Array.from({length:6},(_,i)=>({end:plus(day,7*(i+1)),receipts:0,costs:0}));
  for(const item of items){
    // Remaining production spend is assumed payable in week one.
    weeks[0].costs+=item.expectedCost;
    if(!item.balance||stress&&item.due<day)continue;
    const expected=item.due<day?plus(day,14):plus(item.due,stress?14:0);
    const week=weeks.find(w=>w.end>=expected);
    if(week)week.receipts+=item.balance;
  }
  let cumulative=0;
  return weeks.map(w=>({...w,net:w.receipts-w.costs,cumulative:cumulative+=w.receipts-w.costs}));
}

export function commercialPage({day,summary:s,items,overdue,base,stress},business=false){
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const metrics=[
    ['Quote conversion',s.orders+' / '+s.quotes+' · '+s.conversion.toFixed(1)+'%'],
    ['Invoiced incl. tax',money(s.gross)],['Received',money(s.paid)],
    ['Outstanding',money(s.balance)],['Of which overdue',money(overdue)],
    ['Production cost · '+s.recorded+' completed',money(s.actualCost)],
    ['Profit on completed work',money(s.actualProfit)],
    ['Completed margin',s.coveredNet?(100*s.actualProfit/s.coveredNet).toFixed(1)+'%':'—']
  ];
  const table=(labels,rows)=>'<div class="scroll"><table><thead><tr>'+
    labels.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
  const cells=values=>values.map(v=>'<td>'+escape(v)+'</td>').join('');
  const series=weeks=>table(['Week ending','Receipts','Production spend','Net change','Cumulative'],
    weeks.map(w=>'<tr>'+cells([w.end,...[w.receipts,w.costs,w.net,w.cumulative].map(money)])+'</tr>').join(''));
  const invoices=table(['Invoice / Quote','Customer','Issued','Due','Status','Net','Tax','Gross','Deposit','Paid to date','Balance','Cost','Profit'],
    items.map(i=>'<tr class="'+i.status+'">'+cells([i.number+' / '+i.reference,i.customer,i.issued,i.due,i.status,
      ...[i.net,i.tax,i.gross,i.deposit,i.paid,i.balance].map(money),
      i.recordedAt?money(i.cost):'Pending',i.recordedAt?money(i.profit):'Pending'])+'</tr>').join(''));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Commercial simulation</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1140px,94%);margin:24px auto}
header,article,.scroll{background:white;border-radius:12px;padding:14px}header{background:#113941;color:white;padding:22px}
a{color:#aff7dc}small{color:#ffd785;font-weight:bold}h1{margin:8px 0}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.45rem}.scroll{overflow:auto;margin-top:12px}table{width:100%;border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}
td,th{text-align:right;padding:8px;border-bottom:1px solid #dae5e2}th:first-child,td:first-child{text-align:left}
.Overdue{background:#fff1df;color:#8f3011}input{accent-color:#147365}
#stress:checked~#normal,#stress:not(:checked)~#delayed,#arrears:checked~.scroll tbody tr:not(.Overdue){display:none}
</style><main><header><small>SYNTHETIC DEMO · ${day} UTC</small><h1>Orders and cash flow</h1>
<a href="/">Sales workspace</a> · ${business?'<a href="/business.html">Business scenarios</a>':'<a href="/portfolio.html">Customer portfolios</a>'}</header>
<section>${metrics.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('')}</section>
<h2>Six-week cash movement</h2>
<p>Base case collects overdue balances in week two and other balances on their due dates. Both cases pay estimated costs for unfinished orders in week one. Excludes opening cash, tax remittances and new orders.</p>
<input id="stress" type="checkbox"> <label for="stress">Delay current receipts by 14 days and exclude overdue collections</label>
<div id="normal">${series(base)}</div><div id="delayed">${series(stress)}</div>
<h2>Invoice schedule</h2>
<p>30% paid upfront, remainder due after 30 days. Prices include any discount before simulated 19% tax. Profit uses net sales less recorded production costs.</p>
<input id="arrears" type="checkbox"> <label for="arrears">Only overdue invoices</label>${invoices}
<p>Initial snapshot only. Changes in the workspace do not update this page. No invoices are sent or payments processed.</p></main></html>`;
}
