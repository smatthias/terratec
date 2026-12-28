import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {quoteRegister} from '../shared/quote-register.mjs';
import {costInputs,costing} from '../shared/order-costs.mjs';
import {quoteKey,salesTotals} from '../shared/sales.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validText=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=100;
const file=dir=>join(dir,'sales-orders.json');
const limit=8*1024*1024;

function applyPayment(order,payment){
  const {amount,reference,at}=payment;
  if(!Number.isSafeInteger(amount)||amount<=0||amount>order.total-order.paid)
    fail('Payment must be positive and within the outstanding balance');
  if(!validText(reference)||!Number.isFinite(Date.parse(at)))fail('Provide a payment reference');
  if(order.payments.some(p=>p.reference.toLowerCase()===reference.toLowerCase()))fail('Payment reference already recorded',409);
  if(order.payments.length>=200)fail('Payment history limit reached');
  order.payments.push({amount,reference,at});
  order.paid+=amount;
}
export async function readOrders(dir){
  let bytes;
  try{bytes=await readFile(file(dir));}catch(e){if(e.code==='ENOENT')return [];throw e;}
  try{
    if(bytes.length>limit)throw Error();
    const {version,orders,checksum}=JSON.parse(bytes);
    if(version!==1||!Array.isArray(orders)||hash(orders)!==checksum)throw Error();
    const ids=new Set(),quotes=new Set();
    for(const order of orders){
      if(!validText(order.id)||ids.has(order.id)||!validText(order.quoteId)||quotes.has(order.quoteId)||
        !Number.isFinite(Date.parse(order.createdAt)))throw Error();
      ids.add(order.id);quotes.add(order.quoteId);
      const totals=salesTotals(order,order.discountBps,order.taxBps);
      if(Object.entries(totals).some(([k,v])=>order[k]!==v))throw Error();
      const replay={total:order.total,paid:0,payments:[]};
      for(const entry of order.payments)applyPayment(replay,entry);
      if(replay.paid!==order.paid)throw Error();
      if(order.costHistory!==undefined){
        if(!Array.isArray(order.costHistory)||order.costHistory.length>100)throw Error();
        for(const entry of order.costHistory){
          if(!validText(entry.note)||typeof entry.at!=='string'||new Date(entry.at).toISOString()!==entry.at)throw Error();
          costing(entry.values,order.net,order.costCents);
        }
      }
    }
    return orders;
  }catch{fail('Sales records failed validation. Original file retained.',422);}
}
async function persist(dir,orders){
  const text=JSON.stringify({version:1,orders,checksum:hash(orders)});
  if(Buffer.byteLength(text)>limit)fail('Sales records exceed 8 MiB');
  await mkdir(dir,{recursive:true});
  const tmp=file(dir)+'.'+randomUUID()+'.tmp';
  try{
    await writeFile(tmp,text,{flag:'wx',mode:0o600});
    await rename(tmp,file(dir));
  }finally{await rm(tmp,{force:true});}
}

// Called inside the job store queue. Orders are separate from restorable job copies.
export async function salesRegister(dir,records,input){
  const orders=await readOrders(dir);
  const indexed=new Map(orders.map(order=>[quoteKey(order),order]));
  const jobs=new Map(records.map(job=>[job.id,job]));
  const rows=quoteRegister(records).map(row=>{
    const job=jobs.get(row.jobId),revision=job.revisions[row.revision-1];
    const quote=revision.quotes.find(q=>q.id===row.quoteId);
    const {panels,sheets,profilePieces=0}=revision.manifest.summary;
    const costCents=quote.costing.subtotalCents;
    const order=indexed.get(quoteKey(row))??null;
    if(order&&(row.status!=='accepted'||order.sourceSha256!==row.sourceSha256||order.currency!==row.currency||
      order.totalCents!==row.totalCents||order.costCents!==costCents))fail('Order no longer matches quote',422);
    return {...row,costCents,panels,sheets,profiles:profilePieces,order,latest:row.revision===job.revisions.length,
      restored:!!job.restoredFrom};
  });
  if(rows.filter(row=>row.order).length!==orders.length)fail('A sales order is missing its source quote',422);
  if(input===undefined)return rows;
  const row=rows.find(r=>quoteKey(r)===input?.key);
  if(!row)fail('Quote not found',404);
  if(input.action==='convert'){
    if(row.status!=='accepted'||!row.latest||row.restored)fail('Choose an accepted quote on the latest original job revision',409);
    if(orders.some(o=>o.quoteId===row.quoteId||o.jobId===row.jobId&&o.revision===row.revision))
      fail('This revision already has an order',409);
    if(!row.customer)fail('A customer is required for conversion');
    let totals;
    try{totals=salesTotals(row,input.discountBps,input.taxBps);}catch(e){fail(e.message);}
    if(input.expectedTotal!==totals.total||input.sourceSha256!==row.sourceSha256||input.confirmed!==true)
      fail('Confirm the displayed terms and current source before conversion',409);
    const {jobId,revision,quoteId,sourceSha256,currency,totalCents,costCents}=row;
    const order={id:randomUUID(),jobId,revision,quoteId,sourceSha256,currency,totalCents,costCents,
      ...totals,createdAt:new Date().toISOString(),paid:0,payments:[]};
    orders.push(order);row.order=order;
  }else if(input.action==='costs'){
    const order=row.order;
    if(!order||input.orderId!==order.id||input.expectedCount!==(order.costHistory?.length??0))
      fail('Cost history changed. Refresh sales before saving.',409);
    if(!validText(input.note))fail('Enter a cost reference of up to 100 characters');
    if(input.expectedCount>=100)fail('Cost history limit reached');
    let values;
    try{
      values=costInputs(input.values);
      costing(values,order.net,order.costCents);
    }catch(error){fail(error.message);}
    (order.costHistory??=[]).push({values,note:input.note,at:new Date().toISOString()});
  }else if(input.action==='payment'){
    const order=row.order;
    if(!order||input.orderId!==order.id||input.expectedCount!==order.payments.length)
      fail('Order changed. Refresh before recording a payment.',409);
    applyPayment(order,{amount:input.amount,reference:input.reference,at:new Date().toISOString()});
  }else fail('Unknown sales action');
  await persist(dir,orders);
  return rows;
}
