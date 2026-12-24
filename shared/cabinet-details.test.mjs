import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet,parseCabinetPlan} from './cabinet-generator.mjs';
import {frontCores,cornerTemplate,baySections,sectionSvg,sectionDocument} from './cabinet-details.mjs';
import {partCollisions} from './design-cnc.mjs';
import {camPlan} from './design-cam.mjs';

function example(){
  const recipe=cabinetRecipe();
  Object.assign(recipe.bays[0],{kind:'double',hinge:80});
  Object.assign(recipe.bays[1],{lower:330,run:415});
  return recipe;
}

test('drawer changes retain the front plane, finished height, stack gaps and original recipe',()=>{
  const recipe=example();
  const saved=parseCabinetPlan(JSON.stringify({format:'terratec-cabinet-plan',version:1,recipe}));
  assert.deepEqual(saved,recipe);
  const {design,fronts}=generateCabinet(saved);
  assert.deepEqual(partCollisions(design),[]);
  assert.deepEqual(fronts.slice(2).map(p=>[p.y,p.height]),[[20,330],[354,231],[589,231]]);
  for(const p of design.parts.filter(p=>p.name.endsWith('base'))){
    assert.equal(p.width,415);
    assert.equal(p.z+p.width,recipe.depth-recipe.thickness);
  }
  assert.deepEqual(generateCabinet(saved),generateCabinet(recipe));
});

test('mirrored hinge pilots appear on face B only and reach the CAM planner',()=>{
  const {design}=generateCabinet(example());
  const cam=camPlan(design);
  assert.equal(cam.ready,true);
  const doors=design.parts.filter(p=>p.name.includes('door'));
  assert.equal(doors.length,2);
  for(const [i,p] of doors.entries()){
    const pilots=p.features.filter(f=>f.face==='B');
    assert.deepEqual(pilots.map(f=>f.v),[64,96,p.width-96,p.width-64]);
    assert.ok(pilots.every(f=>f.u===(i?p.length-28:28)&&f.depth===10&&f.diameter===5));
    const program=cam.programs.find(c=>c.partId===p.id&&c.face==='B');
    assert.equal(program.blocks.flatMap(b=>b.moves).filter(m=>m.z===-10).length,4);
  }
  assert.equal(generateCabinet(cabinetRecipe()).holes,16);
});

test('invalid drawer settings and incompatible pilot layouts are rejected before export',()=>{
  for(const [i,patch] of [[1,{run:490}],[1,{run:99}],[1,{lower:700}],[1,{count:1}],
    [0,{hinge:390}],[0,{hinge:30}],[0,{hinge:'80'}],[0,{kind:'open'}],[0,{lower:200}],[1,{hinge:60}]]){
    const r=example();
    Object.assign(r.bays[i],patch);
    assert.throws(()=>generateCabinet(r));
  }
});

test('front templates use real arcs or straight mitres and reject holes in removed corners',()=>{
  const {design}=generateCabinet(example()),original=structuredClone(design);
  const cores=frontCores(design);
  assert.equal(cores.length,5);
  const p=cores[0].p;
  const svg=cornerTemplate(p,'fillet',12);
  assert.equal(svg.match(/A 12 12 0 0 1/g).length,4);
  assert.equal(cornerTemplate(p,'chamfer',12).match(/L /g).length,4);
  for(const r of [0,-5,Infinity,NaN,p.length/2,90])assert.throws(()=>cornerTemplate(p,'chamfer',r));
  assert.throws(()=>cornerTemplate({...p,features:[{u:3,v:3,diameter:5}]},'fillet',22),/intersects/);
  assert.throws(()=>cornerTemplate(p,'other',5));
  assert.deepEqual(original,design);
});

test('bay cuts include one leaf per double door and link each step to assembly panel numbers',()=>{
  const {design}=generateCabinet(example());
  const [doors,drawers]=baySections(design);
  assert.equal(doors.cut.filter(p=>p.name.includes('door')).length,1);
  assert.equal(drawers.cut.filter(p=>p.name.endsWith('base')).length,3);
  assert.equal(drawers.steps.length,4);
  for(const s of [doors,drawers]){
    const svg=sectionSvg(s);
    assert.doesNotMatch(svg,/NaN|Infinity/);
    for(const p of s.cut){
      assert.equal(design.parts[p.n-1].id,p.id);
      assert.ok(svg.includes('#'+p.n+' · Y '));
    }
  }
  design.name='<script>bad</script>';
  const doc=sectionDocument(design);
  assert.equal(doc.match(/<section>/g).length,2);
  assert.doesNotMatch(doc,/<script>/);
  assert.match(doc,/&lt;script&gt;/);
  const open=cabinetRecipe();
  open.bays=[{kind:'open',weight:1,count:0}];
  assert.deepEqual(frontCores(generateCabinet(open).design),[]);
});
