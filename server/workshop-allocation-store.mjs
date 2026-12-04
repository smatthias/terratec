import {readFile,writeFile,mkdir,rename,rm} from 'node:fs/promises';import {join} from 'node:path';import {randomUUID} from 'node:crypto';
import {createAllocationSnapshot,verifyAllocationSnapshot,allocationSourceHash} from '../shared/workshop-allocation-snapshot.mjs';
const fail=(message,status)=>{throw Object.assign(Error(message),{status});};
export function workshopAllocationStore(dataDir,loadSource){
 const file=join(dataDir,'workshop-allocation.json');let queue=Promise.resolve();
 async function read(){try{const bytes=await readFile(file,'utf8');if(Buffer.byteLength(bytes)>2097152)throw Error('Allocation record exceeds 2 MiB');const record=JSON.parse(bytes);if(record.version!==1||!Number.isSafeInteger(record.revision)||record.revision<1||typeof record.reviewer!=='string'||!record.reviewer.trim()||record.reviewer.length>80||typeof record.savedAt!=='string'||!Number.isFinite(Date.parse(record.savedAt)))throw Error('Invalid allocation record');await verifyAllocationSnapshot(record.snapshot);return record;}catch(e){if(e.code==='ENOENT')return {version:1,revision:0,snapshot:null};if(e.code)throw e;fail('Saved allocation is unreadable or unsupported; the original has been kept.',422);}}
 async function current(){const record=await read();if(!record.snapshot)return {...record,stale:false};const {jobs,capacity}=await loadSource();return {...record,stale:record.snapshot.sourceSha256!==await allocationSourceHash(jobs,capacity)};}
 return {read,current,save(input){const next=queue.then(async()=>{
  if(!Number.isSafeInteger(input?.expectedRevision)||input.expectedRevision<0||typeof input.reviewer!=='string'||!input.reviewer.trim()||input.reviewer.trim().length>80)fail('Provide the saved-plan revision and a reviewer name (1–80 characters)',400);
  const old=await read();if(old.revision===Number.MAX_SAFE_INTEGER)fail('Allocation revision exhausted',409);if(old.revision!==input.expectedRevision)fail('Saved allocation changed; reload before saving',409);
  const {jobs,capacity}=await loadSource();let snapshot;try{snapshot=await createAllocationSnapshot(jobs,capacity,input.startDate,input.horizonDays??366);}catch(e){fail(e.message,400);}
  if(snapshot.sourceSha256!==input.sourceSha256)fail('Jobs or capacity changed since review; reload jobs and capacity before saving',409);
  const record={version:1,revision:old.revision+1,reviewer:input.reviewer.trim(),savedAt:new Date().toISOString(),snapshot},text=JSON.stringify(record)+'\n';if(Buffer.byteLength(text)>2097152)fail('Allocation record exceeds 2 MiB',400);
  await mkdir(dataDir,{recursive:true});const temporary=join(dataDir,'.allocation-'+randomUUID()+'.tmp');try{await writeFile(temporary,text,{flag:'wx'});const fresh=await loadSource();if(await allocationSourceHash(fresh.jobs,fresh.capacity)!==snapshot.sourceSha256)fail('Jobs or capacity changed while saving; reload before saving',409);await rename(temporary,file);}finally{await rm(temporary,{force:true});}return {...record,stale:false};
 });queue=next.catch(()=>{});return next;}};
}
