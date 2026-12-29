import {pricingSensitivity} from './pricing-sensitivity.mjs';

// Compare the intersection of costed jobs, retaining the original fleet's
// freight allocations. Excluding a job from reporting does not replan trips.
export function scenarioComparison(data,{targetBps=1500}={}){
  const base={small:pricingSensitivity(data.small,{targetBps}),large:pricingSensitivity(data.large,{targetBps})};
  const large=new Map(base.large.rows.map(r=>[r.id,r]));
  if(large.size!==base.small.rows.length)throw Error('Scenario job sets differ');
  const coverage=base.small.rows.map(r=>{
    const other=large.get(r.id);
    if(!other||r.listCents!==other.listCents||r.costCents!==other.costCents)throw Error('Scenario quote sources differ');
    const smallReady=r.freightCents!==null,largeReady=other.freightCents!==null;
    return {id:r.id,name:r.name,site:r.site,smallStatus:r.status,largeStatus:other.status,
      smallReady,largeReady,group:smallReady&&largeReady?'Common':smallReady?'8-unit only':largeReady?'16-unit only':'Pending both'};
  });
  const commonIds=coverage.filter(r=>r.group==='Common').map(r=>r.id),common=new Set(commonIds);
  const scenarios=[];
  for(const [vehicle,capacity] of [['small',8],['large',16]]){
    for(const discountBps of [0,1000]){
      const report=discountBps?pricingSensitivity(data[vehicle],{targetBps,discountBps}):base[vehicle];
      const rows=report.rows.filter(r=>common.has(r.id));
      const totals={jobs:rows.length,freightCents:0,currentNetCents:0,currentMarginCents:0,
        suggestedNetCents:0,suggestedMarginCents:0,increaseCents:0,belowTarget:0};
      for(const row of rows){
        totals.belowTarget+=Number(row.belowTarget);
        for(const key of ['freightCents','currentNetCents','currentMarginCents','suggestedNetCents','suggestedMarginCents','increaseCents']){
          const sum=BigInt(totals[key])+BigInt(row[key]);
          if(sum>BigInt(Number.MAX_SAFE_INTEGER)||sum<BigInt(Number.MIN_SAFE_INTEGER))throw Error('Comparison exceeds supported precision');
          totals[key]=Number(sum);
        }
      }
      scenarios.push({id:vehicle+'-'+discountBps,capacity,discountBps,covered:report.totals.covered,
        pending:report.totals.pending,rows,totals});
    }
  }
  return {targetBps,jobs:coverage.length,commonIds,coverage,scenarios};
}
