import {forecast,readBook} from './procurement.mjs';

export function dateAfter(day,n){
  return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
}

// Each workshop orders independently. Restrict each SKU to offers that cover
// the first shortage, or the earliest available date if no offer is on time.
export function inventoryPlan(start,items,input){
  const book=readBook(JSON.stringify(input));
  if(!Number.isFinite(Date.parse(start))||dateAfter(start,0)!==start)throw Error('Invalid start');
  const seen=new Set();
  const demand=items.map(({sku,requests,unitCents})=>{
    if(seen.has(sku)||!Number.isSafeInteger(unitCents)||unitCents<=0)throw Error('Check SKU and value');
    seen.add(sku);
    let need=0;
    for(const {date,quantity} of requests){
      if(!Number.isSafeInteger(quantity)||quantity<=0||date<start||dateAfter(date,0)!==date)throw Error('Invalid demand');
      need+=quantity;
    }
    return {sku,need};
  });
  const cheapest=forecast(demand,book);
  const limits=new Map();
  const rows=cheapest.rows.map((r,i)=>{
    const requests=[...items[i].requests].sort((a,b)=>a.date.localeCompare(b.date));
    let available=r.have;
    const shortage=requests.find(q=>(available-=q.quantity)<0)?.date??null;
    if(shortage&&r.offers.length){
      const days=(Date.parse(shortage)-Date.parse(start))/86400000;
      limits.set(r.sku,Math.max(days,Math.min(...r.offers.map(o=>o.days))));
    }
    const offers=r.offers.map(o=>({...o,delivery:book.suppliers[o.index].delivery}));
    return {...r,offers,requests,unitCents:items[i].unitCents,firstShortage:shortage};
  });
  const suppliers=book.suppliers.map(s=>({...s,offers:s.offers.filter(o=>o.days<=(limits.get(o.sku)??Infinity))}));
  const timely=forecast(demand,{...book,suppliers});
  const summary=({orders,total,missing})=>({orders,total,missing});
  return {start,rows,cheapest:summary(cheapest),timely:summary(timely)};
}

// Replay from opening balances. Deliveries arrive before that day's demand.
// Missed requests stay in the queue until a receipt is available.
export function inventoryAt(plans,date,policy='timely',delay=0){
  if(!['timely','cheapest','none'].includes(policy)||!Number.isInteger(delay)||delay<0||delay>30||
    !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid projection');
  const totals={opening:0,ordered:0,received:0,issued:0,stock:0,backlog:0,late:0,value:0,spend:0};
  const rows=[];
  for(const plan of plans){
    if(date<plan.start)throw Error('Before opening balance');
    const order=policy==='none'?null:plan[policy];
    if(order?.missing.length)throw Error('Incomplete supplier coverage');
    totals.spend+=order?.total??0;
    for(const item of plan.rows){
      const supplier=order?.orders.find(o=>o.lines.some(l=>l.sku===item.sku));
      const line=supplier?.lines.find(l=>l.sku===item.sku);
      const eta=line?dateAfter(plan.start,line.days+delay):null;
      const ordered=line?.quantity??0,received=eta&&eta<=date?ordered:0;
      let requested=0,beforeReceipt=0;
      for(const q of item.requests){
        if(q.date>date)break;
        requested+=q.quantity;
        if(!eta||q.date<eta)beforeReceipt+=q.quantity;
      }
      const issued=Math.min(requested,item.have+received),stock=item.have+received-issued;
      const amounts={opening:item.have,ordered,received,issued,stock,backlog:requested-issued,
        late:Math.max(0,beforeReceipt-item.have),value:stock*item.unitCents};
      for(const [key,n] of Object.entries(amounts))totals[key]+=n;
      rows.push({...item,...amounts,eta,supplier:supplier?.supplier??null,site:plan.site});
    }
  }
  return {date,rows,totals};
}
