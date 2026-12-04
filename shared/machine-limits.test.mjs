import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MACHINE_LIMIT_DEFAULTS as defaults,validateMachineLimits} from './machine-limits.mjs';
import {machineLimitIssues} from './machine-limit-checks.mjs';
import {createDesign,updateCam} from './furniture-design-edit.mjs';
import {validateDesign} from './furniture-design.mjs';
import {camPlan} from './design-cam.mjs';
import {designProgram,partProgram} from './cam-export.mjs';
const design=()=>{let n=0;return createDesign({id:'machine-box',name:'Machine box',template:'box',makeId:()=> 'm'+(++n)});};
test('machine limits persist through design normalization and can be disabled',()=>{
 const base=design(),enabled=updateCam(base,{machine:{...defaults}});assert.deepEqual(validateDesign(JSON.parse(JSON.stringify(enabled))).cam.machine,defaults);assert.ok(camPlan(enabled).ready);assert.equal(updateCam(enabled,{machine:null}).cam?.machine,undefined);assert.equal(base.cam?.machine,undefined);
 for(const patch of [{maxRpm:NaN},{travelX:0},{offsetY:-1},{offsetX:2500},{maxFeed:'6000'}])assert.throws(()=>validateMachineLimits({...defaults,...patch}),/Machine/);
 assert.throws(()=>validateMachineLimits({}),/Machine/);
});
test('each machine limit blocks both aggregate and individual NC export',()=>{
 for(const [key,value,code] of [['travelX',100,'STOCK'],['maxDepth',1,'Z'],['maxSafeZ',1,'Z'],['maxFeed',100,'FEED'],['maxRpm',1000,'RPM'],['maxToolDiameter',1,'TOOL'],['offsetX',0,'XY']]) {
  const d=updateCam(design(),{machine:{...defaults,[key]:value}}),plan=camPlan(d);assert.equal(plan.ready,false,key);const issue=plan.issues.find(i=>i.code==='MACHINE_'+code);assert.ok(issue,key);assert.throws(()=>designProgram(d),/Resolve CAM errors/);const p=plan.programs.find(p=>p.partId===issue.partId);assert.throws(()=>partProgram(d,p.partId,p.face),/Resolve CAM errors/);
 }
});
test('arc bounds include interior extrema missed by endpoint checks and respect cutter radius',()=>{
 const p={partId:'arc',name:'Arc panel',face:'B',sheet:{lengthMm:10,widthMm:10},blocks:[{tool:{diameter:2,feed:100,plunge:100,rpm:1000},moves:[{g:0,x:5,y:5,z:2},{g:3,x:5,y:5,z:-1,i:0,j:10,f:100}]}]};
 const m={...defaults,offsetX:2,offsetY:2,travelX:30,travelY:20};assert.ok(machineLimitIssues([p],m).some(i=>i.code==='MACHINE_XY'));assert.equal(machineLimitIssues([p],undefined).length,0);
});
test('enabling permissive limits preserves existing generated NC content',()=>{
 const base=design();assert.equal(designProgram(updateCam(base,{machine:{...defaults}})),designProgram(base));
});
const fixture={id:'clamp',x:20,y:20,width:10,height:10,topZ:10};
const setup=fixtures=>({...defaults,fixtures});
const program=moves=>({partId:'panel',name:'Panel',face:'A',sheet:{lengthMm:100,widthMm:100},blocks:[{tool:{diameter:2,feed:100,plunge:100,rpm:1000},moves}]});
const fixtureIssues=(moves,fixtures=[fixture])=>machineLimitIssues([program(moves)],setup(fixtures)).filter(i=>i.code==='MACHINE_FIXTURE');
test('fixture rectangles persist and reject invalid IDs, sizes, coordinates and counts',()=>{
 const enabled=updateCam(design(),{machine:setup([fixture])});assert.deepEqual(validateDesign(JSON.parse(JSON.stringify(enabled))).cam.machine.fixtures,[fixture]);assert.deepEqual(validateMachineLimits(defaults),defaults);
 for(const fixtures of [null,[fixture,fixture],[{...fixture,id:''}],[{...fixture,width:0}],[{...fixture,topZ:-1}],[{...fixture,x:NaN}],[{...fixture,x:-41}],[{...fixture,x:2490}],[{...fixture,extra:1}],Array.from({length:33},(_,i)=>({...fixture,id:String(i)}))])assert.throws(()=>validateMachineLimits(setup(fixtures)),/Machine fixture/);
});
test('fixture checks include swept rapid/cutting paths, touching radius, and vertical clearance',()=>{
 for(const g of [0,1]){assert.equal(fixtureIssues([{g:0,x:0,y:25,z:5},{g,x:50,y:25,z:5,f:100}]).length,1);assert.equal(fixtureIssues([{g:0,x:0,y:25,z:11},{g,x:50,y:25,z:11,f:100}]).length,0);}
 assert.equal(fixtureIssues([{g:0,x:19,y:25,z:10}]).length,1);assert.equal(fixtureIssues([{g:0,x:18.9,y:25,z:10}]).length,0);
 assert.equal(fixtureIssues([{g:0,x:25,y:25,z:15},{g:1,x:25,y:25,z:-5,f:100}]).length,1);
});
test('fixture checks include full-circle arc extrema, separate fixture IDs and both panel faces',()=>{
 const moves=[{g:0,x:5,y:5,z:5},{g:3,x:5,y:5,z:-1,i:0,j:10,f:100}],f={...fixture,x:4,y:24,width:2,height:2};assert.equal(fixtureIssues(moves,[f]).length,1);
 const p=program([{g:0,x:25,y:25,z:5}]);const issues=machineLimitIssues([p,{...p,face:'B'}],setup([fixture,{...fixture,id:'second'}]));assert.equal(issues.filter(i=>i.code==='MACHINE_FIXTURE').length,4);assert.deepEqual(new Set(issues.map(i=>i.fixtureId)),new Set(['clamp','second']));
});
test('fixture crossings between tool blocks are checked',()=>{
 const p=program([{g:0,x:0,y:25,z:5}]);p.blocks.push({...p.blocks[0],moves:[{g:0,x:50,y:25,z:5}]});assert.ok(machineLimitIssues([p],setup([fixture])).some(i=>i.code==='MACHINE_FIXTURE'));
});
test('blocked fixture setup refuses combined and individual NC while clear setup preserves bytes',()=>{
 const base=design(),blocked=updateCam(base,{machine:setup([{...fixture,x:-5,y:-5,width:10,height:10}])}),plan=camPlan(blocked),issue=plan.issues.find(i=>i.code==='MACHINE_FIXTURE');assert.ok(issue);assert.equal(plan.ready,false);assert.throws(()=>designProgram(blocked),/Resolve CAM errors/);const p=plan.programs.find(p=>p.partId===issue.partId);assert.throws(()=>partProgram(blocked,p.partId,p.face),/Resolve CAM errors/);
 const clear=updateCam(base,{machine:setup([{...fixture,x:2300,y:1100}])});assert.equal(designProgram(clear),designProgram(base));assert.equal(designProgram(updateCam(clear,{machine:null})),designProgram(base));
});
test('fixture face selectors persist and legacy fixtures still apply to both faces',()=>{
 for(const face of ['A','B'])assert.deepEqual(validateMachineLimits(setup([{...fixture,face}])).fixtures,[{...fixture,face}]);
 for(const face of ['both','C','',null,1])assert.throws(()=>validateMachineLimits(setup([{...fixture,face}])),/fixture face/);
 const p=program([{g:0,x:25,y:25,z:5}]);for(const face of ['A','B']){const issues=machineLimitIssues([p,{...p,face:'B'}],setup([{...fixture,face}]));assert.equal(issues.length,1);assert.equal(issues[0].face,face);}
 assert.equal(machineLimitIssues([p,{...p,face:'B'}],setup([fixture])).length,2);
});
test('a blocked face does not prevent export of the clear face of the same panel',()=>{
 const base=design(),both=camPlan(base).programs.find(p=>p.face==='B'),clamp={...fixture,x:-5,y:-5,width:10,height:10,face:'A'};
 const enabled=updateCam(base,{machine:setup([clamp])});assert.throws(()=>partProgram(enabled,both.partId,'A'),/Resolve CAM errors/);assert.equal(partProgram(enabled,both.partId,'B'),partProgram(base,both.partId,'B'));assert.throws(()=>designProgram(enabled),/Resolve CAM errors/);
 const bOnly=updateCam(base,{machine:setup([{...clamp,x:0,y:0,width:1500,height:1000,face:'B'}])});assert.throws(()=>partProgram(bOnly,both.partId,'B'),/Resolve CAM errors/);assert.equal(partProgram(bOnly,both.partId,'A'),partProgram(base,both.partId,'A'));
 assert.equal(validateDesign(JSON.parse(JSON.stringify(enabled))).cam.machine.fixtures[0].face,'A');
});
