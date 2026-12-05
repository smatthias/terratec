import {verifyBillingStoreBackup,MAX_BILLING_BACKUP_BYTES} from '../shared/billing-store-backup.mjs';
import {readFile,writeFile,mkdir,rename,rm,link} from 'node:fs/promises';import {join} from 'node:path';import {randomUUID} from 'node:crypto';
import {importBillingPacket,MAX_BILLING_IMPORT_BYTES} from '../shared/billing-import-adapter.mjs';
import {verifyBillingReferenceRecord,MAX_BILLING_REFERENCE_BYTES,MAX_BILLING_REFERENCE_IMPORTS} from '../shared/billing-reference-record.mjs';
export {MAX_BILLING_REFERENCE_BYTES,MAX_BILLING_REFERENCE_IMPORTS};
const fail=(message,status)=>{throw Object.assign(Error(message),{status});};
export function billingReferenceStore(dataDir){
 const file=join(dataDir,'billing-reference.json');let queue=Promise.resolve();
 async function read(){try{const bytes=await readFile(file,'utf8');if(Buffer.byteLength(bytes)>MAX_BILLING_REFERENCE_BYTES)throw Error('Billing reference store exceeds 16 MiB');return await verifyBillingReferenceRecord(JSON.parse(bytes));}catch(e){if(e.code==='ENOENT')return {version:1,revision:0,ledger:[],imports:[]};if(e.code)throw e;fail('Reference billing store is unreadable or unsupported; the original has been kept.',422);}}
 return {read,restore(input){const next=queue.then(async()=>{
  if(!Number.isSafeInteger(input?.expectedRevision)||input.expectedRevision<0||typeof input.backupText!=='string'||Buffer.byteLength(input.backupText)>MAX_BILLING_BACKUP_BYTES)fail('Provide the current revision and a billing backup within 17 MiB',400);
  const old=await read();if(input.expectedRevision!==old.revision)fail('Reference billing changed; reload before restoring',409);if(old.revision!==0||old.ledger.length||old.imports.length)fail('Billing restore requires an empty store; existing data is preserved',409);
  let verified;try{verified=await verifyBillingStoreBackup(input.backupText);}catch(e){fail(e.message,400);}const record=verified.record;
  if(!record.imports.length)return {...old,restored:false,backupSha256:verified.report.backupSha256};
  const text=JSON.stringify(record)+'\n';if(Buffer.byteLength(text)>MAX_BILLING_REFERENCE_BYTES)fail('Reference billing store exceeds 16 MiB',400);
  await mkdir(dataDir,{recursive:true});const temporary=join(dataDir,'.billing-restore-'+randomUUID()+'.tmp');try{await writeFile(temporary,text,{flag:'wx'});try{await link(temporary,file);}catch(e){if(e.code==='EEXIST')fail('Billing restore target changed; existing data is preserved',409);throw e;}}finally{await rm(temporary,{force:true});}
  return {...record,restored:true,backupSha256:verified.report.backupSha256};
 });queue=next.catch(()=>{});return next;},import(input){const next=queue.then(async()=>{
  if(!Number.isSafeInteger(input?.expectedRevision)||input.expectedRevision<0||typeof input.packetText!=='string'||Buffer.byteLength(input.packetText)>MAX_BILLING_IMPORT_BYTES)fail('Provide a reference-store revision and a billing packet within 2 MiB',400);
  const old=await read();if(input.expectedRevision!==old.revision||old.revision===Number.MAX_SAFE_INTEGER)fail('Reference billing changed; reload before importing',409);let imported;try{imported=await importBillingPacket(input.packetText,old.ledger);}catch(e){fail(e.message,/conflicts/.test(e.message)?409:400);}
  if(old.imports.some(row=>row.receipt.receiptSha256===imported.receipt.receiptSha256))return {...old,result:imported.receipt};
  if(old.imports.length>=MAX_BILLING_REFERENCE_IMPORTS)fail('Reference billing supports at most 200 stored import receipts',400);
  const record={version:1,revision:old.revision+1,ledger:imported.ledger,imports:[...old.imports,{packetText:input.packetText,receipt:imported.receipt}]},text=JSON.stringify(record)+'\n';if(Buffer.byteLength(text)>MAX_BILLING_REFERENCE_BYTES)fail('Reference billing store exceeds 16 MiB',400);
  await mkdir(dataDir,{recursive:true});const temporary=join(dataDir,'.billing-'+randomUUID()+'.tmp');try{await writeFile(temporary,text,{flag:'wx'});await rename(temporary,file);}finally{await rm(temporary,{force:true});}return {...record,result:imported.receipt};
 });queue=next.catch(()=>{});return next;}};
}
