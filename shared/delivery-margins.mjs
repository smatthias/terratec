// Estimated contribution only: quoted costs plus allocated synthetic freight.
// Whole cents use largest remainders, with job ID breaking equal remainders.
export function deliveryMargins(plan,quotes,{targetBps=1500}={}){
  if(!Number.isInteger(targetBps)||targetBps<0||targetBps>10000)throw Error('Invalid margin target');
  const sources=new Map();
  for(const q of quotes){
    if(!q.id||sources.has(q.id)||q.currency!=='EUR'||
      ![q.revenueCents,q.costCents].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid margin quote');
    sources.set(q.id,q);
  }
  const rows=new Map();
  for(const r of plan.rows){
    const q=sources.get(r.id);
    if(!q||rows.has(r.id)||!Number.isSafeInteger(r.load)||r.load<1)throw Error('Invalid margin job');
    rows.set(r.id,{id:r.id,name:r.name,site:r.site,load:r.load,status:r.reason,
      revenueCents:q.revenueCents,costCents:q.costCents,quoteMarginCents:q.revenueCents-q.costCents,
      freightCents:null,marginCents:null,marginBps:null,belowTarget:null});
  }
  const assigned=new Set();
  for(const trip of plan.trips){
    if(!Number.isSafeInteger(trip.cents)||trip.cents<0||!trip.jobs.length)throw Error('Invalid trip cost');
    const jobs=trip.jobs.map(id=>{
      const r=rows.get(id);
      if(!r||assigned.has(id)||r.site!==trip.site)throw Error('Invalid trip assignment');
      assigned.add(id);return r;
    });
    const load=jobs.reduce((n,r)=>n+BigInt(r.load),0n),cost=BigInt(trip.cents);
    const portions=jobs.map(r=>({r,cents:Number(cost*BigInt(r.load)/load),remainder:cost*BigInt(r.load)%load}));
    portions.sort((a,b)=>a.remainder===b.remainder?a.r.id.localeCompare(b.r.id):a.remainder>b.remainder?-1:1);
    const extra=trip.cents-portions.reduce((n,p)=>n+p.cents,0);
    portions.forEach((p,i)=>{p.r.freightCents=p.cents+(i<extra?1:0);});
  }
  const totals={jobs:rows.size,covered:0,pending:0,revenueCents:0,costCents:0,freightCents:0,
    quoteMarginCents:0,marginCents:0,belowTarget:0};
  for(const r of rows.values()){
    if(r.freightCents===null){totals.pending++;continue;}
    r.marginCents=r.quoteMarginCents-r.freightCents;
    if(!Number.isSafeInteger(r.marginCents))throw Error('Margin exceeds supported precision');
    r.marginBps=r.revenueCents?Math.round(r.marginCents/r.revenueCents*10000):null;
    r.belowTarget=BigInt(r.marginCents)*10000n<BigInt(r.revenueCents)*BigInt(targetBps);
    totals.covered++;totals.belowTarget+=Number(r.belowTarget);
    for(const key of ['revenueCents','costCents','freightCents','quoteMarginCents','marginCents']){
      totals[key]+=r[key];
      if(!Number.isSafeInteger(totals[key]))throw Error('Margin total exceeds supported precision');
    }
  }
  return {targetBps,rows:[...rows.values()],totals};
}
