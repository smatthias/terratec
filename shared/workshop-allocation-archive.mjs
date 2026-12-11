import {verifyAllocationSnapshot,allocationSourceHash} from './workshop-allocation-snapshot.mjs';
export const MAX_ALLOCATION_ARCHIVE_BYTES=3145728;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
function fields(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw Error('Invalid allocation archive fields');}
async function validateRecord(record){
 fields(record,['version','revision','reviewer','savedAt','snapshot']);
 if(record.version!==1||!Number.isSafeInteger(record.revision)||record.revision<1||typeof record.reviewer!=='string'||!record.reviewer.trim()||record.reviewer!==record.reviewer.trim()||record.reviewer.length>80||typeof record.savedAt!=='string'||!Number.isFinite(Date.parse(record.savedAt))||new Date(record.savedAt).toISOString()!==record.savedAt)throw Error('Invalid archived allocation metadata');
 return {...record,snapshot:await verifyAllocationSnapshot(record.snapshot)};
}
export async function exportAllocationArchive(input){
 const {stale,...snapshot}=JSON.parse(JSON.stringify(input)),record=await validateRecord(snapshot),payload={format:'terratec-allocation-archive',version:1,record},text=JSON.stringify({...payload,archiveSha256:await hash(payload)})+'\n';
 if(new TextEncoder().encode(text).length>MAX_ALLOCATION_ARCHIVE_BYTES)throw Error('Allocation archive exceeds 3 MiB');return text;
}
export async function verifyAllocationArchive(text,live){
 if(live!==undefined&&(!live||!Array.isArray(live.jobs)||!live.capacity))throw Error('Live source must contain jobs and capacity');
 const context=live===undefined?null:JSON.parse(JSON.stringify(live));
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_ALLOCATION_ARCHIVE_BYTES)throw Error('Allocation archive exceeds 3 MiB');let file;try{file=JSON.parse(text);}catch{throw Error('Enter a valid allocation archive JSON file');}
 fields(file,['format','version','record','archiveSha256']);if(file.format!=='terratec-allocation-archive'||file.version!==1)throw Error('Unsupported allocation archive format');if(typeof file.archiveSha256!=='string'||! /^[a-f0-9]{64}$/.test(file.archiveSha256))throw Error('Invalid allocation archive checksum');const {archiveSha256,...payload}=file;if(await hash(payload)!==archiveSha256)throw Error('Allocation archive checksum failed');
 const record=await validateRecord(file.record),sourceStatus=context?(await allocationSourceHash(context.jobs,context.capacity)===record.snapshot.sourceSha256?'matches':'stale'):'unchecked',plan=record.snapshot.plan;
 return {record,report:{format:'terratec-allocation-verification',version:1,status:'consistent',archiveSha256,sourceSha256:record.snapshot.sourceSha256,sourceStatus,revision:record.revision,reviewer:record.reviewer,savedAt:record.savedAt,startDate:record.snapshot.startDate,horizonDays:record.snapshot.horizonDays,jobCount:plan.jobs.length,allocatedSheets:plan.jobs.reduce((n,j)=>n+j.allocatedSheets,0),jobsWithUnallocatedSheets:plan.jobs.filter(j=>j.unallocatedSheets>0).length}};
}
