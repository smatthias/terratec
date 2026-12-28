import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {checkDryRun} from '../scripts/check-grbl-dry-run.mjs';
import {partProgram,designProgram} from '../shared/cam-export.mjs';

const fixture=async name=>JSON.parse(await readFile(new URL('../fixtures/controller-grbl/'+name,import.meta.url)));
const source=await fixture('design-v1.json');
const profile={machineId:'test-only',controller:'GRBL 1.1h',operator:'Fixture',procedure:'Test v1',
  variant:'mm-native-plain-combined',limits:source.cam.machine};
function program(variant){
  const [units,arcs,numbering,face]=variant.split('-');
  const design={...source,cam:{...source.cam,units,arcs,lineNumbers:numbering==='numbered'}};
  return face==='combined'?designProgram(design):partProgram(design,'panel',face);
}
const nc=program(profile.variant);
const observed=reviewSha256=>({reviewSha256,observedAt:'2026-12-20T14:00:00.000Z',
  outcome:'interrupted',notes:'Fixture interruption'});

test('all 24 reference variants match the R06 exporter without hardware acceptance',async()=>{
  const pins=await fixture('r06-nc-sha256.json');
  assert.equal(Object.keys(pins).length,24);
  const identities=new Set();
  for(const [variant,hash] of Object.entries(pins)){
    const report=await checkDryRun({...profile,variant},program(variant));
    assert.equal(report.ncSha256,hash);
    assert.equal(report.status,'awaiting-operator');
    assert.equal(report.acceptanceComplete,false);
    identities.add(report.reviewSha256);
  }
  assert.equal(identities.size,24);
});

test('incomplete profiles, excessive feed, stock and fixture conflicts block comparison',async()=>{
  const limits=profile.limits;
  for(const changes of [{maxFeed:100},{travelX:50},{fixtures:[{id:'clamp',x:20,y:20,width:10,height:10,topZ:10}]}])
    await assert.rejects(checkDryRun({...profile,limits:{...limits,...changes}},nc),/blocked/);
  const {fixtures,...partial}=limits;
  await assert.rejects(checkDryRun({...profile,limits:partial},nc),/fields/);
  await assert.rejects(checkDryRun({...profile,controller:'GRBL 0.9'},nc),/controller/);
  await assert.rejects(checkDryRun({...profile,variant:'unknown'},nc),/variant/);
  await assert.rejects(checkDryRun(profile,nc+' '),/differs/);
});

test('interruption and discrepancies stay on hold and setup changes invalidate observations',async()=>{
  const record=observed((await checkDryRun(profile,nc)).reviewSha256);
  for(const outcome of ['interrupted','discrepancy','completed']){
    const report=await checkDryRun(profile,nc,{...record,outcome});
    assert.equal(report.status,outcome==='completed'?'awaiting-independent-review':'hold');
    assert.equal(report.acceptanceComplete,false);
  }
  for(const change of [{operator:'Other'},{machineId:'Other'},{procedure:'v2'},
    {limits:{...profile.limits,travelX:230}}])
    await assert.rejects(checkDryRun({...profile,...change},nc,record),/different setup/);
  await assert.rejects(checkDryRun(profile,nc,{...record,outcome:'resume'}),/outcome/);
  await assert.rejects(checkDryRun(profile,nc,{...record,notes:''}),/text/);
  await assert.rejects(checkDryRun(profile,nc,{...record,acceptanceComplete:true}),/fields/);
});

test('CLI rechecks retained inputs after restart, signals hold and preserves files',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'grbl-review-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const paths=['profile.json','program.nc','record.json'].map(name=>join(dir,name));
  const run=(...args)=>spawnSync(process.execPath,['scripts/check-grbl-dry-run.mjs',...args],{encoding:'utf8'});
  await writeFile(paths[0],JSON.stringify(profile));
  await writeFile(paths[1],nc);
  const first=run(...paths.slice(0,2));
  assert.equal(first.status,0,first.stderr);
  const record=JSON.stringify(observed(JSON.parse(first.stdout).reviewSha256));
  await writeFile(paths[2],record);
  const second=run(...paths);
  assert.equal(second.status,3,second.stderr);
  assert.equal(JSON.parse(second.stdout).status,'hold');
  assert.equal(await readFile(paths[2],'utf8'),record);
  assert.equal(await readFile(paths[1],'utf8'),nc);
  assert.equal(run(paths[0],dir).status,1);
  assert.equal(run('--resume').status,2);
});
