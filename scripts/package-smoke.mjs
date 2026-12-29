import {verifyReleaseArchive} from '../server/release-checksum.mjs';
import {createHash} from 'node:crypto';
import {exportBillingStoreBackup} from '../shared/billing-store-backup.mjs';
import {exportBillingImport} from '../shared/billing-import-adapter.mjs';
import {quoteCosting} from '../shared/quote.mjs';
import {allocationSourceHash} from '../shared/workshop-allocation-snapshot.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,cp,mkdir,writeFile,stat,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';

const temporary=await mkdtemp(join(tmpdir(),'terratec-install-'));
const name=`terratec-${process.platform}-${process.arch}`;
const archive=resolve('release',name+'.tar.gz');
const dataDir=join(temporary,'saved-data');
const backupDir=join(temporary,'offline-backup');
const compatibility=JSON.parse(await readFile(new URL('../fixtures/project-compatibility.json',import.meta.url),'utf8')).cases;
const frozenRecords=compatibility.map(fixture=>({fixture,bytes:JSON.stringify({id:fixture.id,updatedAt:'2026-01-01T00:00:00.000Z',project:fixture.project},null,2)+'\n'}));
let child,base,currentStorage;
const phases=[];
async function stop(){
  if(!child || !child.pid || child.exitCode!==null || child.signalCode!==null)return;
  const exited=once(child,'exit');
  const timeout=setTimeout(()=>child.kill('SIGKILL'),5000);
  child.kill();
  try{await exited;}finally{clearTimeout(timeout);}
}
async function start(installation,storage){
  // Select an available local port rather than assuming a fixed port is unused.
  const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  currentStorage=storage;
  base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,[join(installation,'start.mjs')],{cwd:tmpdir(),env:{...process.env,PORT:String(port),TERRATEC_DATA_DIR:storage},stdio:['ignore','pipe','pipe']});
  let log='',spawnError;child.on('error',error=>{spawnError=error;});
  child.stdout.on('data',chunk=>log+=chunk);child.stderr.on('data',chunk=>log+=chunk);
  let ready=false;
  for(let i=0;i<100;i++){
    if(spawnError)throw spawnError;
    if(child.exitCode!==null)throw new Error(log);
    try{ready=log.includes('TerraTec:')&&(await fetch(base+'/api/health')).ok;}catch{}
    if(ready)break;await new Promise(r=>setTimeout(r,50));
  }
  assert.ok(ready,log);
}
async function json(path,body,method='POST',expected=200){
  const response=await fetch(base+path,body===undefined?{}:{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal(response.status,expected,await response.clone().text());return response.json();
}
async function extract(destination,sourceArchive=archive){await verifyReleaseArchive(sourceArchive);execFileSync('tar',['-xzf',sourceArchive,'-C',destination]);return join(destination,name);}
const fixture={schemaVersion:1,units:'m',name:'Installed studio',room:{width:6,depth:4,height:2.8}};
let records,capacityRecord,allocationRecord,billingRecord;
async function verify(phase){
  const html=await (await fetch(base)).text();assert.match(html,/<div id="app">/);
  for(const asset of [...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/g)])assert.equal((await fetch(base+asset[1])).status,200);
  assert.equal((await fetch(base+'/missing.js')).status,404);
  assert.equal((await fetch(base+'/server/index.mjs')).status,404);
  assert.equal((await json('/api/geometry',fixture)).area,24);
  for(const [collection,record] of Object.entries(records)){
    assert.deepEqual(await json(`/api/${collection}/${record.id}`),record,`${phase}: ${collection} changed`);
    assert.ok((await json('/api/'+collection)).some(item=>item.id===record.id),`${phase}: missing list entry`);
  }
  for(const {fixture,bytes} of frozenRecords){
    assert.deepEqual(await json('/api/projects/'+fixture.id),{id:fixture.id,updatedAt:'2026-01-01T00:00:00.000Z',project:fixture.expected});
    assert.equal(await readFile(join(currentStorage,'projects',fixture.id+'.json'),'utf8'),bytes,`${phase}: legacy source file rewritten`);
  }
  assert.deepEqual(await json('/api/project'),compatibility[0].expected);
  assert.equal(await readFile(join(currentStorage,'project.json'),'utf8'),JSON.stringify(compatibility[0].project)+'\n');
  assert.deepEqual(await json('/api/workshops/capacity'),capacityRecord,phase+': workshop capacity changed');
  assert.deepEqual(await json('/api/workshops/allocation'),allocationRecord,phase+': reviewed allocation changed');
  assert.deepEqual(await json('/api/billing/reference'),billingRecord,phase+': reference billing changed');
  const storage=await json('/api/storage/check',{});assert.equal(storage.status,'ok');assert.equal(storage.writable,true);assert.equal(storage.counts.projects,compatibility.length+1);
  phases.push(phase);console.log('Extracted release passed: '+phase);
}
try{
  const releaseIntegrity=await verifyReleaseArchive(archive),download=join(temporary,'download'),rejected=join(temporary,'rejected');await mkdir(download);await mkdir(rejected);
  const downloadedArchive=join(download,name+'.tar.gz');for(const file of [name+'.tar.gz',name+'.tar.gz.sha256','verify-release.mjs','VERIFY.txt'])await cp(resolve('release',file),join(download,file));
  const standalone=JSON.parse(execFileSync(process.execPath,[join(download,'verify-release.mjs'),downloadedArchive],{cwd:tmpdir(),encoding:'utf8'}));assert.equal(standalone.sha256,releaseIntegrity.sha256);assert.match(await readFile(join(download,'VERIFY.txt'),'utf8'),/before extracting/);
  const tampered=await readFile(downloadedArchive);tampered[4]^=1;await writeFile(downloadedArchive,tampered);await assert.rejects(extract(rejected,downloadedArchive),/checksum mismatch/);assert.deepEqual(await readdir(rejected),[]);
  await rm(downloadedArchive+'.sha256');await assert.rejects(extract(rejected,downloadedArchive),{code:'ENOENT'});assert.deepEqual(await readdir(rejected),[]);
  await writeFile(downloadedArchive+'.sha256',releaseIntegrity.sha256+'  other.tar.gz\n');await assert.rejects(extract(rejected,downloadedArchive),/supplied archive basename/);assert.deepEqual(await readdir(rejected),[]);
  const checksumVerification={sha256:releaseIntegrity.sha256,bytes:releaseIntegrity.bytes,standaloneVerifier:true,tamperedRejectedBeforeExtraction:true,missingRejectedBeforeExtraction:true,wrongFilenameRejectedBeforeExtraction:true};
  phases.push('release checksum verification before extraction');console.log('Release checksums passed: standalone verifier and pre-extraction rejection checks');
  const installation=await extract(temporary);
  await mkdir(join(dataDir,'projects'),{recursive:true});
  for(const {fixture,bytes} of frozenRecords)await writeFile(join(dataDir,'projects',fixture.id+'.json'),bytes);
  await writeFile(join(dataDir,'project.json'),JSON.stringify(compatibility[0].project)+'\n');
  await start(installation,dataDir);
  const project=await json('/api/projects',fixture,'POST',201);
  const customer=await json('/api/customers',{name:'Recovery customer',email:'recovery@example.test',notes:'Keep across upgrades'},'POST',201);
  const cabinet={id:'recovery-cabinet',name:'Cabinet',type:'cabinet',width:.9,height:1.2,depth:.5,thickness:.018,shelves:1,x:0,z:0,rotation:0};
  const source={...project.project,room:{...project.project.room,furniture:[cabinet]}};
  const job=await json('/api/jobs',{name:'Recovery workshop job',project:source},'POST',201);
  await json(`/api/jobs/${job.id}/review`,{revision:1,expectedRevision:1,reviewer:'Install smoke',note:'Verified before backup'});
  await json(`/api/jobs/${job.id}/fulfilment`,{revision:1,expectedRevision:1,expectedEvent:0,status:'assigned',workshop:'Recovery workshop',dueDate:'2026-12-10',actor:'Install smoke',note:'Allocation recovery fixture'});
  records={projects:project,customers:customer,jobs:await json('/api/jobs/'+job.id)};
  assert.ok(records.jobs.revisions[0].manifest.summary.panels>0);
  capacityRecord=await json('/api/workshops/capacity',{expectedRevision:0,workshops:[{name:'Recovery workshop',sheetsPerDay:8,calendar:{workingDays:[1,2,3,4,5],closedDates:[]}}]},'PUT');
  allocationRecord=await json('/api/workshops/allocation',{expectedRevision:0,reviewer:'Install smoke',startDate:'2026-12-04',sourceSha256:await allocationSourceHash(await json('/api/jobs'),capacityRecord)},'PUT');
  const billingAt=records.jobs.updatedAt,billingQuote={id:'00000000-0000-4000-8000-000000000022',createdAt:billingAt,details:{customer:'Recovery customer',customerId:customer.id},costing:quoteCosting(records.jobs.revisions[0].manifest,1,{currency:'EUR',sheetRates:{oak:10000,birch:20000,white:30000},handleUnitCents:250,labourHourlyCents:6000,labourMinutesPerPanel:5,markupBps:1000}),lifecycle:{status:'accepted',events:[{number:1,status:'sent',actor:'Install smoke',note:'Synthetic receipt fixture',at:billingAt},{number:2,status:'accepted',actor:'Install smoke',note:'Synthetic receipt fixture',at:billingAt}]}},billingPacket=await exportBillingImport({jobId:job.id,jobName:records.jobs.name,updatedAt:billingAt,revision:{...records.jobs.revisions[0],quotes:[billingQuote]},quote:billingQuote},billingAt);
  await json('/api/billing/reference',{expectedRevision:0,packetText:billingPacket},'PUT');billingRecord=await json('/api/billing/reference');assert.equal(billingRecord.ledger[0].document.netCents,billingQuote.costing.totalCents);
  assert.match(execFileSync(process.execPath,[join(installation,'scripts/check-provider-workflow.mjs'),'--help'],{cwd:temporary,encoding:'utf8'}),/--run-provider/);
  const providerStatus=JSON.parse(execFileSync(process.execPath,[join(installation,'scripts/provider-status.mjs')],{cwd:temporary,encoding:'utf8',env:{...process.env,TERRATEC_STRIPE_TEST_KEY:'',TERRATEC_OPENAI_API_KEY:'',TERRATEC_OPENAI_MODEL:''}}));
  assert.equal(providerStatus.networkRequestsMade,false);assert.equal(providerStatus.providers.billing.status,'configuration-required');assert.equal(providerStatus.providers.assistedDesign.liveAcceptanceVerified,false);
  const stripePacketPath=join(temporary,'stripe-packet.json'),stripeMappingPath=join(temporary,'stripe-mapping.json');
  await writeFile(stripePacketPath,billingPacket);
  await writeFile(stripeMappingPath,JSON.stringify({
    accountId:'acct_Fixture',localCustomerId:customer.id,stripeCustomerId:'cus_Fixture',tax:{mode:'none'}
  }));
  const stripePreview=JSON.parse(execFileSync(process.execPath,[
    join(installation,'scripts/stripe-sandbox-draft.mjs'),stripePacketPath,stripeMappingPath
  ],{cwd:temporary,env:{...process.env,TERRATEC_DATA_DIR:dataDir},encoding:'utf8'}));
  assert.equal(stripePreview.expected.totalCents,billingQuote.costing.totalCents);
  assert.equal(stripePreview.record.revision,0);
  assert.match(await readFile(join(installation,'BILLING_IMPORT.md'),'utf8'),/Sandbox CLI/);
  phases.push('extracted Stripe sandbox draft preview');
  const preparationDir=join(temporary,'provider-acceptance-kit');
  const preparation=JSON.parse(execFileSync(process.execPath,[join(installation,'scripts/prepare-provider-kit.mjs'),
    '--out',preparationDir,'--synthetic'],{cwd:temporary,encoding:'utf8',env:{...process.env,TERRATEC_CORE:join(installation,'build/terratec-core')}}));
  assert.equal(preparation.networkRequestsMade,false);
  assert.equal(preparation.acceptanceComplete,false);
  const kitManifest=JSON.parse(await readFile(join(preparationDir,'preparation.json'),'utf8'));
  assert.equal(kitManifest.synthetic,true);
  assert.notEqual(kitManifest.packets[0].exportKey,kitManifest.packets[1].exportKey);
  phases.push('extracted offline synthetic provider preparation kit');
  const kitPreflight=JSON.parse(execFileSync(process.execPath,[join(installation,'scripts/provider-kit-preflight.mjs'),
    preparationDir],{cwd:temporary,encoding:'utf8'}));
  assert.equal(kitPreflight.inputsValid,true);
  assert.equal(kitPreflight.readyForOperatorReview,false);
  assert.equal(kitPreflight.acceptanceComplete,false);
  assert.equal(kitPreflight.networkRequestsMade,false);
  phases.push('extracted offline provider-kit preflight');
  await verify('fresh installation');
  await stop();
  await start(installation,dataDir);
  await verify('process restart');
  records.customers=await json('/api/customers/'+customer.id,{...customer,notes:'Updated after restart',expectedVersion:1},'PUT');
  assert.equal(records.customers.version,2);
  await json('/api/customers/'+customer.id,{...customer,expectedVersion:1},'PUT',409);
  await stop();
  // Copy only while stopped so the backup contains one consistent filesystem state.
  await cp(dataDir,backupDir,{recursive:true});
  // Reinstall the current archive into a new directory, remove the old application,
  // then reuse external data. This is installation replacement, not schema migration.
  const replacementRoot=join(temporary,'replacement');await mkdir(replacementRoot);
  const replacement=await extract(replacementRoot);await rm(installation,{recursive:true});
  await start(replacement,dataDir);
  await verify('replacement installation with external data');
  await stop();
  // Simulate loss of the working data directory; recover into a separate location.
  await rm(dataDir,{recursive:true});
  const restored=join(temporary,'restored-data');await cp(backupDir,restored,{recursive:true});
  await start(replacement,restored);
  await verify('offline backup recovery');
  const portableBillingBackup=await exportBillingStoreBackup(billingRecord),restoreStoreDir=join(temporary,'portable-billing-restore');await stop();await start(replacement,restoreStoreDir);await json('/api/billing/reference/restore',{expectedRevision:0,backupText:portableBillingBackup});assert.deepEqual(await json('/api/billing/reference'),billingRecord);await stop();await start(replacement,restoreStoreDir);assert.deepEqual(await json('/api/billing/reference'),billingRecord);await json('/api/billing/reference/restore',{expectedRevision:billingRecord.revision,backupText:portableBillingBackup},'POST',409);assert.deepEqual(await json('/api/billing/reference'),billingRecord);await stop();await start(replacement,restored);
  const offlineReport=JSON.parse(execFileSync(process.execPath,[join(replacement,'server/storage-check.mjs')],{cwd:tmpdir(),env:{...process.env,TERRATEC_DATA_DIR:restored},encoding:'utf8'}));assert.equal(offlineReport.status,'ok');
  for(const [collection,record] of Object.entries(records))assert.deepEqual(JSON.parse(await readFile(join(restored,collection,record.id+'.json'),'utf8')),record);
  // Reading is non-destructive; only an explicit save upgrades the stored project.
  const oldest=compatibility[0];
  const upgraded=await json('/api/projects/'+oldest.id,oldest.expected,'PUT');
  assert.equal(upgraded.id,oldest.id);
  assert.deepEqual(upgraded.project,oldest.expected);
  const upgradedBytes=await readFile(join(restored,'projects',oldest.id+'.json'),'utf8');
  assert.equal(JSON.parse(upgradedBytes).project.schemaVersion,6);
  await json('/api/projects/'+oldest.id,{...oldest.expected,schemaVersion:13},'PUT',400);
  assert.equal(await readFile(join(restored,'projects',oldest.id+'.json'),'utf8'),upgradedBytes);
  assert.equal(await readFile(join(backupDir,'projects',oldest.id+'.json'),'utf8'),frozenRecords[0].bytes);
  await stop();
  await assert.rejects(stat(join(replacement,'node_modules')),{code:'ENOENT'});
  assert.match(await readFile(join(replacement,'dist/fonts/DM-Sans-OFL.txt'),'utf8'),/SIL OPEN FONT LICENSE/);
  const recoveryGuide=await readFile(join(replacement,'RECOVERY.md'),'utf8');for(const command of ['volume-archive.mjs','restore-drill.mjs','backup-retention.mjs','--preserve-drilled'])assert.ok(recoveryGuide.includes(command),'Included recovery guide: '+command);assert.match(await readFile(join(replacement,'INSTALL.txt'),'utf8'),/RECOVERY.md/);
  const recoveryRoot=join(temporary,'packaged-recovery'),packageBackups=join(recoveryRoot,'backups'),packageReports=join(recoveryRoot,'reports'),extraSource=join(recoveryRoot,'untested-source');for(const path of [recoveryRoot,packageBackups,packageReports,extraSource])await mkdir(path);
  const invoke=(module,args=[],options={})=>execFileSync(process.execPath,[join(replacement,'server',module),...args],{cwd:tmpdir(),env:{...process.env,TERRATEC_CORE:join(replacement,'build/terratec-core'),TERRATEC_STATIC_DIR:join(replacement,'dist')},maxBuffer:16777216,...options});
  const oldArchive='terratec-20261201T120000Z.ttbackup.gz',packageArchive=join(packageBackups,oldArchive),volumeBytes=invoke('volume-archive.mjs',['export',restored]);await writeFile(packageArchive,volumeBytes);const verifiedArchive=JSON.parse(invoke('volume-archive.mjs',['verify'],{input:volumeBytes,encoding:'utf8'}));assert.equal(verifiedArchive.status,'ok');
  const packageDrillPath=join(packageReports,'packaged-drill.json'),drillResult=JSON.parse(invoke('restore-drill.mjs',[packageArchive,packageDrillPath],{encoding:'utf8'}));assert.equal(drillResult.status,'passed');const packageDrill=JSON.parse(await readFile(packageDrillPath,'utf8'));assert.equal(packageDrill.cleanup.removed,true);assert.equal(packageDrill.checks.sourceUnchanged,true);assert.equal(packageDrill.checks.copyUnchanged,true);for(const collection of ['projects','jobs','customers'])assert.equal(packageDrill.checks.runtime.collections[collection],offlineReport.counts[collection]);assert.equal(packageDrill.runtime.coreSha256,createHash('sha256').update(await readFile(join(replacement,'build/terratec-core'))).digest('hex'));assert.deepEqual(await readFile(packageArchive),volumeBytes);
  const packageInventory=JSON.parse(invoke('backup-retention.mjs',['list',packageBackups,'--reports',packageReports],{encoding:'utf8'}));assert.equal(packageInventory.archives[0].restoreDrill.status,'passed');
  const middleArchive='terratec-20261202T120000Z.ttbackup.gz',newArchive='terratec-20261203T120000Z.ttbackup.gz';for(const name of [middleArchive,newArchive]){await writeFile(join(extraSource,'note.txt'),name);await writeFile(join(packageBackups,name),invoke('volume-archive.mjs',['export',extraSource]));}
  const policyArgs=['prune',packageBackups,'--keep','1','--preserve-drilled','--reports',packageReports],packagePlan=JSON.parse(invoke('backup-retention.mjs',policyArgs,{encoding:'utf8'}));assert.deepEqual(packagePlan.retained,[newArchive,oldArchive]);assert.deepEqual(packagePlan.remove,[middleArchive]);const packageApplied=JSON.parse(invoke('backup-retention.mjs',[...policyArgs,'--apply','--plan',packagePlan.planSha256],{encoding:'utf8'}));assert.deepEqual(packageApplied.removed,[middleArchive]);assert.deepEqual(await readFile(packageArchive),volumeBytes);
  phases.push('extracted recovery guide and archive/drill/inventory/protected-retention CLIs');console.log('Packaged recovery tools passed from extracted installation');
  await mkdir('test-results' ,{recursive:true});await writeFile('test-results/packaged-restore-drill.json',JSON.stringify(packageDrill,null,2)+'\n');
  const packagedRecoveryTools={guideIncluded:true,archiveVerified:true,drillStatus:packageDrill.status,reportLinked:true,protectedRetained:packagePlan.retained,removed:packageApplied.removed,sourcePreserved:true,scope:'Extracted package CLI invocation with cwd outside the application; no npm installation in the extracted directory.'};
  await writeFile('test-results/package-recovery.json',JSON.stringify({platform:process.platform,architecture:process.arch,phases,collections:Object.keys(records),projectSchemaVersions:compatibility.map(f=>f.project.schemaVersion),explicitSaveUpgrade:true,packagedRecoveryTools,checksumVerification,scope:'Synthetic project schema 1–12 compatibility, non-destructive reads, explicit schema-6 save and current-archive recovery. Historical release binaries are not tested.'},null,2)+'\n');
}finally{await stop();await rm(temporary,{recursive:true,force:true});}
