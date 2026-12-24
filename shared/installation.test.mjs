import test from 'node:test';
import assert from 'node:assert/strict';
import {newStudy,buildingStudy,duplicateLevel,parseStudy,studyText,alignLevel} from './building-study.mjs';
import {removeService} from './installation.mjs';
import {installationSheets,installationSvg} from './installation-drawing.mjs';

const point=(id,type,x,z,h,links=[])=>({id,type,x,z,h,links});
function example(){
  const s=newStudy({name:'House',schemaVersion:1,units:'m',room:{width:6,depth:4,height:2.8}});
  duplicateLevel(s,0);
  s.levels[0].services=[point('a','switch',0,0,1,['b']),point('b','outlet',2,1,.5),
    point('c','manifold',0,0,0,['d']),point('e','stack',0,1,0)];
  s.levels[1].services=[point('d','tap',1,1,1),point('f','drain',1,1,0,['e'])];
  return s;
}
test('orthogonal routing includes slab, local height, storey placement and allowance',()=>{
  const s=example();
  const data=buildingStudy(s).services;
  assert.deepEqual(data.lengths,{cable:3.5,supply:6,drainage:4});
  assert.equal(data.order.supply,6*1.05);
  assert.equal(data.counts.tap,1);
  s.levels[1].x=4;
  assert.equal(buildingStudy(s).services.lengths.supply,10);
  alignLevel(s,1);
  assert.equal(buildingStudy(s).services.lengths.supply,6);
});
test('copy keeps local connections independent and does not multiply risers',()=>{
  const s=example();duplicateLevel(s,0);
  const a=buildingStudy(s).services;
  assert.equal(a.routes.length,4);
  assert.equal(a.lengths.cable,7);
  assert.equal(a.lengths.supply,9);
  removeService(s,'b');
  assert.equal(buildingStudy(s).services.lengths.cable,3.5);
  for(const p of s.levels[2].services)removeService(s,p.id);
  s.levels.pop();
  assert.equal(buildingStudy(s).services.routes.length,1);
});
test('rejects broken, duplicate, incompatible and unbounded routes',()=>{
  for(const patch of [{links:['a']},{links:['b','b']},{links:['d']},{links:['unknown']},{h:4},{x:Infinity},{id:'b'},{type:'__proto__'}]){
    const s=example();
    Object.assign(s.levels[0].services[0],patch);
    assert.throws(()=>buildingStudy(s));
  }
  const s=example();s.levels[0].services[1].links=['a'];
  assert.throws(()=>buildingStudy(s),/Duplicate/);
});
test('study reload recalculates totals and preserves legacy files',()=>{
  const s=example(),file=JSON.parse(studyText(s));
  file.quantities.services.lengths.cable=999;
  assert.deepEqual(buildingStudy(parseStudy(JSON.stringify(file))).services,buildingStudy(s).services);
  for(const l of s.levels)delete l.services;
  assert.deepEqual(buildingStudy(parseStudy(studyText(s))).services.nodes,[]);
});
test('printed plans escape storey names and display risers on intermediate floors',()=>{
  const s=example();duplicateLevel(s,0);s.levels[1].name='<script>bad</script>';
  const report=buildingStudy(s),html=installationSheets(report);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>|NaN|Infinity/);
  assert.equal((html.match(/<section>/g)||[]).length,3);
  assert.match(installationSvg(report,1),/stroke-dasharray/);
});
