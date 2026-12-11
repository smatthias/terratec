// Test-only consumer gate. Runs the pinned upstream parser in $C check mode.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateDesign} from '../shared/furniture-design.mjs';
import {camPlan} from '../shared/design-cam.mjs';
import {partProgram,designProgram} from '../shared/cam-export.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const executable=process.env.TERRATEC_GRBL_VALIDATOR,reference=process.env.TERRATEC_GRBL_REFERENCE;
if(!executable||!reference) throw Error('Prepare the pinned GRBL consumer; TERRATEC_GRBL_VALIDATOR and TERRATEC_GRBL_REFERENCE are required');
const output=path.join(root,'test-results/grbl-controller');await mkdir(output,{recursive:true});
const sha=data=>createHash('sha256').update(data).digest('hex');
const sourceBytes=await readFile(path.join(root,'fixtures/controller-grbl/design-v1.json'));
const source=JSON.parse(sourceBytes),sourceHash=sha(sourceBytes);
assert.equal(sourceHash,'6957ef2eb88b3ba8604952970f1aca1b0172f01aead27281cb3dbcbbefb6043c','frozen controller acceptance fixture');
const consumer=JSON.parse(await readFile(reference,'utf8'));
assert.equal(sha(await readFile(executable)),consumer.executableSha256,'prepared consumer executable identity');
const pins=JSON.parse(await readFile(path.join(root,'fixtures/controller-grbl/consumer-v1.json'),'utf8'));
assert.deepEqual(consumer.references,pins.map(p=>({...p,checksumVerified:true})), 'expected exact upstream references');
const report={status:'running',sourceSha256:sourceHash,consumer,accepted:[],rejected:[],softwareBlocked:[]};
// Deliberately changed legal GRBL state. The exported startup must restore its
// own frame/modes before moving. This is passed to the actual upstream parser.
const prefix='$C\nG55 G20 G91 G18 G93\nG92 X1 Y2 Z3\nG43.1 Z4\nM3 S1000\nM8\n';
async function consume(name,text) {
  const file=path.join(output,name+'.nc');await writeFile(file,text);
  const cwd=await mkdtemp(path.join(tmpdir(),'terratec-grbl-'));
  try {
    const result=spawnSync(executable,[file],{cwd,encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
    if(result.error||result.signal) throw result.error||Error('Consumer signal '+result.signal);
    await writeFile(path.join(output,name+'.log'),result.stdout+result.stderr);
    return {result,file,ncSha256:sha(text)};
  } finally {await rm(cwd,{recursive:true,force:true});}
}
try {
  for(const units of ['mm','inch']) for(const arcs of ['native','lines']) for(const lineNumbers of [false,true]) {
    const design=validateDesign({...source,cam:{...source.cam,units,arcs,lineNumbers}}),plan=camPlan(design);
    assert.equal(plan.issues.filter(i=>i.severity==='error').length,0,'independent fixture setup is clear');
    assert.equal(plan.programs.length,2,'A/B faces');
    assert.ok(plan.programs[0].blocks.some(b=>b.moves.some(m=>m.g===2||m.g===3)),'fixture includes helical bore');
    assert.ok(plan.programs[0].blocks.length>=3,'drill, pocket and profile tools');
    for(const face of ['A','B','combined']) {
      const nc=face==='combined'?designProgram(design):partProgram(design,'panel',face);
      const programs=face==='combined'?plan.programs:plan.programs.filter(p=>p.face===face);
      const name=[units,arcs,lineNumbers?'numbered':'plain',face].join('-');
      await writeFile(path.join(output,name+'.export.nc'),nc);
      const {result,ncSha256:checkInputSha256}=await consume(name,prefix+nc);
      assert.equal(result.status,0,`${name}: ${result.stdout.slice(-1000)}`);
      assert.match(result.stdout,/\[MSG:Enabled\]/,'entered upstream check mode');
      assert.match(result.stdout,/\[MSG:Pgm End\]/,'reached program end');
      assert.doesNotMatch(result.stdout,/error:|EXITING|ALARM:/);
      const positions=[...result.stdout.matchAll(/\[TTPOS:([-\d.]+),([-\d.]+),([-\d.]+)\]/g)].map(m=>m.slice(1).map(Number));
      if(face==='B'||face==='combined') assert.ok(positions.some(p=>Math.abs(p[0]-20)<.004&&Math.abs(p[1]-70)<.004&&Math.abs(p[2]-1)<.004),`${name}: independently specified face-B mirrored approach`);
      const moves=programs.flatMap(p=>p.blocks.flatMap(b=>b.moves));
      let cursor=0;
      for(const move of moves) {
        const expected=[move.x,move.y,move.z];
        while(cursor<positions.length&&!expected.every((v,k)=>Math.abs(v-positions[cursor][k])<.004))cursor++;
        assert.ok(cursor<positions.length,`${name}: actual parser did not reach expected move ${JSON.stringify(expected)}`);
        cursor++;
      }
      const first=positions[prefix.trimEnd().split('\n').length+nc.split('\n').findIndex(line=>/\bG0\s+Z/.test(line))];
      assert.ok(first&&Math.abs(first[2]-5)<.004,`${name}: first clearance uses cleared G54 offsets`);
      report.accepted.push({name,sourceSha256:sha(JSON.stringify(design)),ncSha256:sha(nc),checkInputSha256,expectedMoveCount:moves.length,parsedPositions:positions.length,mode:'upstream GRBL $C'});
    }
  }
  const invalid={unsupportedToolChange:'M6',absoluteArcCentres:'G90.1',conflictingUnits:'G20 G21',missingFeed:'G21 G90 G94\nG1 X1',invalidArcRadius:'G21 G90 G17 G94\nG0 X0 Y0\nG2 X20 Y0 I1 J0 F100',lineOverflow:'G1 X'+'1'.repeat(90)};
  for(const [name,nc] of Object.entries(invalid)) {
    const {result}=await consume('reject-'+name,'$C\n'+nc+'\n');
    assert.notEqual(result.status,0,`${name} must be rejected`);
    assert.match(result.stdout,/error:/,`${name}: explicit controller error`);
    report.rejected.push({name,status:result.status,error:result.stdout.match(/error:[^\r\n]+/)?.[0]});
  }
  for(const [name,machine] of Object.entries({stock:{...source.cam.machine,travelX:50},feed:{...source.cam.machine,maxFeed:100},fixture:{...source.cam.machine,fixtures:[{id:'clamp',x:20,y:20,width:10,height:10,topZ:10}]}})) {
    const design={...source,cam:{...source.cam,machine}};
    assert.throws(()=>designProgram(design),/Resolve CAM errors/);
    report.softwareBlocked.push(name);
  }
  assert.equal(sha(await readFile(path.join(root,'fixtures/controller-grbl/design-v1.json'))),sourceHash,'retained source fixture');
  report.status='passed';
} finally {await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');}
console.log(`GRBL 1.1h consumer passed: ${report.accepted.length} programs, ${report.rejected.length} controller rejections, ${report.softwareBlocked.length} setup blocks; source ${sourceHash}`);
