import {constants} from 'node:fs';
import {open,lstat,mkdtemp,rm,link,readFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {verifyVolumeArchive,restoreVolumeArchive,exportVolumeArchive} from './volume-archive.mjs';
import {checkStartup} from './startup-check.mjs';
import {makeServer} from './index.mjs';
import {validProjectId} from './project-store.mjs';
import {validateCustomer} from '../shared/customers.mjs';
import {exportJobBackup,validateJobBackup} from '../shared/job-backup.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),LIMIT=128*1024*1024;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const requireCheck=(value,message)=>{if(!value)throw Error(message);};
async function archiveBytes(path){
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const stat=await handle.stat();requireCheck(stat.isFile()&&stat.size<=LIMIT,'Archive must be a regular file within the 128 MiB compressed limit');
  const chunks=[];let total=0;
  for(;;){const buffer=Buffer.alloc(Math.min(65536,LIMIT+1-total)),{bytesRead}=await handle.read(buffer,0,buffer.length,null);if(!bytesRead)break;total+=bytesRead;requireCheck(total<=LIMIT,'Archive exceeds compressed limit');chunks.push(buffer.subarray(0,bytesRead));}
  return Buffer.concat(chunks,total);
 }finally{await handle.close();}
}
async function withRuntime(config,probe){
 const server=makeServer(config);
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});return await probe('http://127.0.0.1:'+server.address().port);}
 finally{if(server.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
}
async function request(base,path,body){
 const response=await fetch(base+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6000)});
 requireCheck(response.ok,'Runtime request failed: '+path+' (HTTP '+response.status+')');return response.json();
}
const geometry={schemaVersion:1,units:'m',name:'Restore drill geometry',room:{width:6,depth:4,height:3}};
export async function restoreDrill({archivePath,reportPath,corePath=resolve(root,'build/terratec-core'),staticDir=resolve(root,'dist')}){
 const archive=resolve(archivePath),destination=resolve(reportPath);
 requireCheck(archive!==destination,'Report must differ from the archive');
 requireCheck((await lstat(dirname(destination))).isDirectory(),'Report parent must be an existing real directory');
 try{await lstat(destination);throw Error('Report already exists; choose a new report path');}catch(error){if(error.code!=='ENOENT')throw error;}
 const reportTemporary=join(dirname(destination),'.terratec-drill-report-'+randomUUID()),output=await open(reportTemporary,'wx',0o600);
 const started=performance.now(),report={format:'terratec-restore-drill',version:1,status:'failed',startedAt:new Date().toISOString(),archive:{path:archive},runtime:{node:process.version,platform:process.platform,arch:process.arch,corePath:resolve(corePath),staticDir:resolve(staticDir)},checks:{},issues:[],warnings:[],workspace:null,cleanup:{removed:false},scope:'Offline archive recovery in disposable storage; startup/storage diagnostics, recognized project/job/customer reads and validators, capacity/allocation/billing reads, native geometry, static entry/assets and loopback HTTP restart. Not a browser, image identity, cross-version migration or complete business-integrity certification.'};
 let stage='archive-read',workspace;
 try{
  const bytes=await archiveBytes(archive);report.archive.sha256=hash(bytes);stage='archive-verify';const verified=verifyVolumeArchive(bytes);Object.assign(report.archive,{manifestSha256:verified.sha256,fileCount:verified.fileCount,totalBytes:verified.totalBytes});
  stage='restore';workspace=await mkdtemp(join(tmpdir(),'terratec-restore-drill-'));report.workspace=workspace;await restoreVolumeArchive(workspace,bytes);report.checks.restored=true;
  const config={dataDir:workspace,corePath:resolve(corePath),staticDir:resolve(staticDir)};
  stage='startup';report.checks.startup=await checkStartup(config);requireCheck(report.checks.startup.status==='ok','Restored startup/storage diagnostics require attention');
  report.runtime.coreSha256=hash(await readFile(config.corePath));report.runtime.staticEntrySha256=hash(await readFile(join(config.staticDir,'index.html')));
  stage='api';report.checks.runtime=await withRuntime(config,async base=>{
   requireCheck((await request(base,'/api/health')).status==='ok','Health response is not ok');requireCheck((await request(base,'/api/geometry',geometry)).area===24,'Native geometry result mismatch');
   const response=await fetch(base,{signal:AbortSignal.timeout(6000)}),html=await response.text();requireCheck(response.ok&&/<div id="app">/.test(html),'Static application entry failed');
   const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/g)].map(match=>match[1]);for(const asset of assets)requireCheck((await fetch(base+asset,{method:'HEAD',signal:AbortSignal.timeout(6000)})).ok,'Static asset failed: '+asset);
   const collections={};
   for(const collection of ['projects','jobs','customers']){
    const items=await request(base,'/api/'+collection);requireCheck(Array.isArray(items),'Invalid collection response');requireCheck(items.length===report.checks.startup.storage.counts[collection],'Stored record count mismatch: '+collection);
    for(const item of items){
     requireCheck(validProjectId(item.id),'Invalid stored record ID');const record=await request(base,'/api/'+collection+'/'+item.id);requireCheck(record.id===item.id,'Stored record ID mismatch');
     if(collection==='jobs')await validateJobBackup(JSON.parse(await exportJobBackup(record)));
     if(collection==='customers'){validateCustomer(record);requireCheck(Number.isSafeInteger(record.version)&&record.version>0&&typeof record.updatedAt==='string'&&Number.isFinite(Date.parse(record.updatedAt)),'Invalid customer metadata');}
    }
    collections[collection]=items.length;
   }
   await request(base,'/api/workshops/capacity');const allocation=await request(base,'/api/workshops/allocation');if(allocation.stale)report.warnings.push('Saved workshop allocation is stale');await request(base,'/api/billing/reference');
   if(Object.values(collections).every(count=>count===0))report.warnings.push('No recognized project, job or customer records were found');
   return {health:'ok',geometryArea:24,staticEntry:'ok',assetsChecked:assets.length,collections};
  });
  stage='restart';report.checks.restart=await withRuntime(config,async base=>{requireCheck((await request(base,'/api/health')).status==='ok','Restart health failed');requireCheck((await request(base,'/api/geometry',geometry)).area===24,'Restart geometry failed');for(const [collection,count] of Object.entries(report.checks.runtime.collections))requireCheck((await request(base,'/api/'+collection)).length===count,'Restart collection count mismatch');return {health:'ok',geometryArea:24,collectionCountsMatch:true};});
  stage='copy-integrity';report.checks.copyUnchanged=verifyVolumeArchive(await exportVolumeArchive(workspace)).sha256===verified.sha256;requireCheck(report.checks.copyUnchanged,'Diagnostics changed the restored data copy');
  stage='source-integrity';report.checks.sourceUnchanged=hash(await archiveBytes(archive))===report.archive.sha256;requireCheck(report.checks.sourceUnchanged,'Source archive changed during the drill');report.status='passed';
 }catch(error){report.issues.push({stage,message:error.message});}
 finally{
  try{if(workspace)await rm(workspace,{recursive:true,force:true});report.cleanup.removed=true;}catch(error){report.status='failed';report.issues.push({stage:'cleanup',message:error.message});}
  report.finishedAt=new Date().toISOString();report.durationMs=Math.round(performance.now()-started);
  try{await output.writeFile(JSON.stringify(report,null,2)+'\n');await output.sync();await output.close();await link(reportTemporary,destination);}finally{await output.close().catch(()=>{});await rm(reportTemporary,{force:true});}
 }
 return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const [archivePath,reportPath,...args]=process.argv.slice(2),options={};if(!archivePath||!reportPath)throw Error('Usage: restore-drill.mjs ARCHIVE REPORT [--core EXECUTABLE] [--static DIRECTORY]');
  for(let i=0;i<args.length;i++){const flag=args[i],key=flag==='--core'?'corePath':flag==='--static'?'staticDir':null;if(!key||options[key]||!args[i+1]||args[i+1].startsWith('--'))throw Error('Invalid restore drill option');options[key]=args[++i];}
  const report=await restoreDrill({archivePath,reportPath,corePath:process.env.TERRATEC_CORE,staticDir:process.env.TERRATEC_STATIC_DIR,...options});process.stdout.write(JSON.stringify({status:report.status,report:resolve(reportPath),archiveSha256:report.archive.sha256,cleanup:report.cleanup})+'\n');if(report.status!=='passed')process.exitCode=1;
 }catch(error){console.error(error.message);process.exitCode=1;}
}
