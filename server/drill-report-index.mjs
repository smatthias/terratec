import {constants} from 'node:fs';
import {open,lstat,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const LIMIT=1024*1024;
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const requireCheck=(value,message)=>{if(!value)throw Error(message);};
export function summarizeDrillReport(report){
 requireCheck(object(report)&&report.format==='terratec-restore-drill'&&report.version===1&&['passed','failed'].includes(report.status),'Unsupported restore-drill report');
 const started=Date.parse(report.startedAt),finished=Date.parse(report.finishedAt);
 requireCheck(typeof report.startedAt==='string'&&typeof report.finishedAt==='string'&&Number.isFinite(started)&&Number.isFinite(finished)&&finished>=started&&count(report.durationMs),'Invalid report timing');
 requireCheck(object(report.archive)&&object(report.runtime)&&object(report.checks)&&object(report.cleanup)&&typeof report.cleanup.removed==='boolean','Invalid report structure');
 requireCheck(Array.isArray(report.issues)&&report.issues.every(issue=>object(issue)&&typeof issue.stage==='string'&&typeof issue.message==='string')&&Array.isArray(report.warnings)&&report.warnings.every(w=>typeof w==='string'),'Invalid report diagnostics');
 for(const field of ['sha256','manifestSha256'])if(report.archive[field]!==undefined)requireCheck(hex(report.archive[field]),'Invalid archive hash');
 for(const field of ['fileCount','totalBytes'])if(report.archive[field]!==undefined)requireCheck(count(report.archive[field]),'Invalid archive totals');
 for(const field of ['node','platform','arch','corePath','staticDir'])requireCheck(typeof report.runtime[field]==='string'&&report.runtime[field].length>0,'Invalid runtime identity');
 if(report.status==='passed'){
  const checks=report.checks,startup=checks.startup,runtime=checks.runtime,restart=checks.restart;
  requireCheck(hex(report.archive.sha256)&&hex(report.archive.manifestSha256)&&count(report.archive.fileCount)&&count(report.archive.totalBytes)&&hex(report.runtime.coreSha256)&&hex(report.runtime.staticEntrySha256),'Passing report lacks archive/runtime fingerprints');
  requireCheck(report.issues.length===0&&report.cleanup.removed&&checks.restored===true&&checks.sourceUnchanged===true&&checks.copyUnchanged===true,'Passing report has failed or missing recovery checks');
  requireCheck(object(startup)&&startup.status==='ok'&&Array.isArray(startup.issues)&&startup.issues.length===0&&object(startup.storage)&&startup.storage.status==='ok'&&startup.storage.writable===true&&Array.isArray(startup.storage.issues)&&startup.storage.issues.length===0,'Passing report lacks clean storage diagnostics');
  requireCheck(object(runtime)&&runtime.health==='ok'&&runtime.geometryArea===24&&runtime.staticEntry==='ok'&&count(runtime.assetsChecked)&&object(runtime.collections)&&object(startup.storage.counts),'Passing report lacks runtime checks');
  for(const name of ['projects','jobs','customers'])requireCheck(count(runtime.collections[name])&&runtime.collections[name]===startup.storage.counts[name],'Passing report has inconsistent collection counts');
  requireCheck(object(restart)&&restart.health==='ok'&&restart.geometryArea===24&&restart.collectionCountsMatch===true,'Passing report lacks restart checks');
 }else requireCheck(report.issues.length>0,'Failed report lacks failure diagnostics');
 return {status:report.status,startedAt:report.startedAt,finishedAt:new Date(finished).toISOString(),durationMs:report.durationMs,archive:{sha256:report.archive.sha256,manifestSha256:report.archive.manifestSha256,fileCount:report.archive.fileCount,totalBytes:report.archive.totalBytes},runtime:{node:report.runtime.node,platform:report.runtime.platform,arch:report.runtime.arch,coreSha256:report.runtime.coreSha256,staticEntrySha256:report.runtime.staticEntrySha256},cleanupRemoved:report.cleanup.removed,warningCount:report.warnings.length,issues:report.issues.map(({stage,message})=>({stage,message}))};
}
async function readReport(path,expected){
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const before=await handle.stat({bigint:true});for(const key of ['dev','ino','size','mtimeNs','ctimeNs'])requireCheck(before[key]===expected[key],'Report changed before reading');requireCheck(before.isFile()&&before.size<=BigInt(LIMIT),'Report must be a regular file within 1 MiB');
  const chunks=[];let total=0;
  for(;;){const buffer=Buffer.alloc(Math.min(65536,LIMIT+1-total)),{bytesRead}=await handle.read(buffer,0,buffer.length,null);if(!bytesRead)break;total+=bytesRead;requireCheck(total<=LIMIT,'Report exceeds 1 MiB');chunks.push(buffer.subarray(0,bytesRead));}
  const after=await handle.stat({bigint:true});for(const key of ['dev','ino','size','mtimeNs','ctimeNs'])requireCheck(before[key]===after[key],'Report changed while reading');
  const bytes=Buffer.concat(chunks,total);return {...summarizeDrillReport(JSON.parse(bytes)),reportSha256:createHash('sha256').update(bytes).digest('hex')};
 }finally{await handle.close();}
}
export async function attachDrillReports(inventory,directory){
 const root=resolve(directory),rootStat=await lstat(root,{bigint:true});requireCheck(rootStat.isDirectory(),'Reports directory must be a real directory');
 const rootIdentity={dev:String(rootStat.dev),ino:String(rootStat.ino)},reports=[],ignored=[],observed=[];
 for(const name of (await readdir(root)).sort()){
  const stat=await lstat(join(root,name),{bigint:true}),entry={name,type:stat.isFile()?'file':stat.isDirectory()?'directory':'other',identity:Object.fromEntries(['dev','ino','size','mtimeNs','ctimeNs'].map(key=>[key,String(stat[key])]))};observed.push(entry);
  if(!name.endsWith('.json')){ignored.push({name,reason:'Not a JSON report'});continue;}
  try{requireCheck(stat.isFile(),'Report is a link or non-regular file');const report=await readReport(join(root,name),stat);entry.sha256=report.reportSha256;reports.push({name,...report});}catch(error){ignored.push({name,reason:error.message});}
 }
 // Timestamp order is a local report claim. Prefer failure on equal timestamps
 // so a simultaneous passing claim cannot mask a reported failure.
 reports.sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt)||(a.status===b.status?0:a.status==='failed'?-1:1)||a.name.localeCompare(b.name));
 const used=new Set(),archives=inventory.archives.map(entry=>{
  if(entry.status!=='verified')return {...entry,restoreDrill:{status:'unavailable',reason:'Archive is not verified'}};
  const matching=reports.filter(report=>report.archive.sha256===entry.archiveSha256&&report.archive.manifestSha256===entry.manifestSha256&&report.archive.fileCount===entry.fileCount&&report.archive.totalBytes===entry.totalBytes);
  for(const report of matching)used.add(report.name);
  return {...entry,restoreDrill:{status:matching[0]?.status??'missing',latest:matching[0]??null,lastPassed:matching.find(report=>report.status==='passed')??null,matchingReports:matching.length}};
 });
 return {...inventory,archives,drillReports:{directory:root,rootIdentity,snapshotSha256:createHash('sha256').update(JSON.stringify({rootIdentity,observed})).digest('hex'),scope:'Unsigned local report claims checked for consistency and matched by compressed/archive-manifest hashes and totals. No rerun, authenticity, trusted-clock, current-runtime or freshness guarantee. Report lookup alone does not alter retention.',validReports:reports.length,ignored,unmatched:reports.filter(report=>!used.has(report.name)).map(report=>({name:report.name,status:report.status,archiveSha256:report.archive.sha256??null}))}};
}
