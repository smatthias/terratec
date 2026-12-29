// Quote-only what-if: round discounted revenue to nearest cent, halves upward.
// Suggestions conservatively round up twice and never reduce the original quote.
export function pricingSensitivity(report,{targetBps=1500,discountBps=0}={}){
  if(![targetBps,discountBps].every(n=>Number.isInteger(n)&&n>=0&&n<=5000))throw Error('Use margin and discount from 0 to 50%');
  const safe=n=>{
    if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))throw Error('Pricing exceeds supported precision');
    return Number(n);
  };
  const ceil=(n,d)=>(n+d-1n)/d;
  const net=n=>(n*BigInt(10000-discountBps)+5000n)/10000n;
  const ids=new Set();
  const rows=report.rows.map(r=>{
    if(!r.id||ids.has(r.id)||![r.revenueCents,r.costCents].every(n=>Number.isSafeInteger(n)&&n>=0)||
      (r.freightCents!==null&&(!Number.isSafeInteger(r.freightCents)||r.freightCents<0)))throw Error('Invalid pricing row');
    ids.add(r.id);
    const list=BigInt(r.revenueCents),currentNet=net(list);
    const row={id:r.id,name:r.name,site:r.site,status:r.status,listCents:r.revenueCents,
      currentNetCents:safe(currentNet),costCents:r.costCents,freightCents:r.freightCents,
      currentMarginCents:null,belowTarget:null,suggestedListCents:null,suggestedNetCents:null,
      suggestedMarginCents:null,suggestedMarginBps:null,increaseCents:null};
    if(r.freightCents===null)return row;
    const cost=BigInt(r.costCents)+BigInt(r.freightCents);
    const belowTarget=currentNet===0n?(cost>0n||targetBps>0):(currentNet-cost)*10000n<currentNet*BigInt(targetBps);
    let requiredNet=ceil(cost*10000n,BigInt(10000-targetBps));
    if(targetBps>0&&requiredNet===0n)requiredNet=1n;
    const requiredList=ceil(requiredNet*10000n,BigInt(10000-discountBps));
    const suggestedList=belowTarget&&requiredList>list?requiredList:list,suggestedNet=net(suggestedList);
    return {...row,currentMarginCents:safe(currentNet-cost),
      belowTarget,
      suggestedListCents:safe(suggestedList),suggestedNetCents:safe(suggestedNet),
      suggestedMarginCents:safe(suggestedNet-cost),
      suggestedMarginBps:suggestedNet===0n?null:Number((suggestedNet-cost)*10000n/suggestedNet),
      increaseCents:safe(suggestedList-list)};
  });
  const totals={jobs:rows.length,covered:0,pending:0,belowTarget:0,currentNetCents:0,
    currentMarginCents:0,suggestedNetCents:0,suggestedMarginCents:0,increaseCents:0};
  for(const r of rows){
    if(r.freightCents===null){totals.pending++;continue;}
    totals.covered++;totals.belowTarget+=Number(r.belowTarget);
    for(const key of ['currentNetCents','currentMarginCents','suggestedNetCents','suggestedMarginCents','increaseCents'])
      totals[key]=safe(BigInt(totals[key])+BigInt(r[key]));
  }
  return {targetBps,discountBps,rows,totals};
}
