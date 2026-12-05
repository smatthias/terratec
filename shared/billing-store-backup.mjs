import {verifyBillingReferenceRecord} from './billing-reference-record.mjs';
export const MAX_BILLING_BACKUP_BYTES=17825792;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function exportBillingStoreBackup(input){
 const record=await verifyBillingReferenceRecord(input,{allowEmpty:true}),payload={format:'terratec-billing-store-backup',version:1,record},text=JSON.stringify({...payload,backupSha256:await hash(payload)})+'\n';if(new TextEncoder().encode(text).length>MAX_BILLING_BACKUP_BYTES)throw Error('Billing backup exceeds 17 MiB');return text;
}
export async function verifyBillingStoreBackup(text,liveRecord){
 const live=liveRecord===undefined?undefined:JSON.parse(JSON.stringify(liveRecord));if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BILLING_BACKUP_BYTES)throw Error('Billing backup exceeds 17 MiB');let file;try{file=JSON.parse(text);}catch{throw Error('Enter valid billing backup JSON');}
 if(!file||typeof file!=='object'||Array.isArray(file)||Object.keys(file).sort().join()!=='backupSha256,format,record,version')throw Error('Invalid billing backup fields');if(file.format!=='terratec-billing-store-backup'||file.version!==1)throw Error('Unsupported billing backup format');const {backupSha256,...payload}=file;if(typeof backupSha256!=='string'||! /^[a-f0-9]{64}$/.test(backupSha256)||await hash(payload)!==backupSha256)throw Error('Billing backup checksum failed');
 const record=await verifyBillingReferenceRecord(file.record,{allowEmpty:true}),recordSha256=await hash(record),storeStatus=live===undefined?'unchecked':await hash(await verifyBillingReferenceRecord(live,{allowEmpty:true}))===recordSha256?'matches':'different';
 return {record,report:{format:'terratec-billing-backup-verification',version:1,status:'consistent',backupSha256,recordSha256,storeStatus,revision:record.revision,drafts:record.ledger.length,receipts:record.imports.length,imported:record.imports.filter(i=>i.receipt.status==='imported').length,duplicates:record.imports.filter(i=>i.receipt.status==='duplicate').length}};
}
