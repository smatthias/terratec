const iso=minute=>new Date(minute*60000).toISOString();

// Join by identity because the fleet and sales register sort jobs differently.
export function businessReport(jobs,links,recovery,lifecycle,sales){
  const cases=jobs.map(job=>{
    const rev=job.revisions[0],quote=rev.quotes[0],decision=quote.lifecycle.status;
    const link=links.find(l=>l.job===job.id);
    const line=lifecycle.lines.find(l=>l.id===job.id);
    const booking=recovery.rows.find(r=>r.jobId===job.id);
    const invoice=sales.snapshot.items.find(i=>i.quoteId===quote.id);
    const order=sales.orders.find(o=>o.jobId===job.id);
    const accepted=decision==='accepted';
    if([line,booking,invoice,order].some(record=>!!record!==accepted)||
      link.customer!==quote.details.customerId||link.quote!==quote.id||
      (accepted&&(invoice.orderId!==order.id||booking.unfilled!==line.unfilled||
        !!line.arrival!==(rev.fulfilment.status==='completed'))))throw Error('Inconsistent demo case');
    const events=[];
    const add=(at,label)=>events.push({at,label});
    add(link.enquiry,'Customer enquiry');
    add(job.createdAt,'Design submitted');
    add(rev.review.reviewedAt,'Design reviewed');
    for(const e of quote.lifecycle.events)add(e.at,'Quote '+e.status);
    if(accepted){
      add(order.createdAt,order.id+' · '+invoice.number);
      order.payments.forEach((p,i)=>add(p.at,i?'Balance collected':'Deposit collected'));
      if(line.slots.length)add(iso(line.slots[0].start),'Production started');
      if(booking.lost){
        const e=recovery.events.find(e=>e.site===booking.site);
        add(iso(Date.parse(e.date)/60000+e.startMinute),e.kind+' · '+booking.lost+' min interrupted');
        for(const s of booking.rebooked)add(iso(Date.parse(s.date)/60000+s.startMinute),
          'Replacement slot · '+(s.endMinute-s.startMinute)+' min');
      }
      if(line.reject){
        add(iso(line.reject),'Inspection failed');
        add(iso(line.repair),'Repair finished');
      }
      if(line.arrival){
        add(iso(line.passed),'Quality passed');
        add(iso(line.arrival),line.arrival>=line.due?'Delivered late':'Delivered');
        if(order.payments.slice(1).some(p=>p.at<iso(line.arrival)))throw Error('Early balance collection');
      }
    }
    const delivered=!!line?.arrival,paid=invoice?.balance===0;
    return {...link,customerName:quote.details.customer,reference:quote.details.reference,decision,
      delivered,paid,late:delivered&&line.arrival>=line.due,repaired:!!line?.repair,
      lost:booking?.lost??0,recovered:booking?.recovered??0,unfilled:line?.unfilled??0,
      invoice:invoice?.number??null,balance:invoice?.balance??null,
      outcome:!accepted?(decision==='sent'?'Awaiting decision':'Declined'):
        !delivered?'Awaiting capacity':paid?'Delivered and paid':'Awaiting payment',
      events:events.sort((a,b)=>a.at.localeCompare(b.at))};
  });
  const count=key=>cases.filter(c=>c[key]).length;
  return {cases,delivered:count('delivered'),paid:count('paid'),late:count('late'),repaired:count('repaired')};
}

export function businessPage({business:b,commercial:{summary:s,day},recovery:{totals:t}}){
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const metrics=[['Enquiries',b.cases.length],['Orders',s.orders],['Delivered',b.delivered],
    ['Delivered late',b.late],['Repaired',b.repaired],['Paid in full',b.paid],
    ['Recovered minutes',t.recovered+' / '+t.lost],['Collected',money(s.paid)],
    ['Outstanding',money(s.balance)],['Completed profit',s.recorded?money(s.actualProfit):'—']];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Business scenarios</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1120px,94%);margin:24px auto}
header,article,details{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}
nav,summary{display:flex;gap:12px;flex-wrap:wrap}a{color:#aff7dc}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.35rem}summary{cursor:pointer;justify-content:space-between;font-weight:bold}
details{margin:10px 0}details[open]{border-left:4px solid #14846e}time{font-variant-numeric:tabular-nums;color:#42646c}
#pending:checked~details.closed{display:none}input{accent-color:#147365}
</style><main><header>SYNTHETIC DEMO · ${day} UTC<h1>Enquiry to payment</h1>
<nav><a href="/validation.html">Validation and evidence</a><a href="/controls.html">Scenario controls</a><a href="/">Workspace</a><a href="/fleet.html">Original fleet</a><a href="/recovery.html">Recovery</a>
<a href="/lifecycle.html">Production replay</a><a href="/commercial.html">Cash flow</a></nav></header>
<section>${metrics.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('')}</section>
<p>Expand a case to trace its history. Figures reflect the initial simulation. Completed profit excludes unfinished work.</p>
<input id="pending" type="checkbox"> <label for="pending">Only cases awaiting action</label>
${b.cases.map(c=>`<details class="${c.paid||c.decision==='declined'?'closed':'pending'}">
<summary><span>+ ${c.customerName} · ${c.reference}</span><span>${c.outcome}</span></summary>
${c.invoice?`<p>${c.invoice} · ${money(c.balance)} outstanding · ${c.unfilled} min unbooked · ${c.recovered} of ${c.lost} interrupted min recovered</p>`:''}
<ol>${c.events.map(e=>'<li><time>'+e.at.slice(0,19).replace('T',' ')+'</time> · '+e.label+'</li>').join('')}</ol></details>`).join('')}</main></html>`;
}
