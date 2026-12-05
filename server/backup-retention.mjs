import {constants} from 'node:fs';
import {open,lstat,readdir,unlink,realpath} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyVolumeArchive} from './volume-archive.mjs';
import {attachDrillReports} from './drill-report-index.mjs';

const LIMIT=128*1024*1024,LOCK='.terratec-retention.lock';
const sha=data=>createHash('sha256').update(data).digest('hex');
const identity=stat=>Object.fromEntries(['dev','ino','size','mtimeNs','ctimeNs'].map(key=>[key,String(stat[key])]));
function timestamp(name){
 const match=/^terratec-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\.ttbackup\.gz$/.exec(name);
 if(!match)return null;
 const [,y,m,d,h,min,s]=match,iso=`${y}-${m}-${d}T${h}:${min}:${s}.000Z`,date=new Date(iso);
 return Number.isFinite(date.getTime())&&date.toISOString()===iso?iso:null;
}
async function boundedRead(path,expected,limit){
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const before=await handle.stat({bigint:true});
  if(!before.isFile()||JSON.stringify(identity(before))!==JSON.stringify(expected))throw Error('Backup entry changed');
  if(before.size>BigInt(limit))throw Error('Backup entry exceeds size limit');
  const chunks=[];let total=0;
  for(;;){const buffer=Buffer.alloc(Math.min(65536,limit+1-total));const {bytesRead}=await handle.read(buffer,0,buffer.length,null);if(!bytesRead)break;total+=bytesRead;if(total>limit)throw Error('Backup entry exceeds size limit');chunks.push(buffer.subarray(0,bytesRead));}
  if(JSON.stringify(identity(await handle.stat({bigint:true})))!==JSON.stringify(expected))throw Error('Backup entry changed');
  return Buffer.concat(chunks,total);
 }finally{await handle.close();}
}
export async function backupInventory(directory,{reportsDir}={}){
 const root=resolve(directory),rootStat=await lstat(root,{bigint:true});
 if(!rootStat.isDirectory())throw Error('Backup directory must be a real directory');
 const names=(await readdir(root)).filter(name=>name!==LOCK).sort(),stats=new Map();
 for(const name of names)stats.set(name,await lstat(join(root,name),{bigint:true}));
 const archives=[],protectedEntries=[],companions=new Set();
 for(const name of names){
  if(!/^terratec-.*\.ttbackup\.gz$/.test(name))continue;
  const stat=stats.get(name),record={name,identity:identity(stat),createdAt:timestamp(name),status:'protected'};
  const sidecar=name+'.sha256';
  if(stats.has(sidecar)){companions.add(sidecar);record.companion={name:sidecar,identity:identity(stats.get(sidecar))};}
  try{
   if(!record.createdAt)throw Error('Unrecognized UTC backup timestamp');
   if(!stat.isFile())throw Error('Archive is a link or non-regular file');
   const bytes=await boundedRead(join(root,name),record.identity,LIMIT),verified=verifyVolumeArchive(bytes);
   record.archiveSha256=sha(bytes);record.manifestSha256=verified.sha256;record.fileCount=verified.fileCount;record.totalBytes=verified.totalBytes;
   if(record.companion){
    const sideStat=stats.get(sidecar);if(!sideStat.isFile())throw Error('Checksum companion is a link or non-regular file');
    const text=(await boundedRead(join(root,sidecar),record.companion.identity,8192)).toString('utf8');
    if(![record.archiveSha256+'  '+name+'\n',record.archiveSha256+' *'+name+'\n'].includes(text))throw Error('Checksum companion does not match archive');
    record.companion.sha256=sha(text);
   }
   record.status='verified';
  }catch(error){record.reason=error.message;}
  archives.push(record);
 }
 const archiveNames=new Set(archives.map(entry=>entry.name));
 for(const name of names){if(archiveNames.has(name)||companions.has(name))continue;protectedEntries.push({name,identity:identity(stats.get(name)),reason:'Unrecognized entry; never removed'});}
 const inventory={root,rootIdentity:{dev:String(rootStat.dev),ino:String(rootStat.ino)},archives,protectedEntries,summary:{verified:archives.filter(e=>e.status==='verified').length,protected:archives.filter(e=>e.status!=='verified').length+protectedEntries.length}};
 return reportsDir===undefined?inventory:attachDrillReports(inventory,reportsDir);
}
function retentionOptions(options){
 const {preserveDrilled=false,reportsDir}=options;
 if(typeof preserveDrilled!=='boolean')throw Error('preserveDrilled must be boolean');
 if(preserveDrilled?(typeof reportsDir!=='string'||!reportsDir.trim()):reportsDir!==undefined)throw Error('Use --preserve-drilled together with --reports DIRECTORY');
 return {preserveDrilled,reportsDir};
}
async function separateDirectories(backups,reports){
 const a=await realpath(backups),b=await realpath(reports),inside=(parent,child)=>{const path=relative(parent,child);return !path||(!isAbsolute(path)&&path!=='..'&&!path.startsWith('..'+sep));};
 if(inside(a,b)||inside(b,a))throw Error('Backup and report directories must be separate, non-overlapping trees');
}
export async function planBackupRetention(directory,keep,options={}){
 if(!Number.isSafeInteger(keep)||keep<1)throw Error('Keep must be a positive integer; at least one verified backup is retained');
 const {preserveDrilled,reportsDir}=retentionOptions(options);if(preserveDrilled)await separateDirectories(directory,reportsDir);
 const inventory=await backupInventory(directory,preserveDrilled?{reportsDir}:{}),verified=inventory.archives.filter(entry=>entry.status==='verified').sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 const protectedArchive=preserveDrilled?verified.find(entry=>entry.restoreDrill.lastPassed):null;
 if(preserveDrilled&&!protectedArchive)throw Error('No verified backup has a matching passed drill; retention is blocked');
 const selected=new Set(verified.slice(0,keep).map(entry=>entry.name));if(protectedArchive)selected.add(protectedArchive.name);
 const retained=verified.filter(entry=>selected.has(entry.name)).map(entry=>entry.name),remove=verified.filter(entry=>!selected.has(entry.name)).flatMap(entry=>[entry.name,...(entry.companion?[entry.companion.name]:[])]);
 const sizes=new Map(inventory.archives.flatMap(entry=>[[entry.name,Number(entry.identity.size)],...(entry.companion?[[entry.companion.name,Number(entry.companion.identity.size)]]:[])])),reclaimBytes=remove.reduce((total,name)=>total+sizes.get(name),0);
 const state={inventory,keep,retained,remove,reclaimBytes,...(preserveDrilled?{protection:{policy:'preserve-drilled',archive:protectedArchive.name,report:protectedArchive.restoreDrill.lastPassed.name,reportSha256:protectedArchive.restoreDrill.lastPassed.reportSha256,reportsDirectory:inventory.drillReports.directory,reportsSnapshotSha256:inventory.drillReports.snapshotSha256}}:{})};return {...state,mode:'dry-run',planSha256:sha(JSON.stringify(state))};
}
export async function applyBackupRetention(directory,keep,expectedPlan,options={}){
 if(typeof expectedPlan!=='string'||!/[a-f0-9]{64}/.test(expectedPlan)||expectedPlan.length!==64)throw Error('Apply requires the reviewed plan SHA-256');
 retentionOptions(options);const root=resolve(directory);if(!(await lstat(root)).isDirectory())throw Error('Backup directory must be a real directory');
 const lockPath=join(root,LOCK),lock=await open(lockPath,'wx',0o600),lockIdentity=identity(await lock.stat({bigint:true})),removed=[];
 try{
  await lock.writeFile(expectedPlan+'\n');
  const plan=await planBackupRetention(root,keep,options);if(plan.planSha256!==expectedPlan)throw Error('Backup inventory changed; review a fresh dry-run plan');
  const expected=new Map();for(const entry of plan.inventory.archives){expected.set(entry.name,entry.identity);if(entry.companion)expected.set(entry.companion.name,entry.companion.identity);}
  // Recheck every candidate before deleting the first file. External backup
  // writers must stay paused; this lock coordinates only this retention tool.
  for(const name of plan.remove)if(JSON.stringify(identity(await lstat(join(root,name),{bigint:true})))!==JSON.stringify(expected.get(name)))throw Error('Backup entry changed; review a fresh dry-run plan');
  for(const name of plan.remove){if(JSON.stringify(identity(await lstat(join(root,name),{bigint:true})))!==JSON.stringify(expected.get(name)))throw Error('Backup entry changed during retention');await unlink(join(root,name));removed.push(name);}
  return {...plan,mode:'applied',removed};
 }catch(error){if(removed.length)error.message+='; already removed: '+removed.join(', ');throw error;}
 finally{await lock.close();try{const current=identity(await lstat(lockPath,{bigint:true}));if(current.dev===lockIdentity.dev&&current.ino===lockIdentity.ino)await unlink(lockPath);}catch(error){if(error.code!=='ENOENT')throw error;}}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const [command,directory,...args]=process.argv.slice(2);if(!directory||!['list','prune'].includes(command))throw Error('Usage: backup-retention.mjs list DIRECTORY [--reports DIRECTORY] | prune DIRECTORY --keep N [--preserve-drilled --reports DIRECTORY] [--apply --plan SHA256]');
  let result;
  if(command==='list'){if(args.length&&!(args.length===2&&args[0]==='--reports'&&args[1]))throw Error('List accepts only a directory and optional --reports DIRECTORY');result=await backupInventory(directory,{reportsDir:args[1]});}
  else{
   const options=new Map();for(let i=0;i<args.length;i++){const flag=args[i];if(options.has(flag)||!['--keep','--apply','--plan','--preserve-drilled','--reports'].includes(flag))throw Error('Unknown or duplicate retention option');if(['--apply','--preserve-drilled'].includes(flag))options.set(flag,true);else{const value=args[++i];if(!value||value.startsWith('--'))throw Error('Missing retention option value');options.set(flag,value);}}
   const keepText=options.get('--keep');if(!keepText||!/^\d+$/.test(keepText))throw Error('Specify --keep N with a positive integer');
   if(options.has('--plan')&&!options.has('--apply'))throw Error('--plan requires --apply');
   const policy={preserveDrilled:options.has('--preserve-drilled'),reportsDir:options.get('--reports')};
   result=options.has('--apply')?await applyBackupRetention(directory,Number(keepText),options.get('--plan'),policy):await planBackupRetention(directory,Number(keepText),policy);
  }
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
 }catch(error){console.error(error.message);process.exitCode=1;}
}
