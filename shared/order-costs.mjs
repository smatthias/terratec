const limits={materials:1e11,hardware:1e11,other:1e11,labourMinutes:1e7,machineMinutes:1e7,
  labourRate:1e8,machineRate:1e8,targetBps:9999};
export function costInputs(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==Object.keys(limits).length)
    throw Error('Provide a complete cost record');
  const result={};
  for(const [key,max] of Object.entries(limits)){
    const n=input[key];
    if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Check '+key+' in the cost record');
    result[key]=n;
  }
  return result;
}
const exact=n=>{
  if(!Number.isSafeInteger(n))throw Error('Report exceeds supported precision');
  return n;
};
const timed=(minutes,rate)=>Number((BigInt(minutes)*BigInt(rate)+30n)/60n);
export function costing(input,net,estimated){
  const c=costInputs(input);
  const labour=timed(c.labourMinutes,c.labourRate),machine=timed(c.machineMinutes,c.machineRate);
  const cost=exact(c.materials+c.hardware+c.other+labour+machine);
  const profit=exact(net-cost),divisor=BigInt(10000-c.targetBps);
  const target=exact(Number((BigInt(cost)*10000n+divisor-1n)/divisor));
  return {labour,machine,cost,variance:exact(cost-estimated),profit,margin:net?100*profit/net:null,
    target,shortfall:Math.max(0,target-net)};
}

// A correction supersedes the last complete snapshot. Payments include tax.
export function profitability(rows){
  const currencies=new Map(),projects=new Map(),orders=[];
  for(const q of rows){
    if(q.restored)continue;
    const currency=q.currency;
    if(!currencies.has(currency))currencies.set(currency,{currency,quotes:0,accepted:0,orders:0,net:0,tax:0,
      gross:0,paid:0,balance:0,estimatedProfit:0,recorded:0,labourMinutes:0,machineMinutes:0,coveredNet:0,actualCost:0,actualProfit:null});
    const g=currencies.get(currency);
    g.quotes++;
    if(q.status==='accepted')g.accepted++;
    const o=q.order;
    if(!o)continue;
    const last=o.costHistory?.at(-1);
    const actual=last?costing(last.values,o.net,q.costCents):null;
    const key=JSON.stringify([q.jobId,currency]);
    if(!projects.has(key))projects.set(key,{jobId:q.jobId,name:q.jobName,currency,orders:0,net:0,estimatedCost:0,actualCost:0,recorded:0});
    const p=projects.get(key);
    p.orders++;p.net=exact(p.net+o.net);p.estimatedCost=exact(p.estimatedCost+q.costCents);
    g.orders++;
    for(const [k,n] of Object.entries({net:o.net,tax:o.tax,gross:o.total,paid:o.paid,balance:o.total-o.paid,estimatedProfit:o.profit}))
      g[k]=exact(g[k]+n);
    if(actual){
      p.recorded++;p.actualCost=exact(p.actualCost+actual.cost);
      g.labourMinutes=exact(g.labourMinutes+last.values.labourMinutes);
      g.machineMinutes=exact(g.machineMinutes+last.values.machineMinutes);
      g.recorded++;g.coveredNet=exact(g.coveredNet+o.net);g.actualCost=exact(g.actualCost+actual.cost);
      g.actualProfit=g.coveredNet-g.actualCost;
    }
    orders.push({orderId:o.id,createdAt:o.createdAt,jobId:q.jobId,project:q.jobName,revision:q.revision,quoteId:q.quoteId,
      currency,net:o.net,tax:o.tax,gross:o.total,paid:o.paid,balance:o.total-o.paid,estimatedCost:q.costCents,
      estimatedProfit:o.profit,recordedAt:last?.at??null,...(last?.values??{}),...actual});
  }
  return {currencies:[...currencies.values()].map(g=>({...g,conversion:100*g.orders/g.quotes})),
    projects:[...projects.values()].map(p=>({...p,estimatedProfit:p.net-p.estimatedCost,
      actualProfit:p.recorded===p.orders?p.net-p.actualCost:null})),orders};
}
const fields=['orderId','createdAt','jobId','project','revision','quoteId','currency','net','tax','gross','paid','balance',
  'estimatedCost','estimatedProfit','recordedAt',...Object.keys(limits),'labour','machine','cost','variance','profit','margin','target','shortfall'];
function cell(v){
  if(v==null)return '';
  if(typeof v==='number')return String(v);
  const text=String(v).replace(/[\r\n\t]/g,' ');
  return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
}
export function orderCsv(report){
  const headers=fields.map(k=>Object.hasOwn(limits,k)&&k.endsWith('Rate')?k+'CentsPerHour':
    k==='margin'?'marginPercent':['net','tax','gross','paid','balance','estimatedCost','estimatedProfit','materials','hardware','other','labour','machine','cost','variance','profit','target','shortfall'].includes(k)?k+'Cents':k);
  return [headers.join(','),...report.orders.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n')+'\r\n';
}
