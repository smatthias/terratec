export const bookKey='terratec.procurement.v1';
export function requirements(recipe,preview,plan){
  if(!plan||plan.blocked||!Number.isInteger(plan.purchased)||plan.purchased<0)throw Error('Complete the stock comparison first');
  const r=recipe;
  const labels={sheet:r.material+' sheet '+r.stockLengthMm+' × '+r.stockWidthMm+' × '+r.thickness+' mm',
    edge:r.material+' edging for '+r.thickness+' mm board · '+r.edge+' mm · linear mm',hinge:'Hinge',slide:'Slide pair · '+r.clearance+' mm clearance',
    pull:r.pitch?'Pull · '+r.pitch+' mm':'Knob',pin:'Shelf pin'};
  const slides=new Map();
  for(const b of r.bays)if(b.kind==='drawers'){
    const depth=b.run||r.depth-2*r.thickness-15;
    slides.set(depth,(slides.get(depth)??0)+b.count);
  }
  return preview.costs.filter(c=>c.key!=='slide').map(({key,quantity})=>({key,sku:labels[key],
    need:key==='sheet'?plan.purchased:key==='edge'?Math.ceil(quantity*1000-1e-7):quantity})).concat(
    [...slides].map(([depth,need])=>({key:'slide',sku:labels.slide+' · box '+depth+' mm',need})));
}
const integer=(n,min,max=1000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const label=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=160;
function unique(records,key,max){
  if(!Array.isArray(records)||records.length>max)throw Error('Expected up to '+max+' records');
  const seen=new Set();
  for(const row of records){
    const value=row?.[key];
    if(!label(value)||seen.has(value.toLowerCase()))throw Error('Check duplicate or missing '+key);
    seen.add(value.toLowerCase());
  }
}
function balances(book){
  const stock=new Map();
  if(!Array.isArray(book.moves)||book.moves.length>5000)throw Error('Expected up to 5000 movements');
  for(const {sku,delta,reference,at} of book.moves){
    if(!label(sku)||!label(reference)||!integer(Math.abs(delta),1)||!Number.isFinite(Date.parse(at)))
      throw Error('Enter whole units and a movement reference');
    const n=(stock.get(sku)??0)+delta;
    if(n<0)throw Error('Insufficient stock for this issue');
    stock.set(sku,n);
  }
  return stock;
}
export function readBook(raw){
  if(raw===null)return {version:1,suppliers:[],minimums:[],moves:[]};
  const b=JSON.parse(raw);
  if(b?.version!==1)throw Error('Unsupported procurement data');
  unique(b.suppliers,'name',8);
  unique(b.minimums,'sku',500);
  for(const m of b.minimums)if(!integer(m.qty,0))throw Error('Check minimum stock');
  for(const s of b.suppliers){
    if(!integer(s.delivery,0,100000000))throw Error('Check delivery fee');
    unique(s.offers,'sku',500);
    for(const o of s.offers)if(!integer(o.pack,1)||!integer(o.cents,1,100000000)||!integer(o.days,0,3650))
      throw Error('Check pack quantity, price and lead days');
  }
  balances(b);
  return b;
}
export function saveBook(storage,previous,book){
  const raw=JSON.stringify(book);
  readBook(raw);
  if(storage.getItem(bookKey)!==previous)throw Error('Procurement data changed. Reload first.');
  storage.setItem(bookKey,raw);
  return raw;
}
export function euros(value){
  if(!/^\d+(\.\d{1,2})?$/.test(String(value)))throw Error('Use euros with up to two decimals');
  return Math.round(Number(value)*100);
}
export function forecast(items,book){
  const stock=balances(book);
  const rows=items.map(({sku,need,key})=>{
    if(!label(sku)||!integer(need,0,10000000))throw Error('Invalid demand');
    const have=stock.get(sku)??0,min=book.minimums.find(m=>m.sku===sku)?.qty??0;
    const shortage=Math.max(0,need-have),buy=Math.max(0,need+min-have);
    const offers=[];
    for(const [index,s] of book.suppliers.entries()){
      const o=s.offers.find(x=>x.sku===sku);
      if(!o)continue;
      const packs=Math.ceil(buy/o.pack),cost=packs*o.cents;
      if(!Number.isSafeInteger(cost))throw Error('Order exceeds supported precision');
      offers.push({...o,index,name:s.name,packs,cost,quantity:packs*o.pack});
    }
    offers.sort((a,b)=>a.cost-b.cost||a.days-b.days);
    return {sku,key,need,have,min,shortage,buy,offers};
  });
  const required=rows.filter(r=>r.buy);
  const missing=required.filter(r=>!r.offers.length).map(r=>r.sku);
  if(missing.length)return {rows,missing,total:null,orders:[]};
  // For each eligible supplier subset take the cheapest complete line.
  // Enumerating subsets covers all fixed delivery charge combinations.
  let best;
  for(let mask=0;mask<2**book.suppliers.length;mask++){
    const orders=new Map();
    for(const r of required){
      const o=r.offers.find(q=>mask&(1<<q.index));
      if(!o)break;
      const delivery=book.suppliers[o.index].delivery;
      const order=orders.get(o.index)??{supplier:o.name,delivery,total:delivery,lines:[]};
      order.lines.push({sku:r.sku,packs:o.packs,pack:o.pack,quantity:o.quantity,cents:o.cents,cost:o.cost,days:o.days});
      order.total+=o.cost;
      orders.set(o.index,order);
    }
    const list=[...orders.values()],lines=list.flatMap(o=>o.lines);
    if(lines.length!==required.length)continue;
    const total=list.reduce((n,o)=>n+o.total,0),days=Math.max(0,...lines.map(l=>l.days));
    if(!Number.isSafeInteger(total))throw Error('Order exceeds supported precision');
    if(!best||total<best.total||total===best.total&&days<best.days)best={total,days,orders:list};
  }
  return {rows,missing,...best};
}

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function draftOrders(result,project){
  if(!result.orders.length||result.total===null)throw Error('No complete orders');
  const money=n=>'€'+(n/100).toFixed(2);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Draft purchase orders</title>
  <style>body{font:15px system-ui;color:#183748}section+section{break-before:page}td,th{padding:9px;text-align:left;border-bottom:1px solid #ccc}table{width:100%}h2{overflow-wrap:anywhere}</style>
  ${result.orders.map(o=>`<section><h1>Draft purchase order · TerraTec</h1><h2>${esc(o.supplier)}</h2>
  <p>${esc(project)} · Review specifications before ordering</p>
  <table><tr><th>Item</th><th>Packs × size</th><th>Units</th><th>Per pack</th><th>Days</th><th>Amount</th></tr>
  ${o.lines.map(l=>`<tr><td>${esc(l.sku)}</td><td>${l.packs} × ${l.pack}</td><td>${l.quantity}</td><td>${money(l.cents)}</td><td>${l.days}</td><td>${money(l.cost)}</td></tr>`).join('')}</table>
  <p>Delivery ${money(o.delivery)}</p><h2>Total before tax ${money(o.total)}</h2></section>`).join('')}</html>`;
}
