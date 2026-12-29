import {pricingSensitivity} from './pricing-sensitivity.mjs';

// Revalue costs only; do not replan jobs or infer customer acceptance.
export function costStress(report,{productionBps=1000,freightBps=2500,targetBps=1500,discountBps=0}={}){
  if(![productionBps,freightBps].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))throw Error('Use cost increases from 0 to 100%');
  const safe=n=>{
    if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))throw Error('Stress cost exceeds supported precision');
    return Number(n);
  };
  const raise=(n,bps)=>safe((BigInt(n)*BigInt(10000+bps)+5000n)/10000n);
  const baseline=pricingSensitivity(report,{targetBps,discountBps});
  const stressed=pricingSensitivity({rows:report.rows.map(r=>({...r,
    costCents:raise(r.costCents,productionBps),
    freightCents:r.freightCents===null?null:raise(r.freightCents,freightBps)}))},{targetBps,discountBps});
  const rows=baseline.rows.map((r,i)=>{
    const s=stressed.rows[i];
    return {id:r.id,name:r.name,site:r.site,status:r.status,currentNetCents:r.currentNetCents,
      costCents:r.costCents,freightCents:r.freightCents,stressedCostCents:s.costCents,stressedFreightCents:s.freightCents,
      baselineMarginCents:r.currentMarginCents,stressedMarginCents:s.currentMarginCents,
      lossCents:r.freightCents===null?null:safe(BigInt(r.currentMarginCents)-BigInt(s.currentMarginCents)),
      suggestedListCents:s.suggestedListCents,increaseCents:s.increaseCents,
      suggestedMarginCents:s.suggestedMarginCents,suggestedMarginBps:s.suggestedMarginBps};
  });
  let productionIncrease=0n,freightIncrease=0n;
  for(const r of rows.filter(r=>r.freightCents!==null)){
    productionIncrease+=BigInt(r.stressedCostCents)-BigInt(r.costCents);
    freightIncrease+=BigInt(r.stressedFreightCents)-BigInt(r.freightCents);
  }
  const totals={jobs:rows.length,covered:baseline.totals.covered,pending:baseline.totals.pending,
    baselineMarginCents:baseline.totals.currentMarginCents,stressedMarginCents:stressed.totals.currentMarginCents,
    productionIncreaseCents:safe(productionIncrease),freightIncreaseCents:safe(freightIncrease),
    lossCents:safe(productionIncrease+freightIncrease),
    lossMaking:rows.filter(r=>r.stressedMarginCents!==null&&r.stressedMarginCents<0).length,
    increaseCents:stressed.totals.increaseCents,suggestedMarginCents:stressed.totals.suggestedMarginCents};
  return {productionBps,freightBps,targetBps,discountBps,rows,totals};
}
