export const quoteKey=q=>[q.jobId,q.revision,q.quoteId].join(':');
export const customerKey=q=>q.customerId?'id:'+q.customerId:q.customer?'name:'+q.customer.trim().toLowerCase():'job:'+q.jobId;
export function decimalUnits(text){
  if(typeof text!=='string'||!/^\d{1,13}(\.\d{1,2})?$/.test(text))throw Error('Use a positive decimal with at most two decimal places');
  const [whole,fraction='']=text.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
const fraction=(amount,bps)=>Number((BigInt(amount)*BigInt(bps)+5000n)/10000n);
const cents=n=>{
  if(!Number.isSafeInteger(n)||n<0)throw Error('Amount outside supported precision');
  return n;
};
export function salesTotals(row,discountBps=0,taxBps=0){
  if(![discountBps,taxBps].every(v=>Number.isInteger(v)&&v>=0&&v<=10000))
    throw Error('Enter rates from 0 to 100 percent');
  const base=cents(row.totalCents),discount=fraction(base,discountBps),net=base-discount;
  const tax=fraction(net,taxBps),total=cents(net+tax),profit=net-cents(row.costCents);
  return {discountBps,taxBps,discount,net,tax,total,profit,margin:net?100*profit/net:null};
}
export function compareQuotes(row,other){
  if(customerKey(row)!==customerKey(other)||row.currency!==other.currency)
    throw Error('Choose quotes for the same customer and currency');
  return {amount:row.totalCents-other.totalCents,panels:row.panels-other.panels,sheets:row.sheets-other.sheets};
}
export function customerSummary(rows){
  const groups=new Map();
  for(const row of rows){
    const currency=row.currency;
    if(!groups.has(currency))groups.set(currency,{currency,quotes:0,accepted:0,orders:0,billed:0,paid:0,balance:0});
    const group=groups.get(currency);
    group.quotes++;
    if(row.status==='accepted')group.accepted++;
    if(row.order){
      group.orders++;
      group.billed=cents(group.billed+row.order.total);
      group.paid=cents(group.paid+row.order.paid);
      group.balance=group.billed-group.paid;
    }
  }
  return [...groups.values()];
}
export function money(n,currency){
  const v=BigInt(Math.abs(n));
  const formatted=new Intl.NumberFormat('en',{style:'currency',currency}).formatToParts(v/100n);
  return (n<0?'-':'')+formatted.map(part=>part.type==='fraction'?String(v%100n).padStart(2,'0'):part.value).join('');
}
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function customerQuote(row,terms){
  const summary=salesTotals(row,terms.discountBps,terms.taxBps);
  const items=[['Quoted amount',row.totalCents],['Discount ('+summary.discountBps/100+'%)',-summary.discount],
    ['Net',summary.net],['Tax ('+summary.taxBps/100+'%)',summary.tax],['Total',summary.total]];
  return '<!doctype html><meta charset="utf-8"><title>Customer quotation</title>'+
    '<style>body{font:16px/1.6 system-ui;color:#153646;max-width:760px;margin:6% auto;padding:24px;overflow-wrap:anywhere}h1{border-top:5px solid #08786d;padding-top:24px}table{width:100%;margin:2em 0;border-collapse:collapse}td{padding:10px;border-bottom:1px solid #c7d7de}td+td{text-align:right}tr:last-child{font-weight:bold;background:#e4f6ef}</style>'+
    '<b>TerraTec · '+esc(row.currency)+'</b><h1>Quotation · '+esc(row.jobName)+'</h1><p>'+esc(row.customer||'Customer')+
    '<br>Reference '+esc(row.reference||row.quoteId)+' · Revision '+row.revision+' · '+esc(row.createdAt.slice(0,10))+'</p>'+
    '<p>'+esc(row.panels)+' panels · '+esc(row.sheets)+' sheets · '+esc(row.profiles)+' profile pieces</p>'+
    '<table>'+items.map(([name,value])=>'<tr><td>'+name+'</td><td>'+money(value,row.currency)+'</td></tr>').join('')+
    '</table><p>Estimate only. Delivery excluded. Rates are entered by the workshop. This document does not request payment.</p>';
}
