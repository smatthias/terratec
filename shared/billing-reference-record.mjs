import {importBillingPacket} from './billing-import-adapter.mjs';
export const MAX_BILLING_REFERENCE_BYTES=16777216,MAX_BILLING_REFERENCE_IMPORTS=200;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const billingRecordsEqual=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export async function verifyBillingReferenceRecord(input,{allowEmpty=false}={}){
 const text=JSON.stringify(input);if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BILLING_REFERENCE_BYTES)throw Error('Billing reference store exceeds 16 MiB');const record=JSON.parse(text);
 if(record?.version!==1||!Number.isSafeInteger(record.revision)||!Array.isArray(record.imports)||!Array.isArray(record.ledger)||record.imports.length>MAX_BILLING_REFERENCE_IMPORTS||record.revision!==record.imports.length||Object.keys(record).sort().join()!=='imports,ledger,revision,version')throw Error('Unsupported billing reference store');
 if(!record.imports.length){if(!allowEmpty||record.revision!==0||record.ledger.length)throw Error('Unsupported empty billing reference store');return {version:1,revision:0,ledger:[],imports:[]};}
 let ledger=[];const receipts=new Set(),imports=[];
 for(const entry of record.imports){if(!entry||Object.keys(entry).sort().join()!=='packetText,receipt'||typeof entry.packetText!=='string')throw Error('Invalid stored billing import');const imported=await importBillingPacket(entry.packetText,ledger);if(!billingRecordsEqual(imported.receipt,entry.receipt)||receipts.has(entry.receipt.receiptSha256))throw Error('Stored billing receipt replay failed');receipts.add(entry.receipt.receiptSha256);ledger=imported.ledger;imports.push({packetText:entry.packetText,receipt:imported.receipt});}
 if(!billingRecordsEqual(ledger,record.ledger))throw Error('Stored billing ledger replay failed');return {version:1,revision:record.revision,ledger,imports};
}
