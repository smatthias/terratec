import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet,cabinetPlanText,parseCabinetPlan} from './cabinet-generator.mjs';
import {wardrobe,wardrobeNames} from './wardrobe.mjs';
import {frontDrawing} from './front-drawing.mjs';
import {partCollisions} from './design-cnc.mjs';
import {camPlan} from './design-cam.mjs';

test('wardrobes fit default sheets, keep selected material and round-trip as legacy plans',()=>{
  const base={...cabinetRecipe(),material:'walnut'};
  for(let i=0;i<wardrobeNames.length;i++){
    const r=wardrobe(base,i),result=generateCabinet(r);
    assert.equal(r.name,wardrobeNames[i]);
    assert.ok(result.panels.every(p=>p.material==='walnut'));
    assert.deepEqual(partCollisions(result.design),[]);
    assert.equal(camPlan(result.design).ready,true);
    const text=cabinetPlanText(r,result);
    assert.equal(JSON.parse(text).version,1);
    assert.deepEqual(parseCabinetPlan(text),r);
  }
  assert.equal(base.width,1000);
  assert.throws(()=>wardrobe(base,-1));
  assert.throws(()=>generateCabinet(wardrobe({...base,stockWidthMm:800},1)),/exceeds/);
});

test('saved profiles regenerate per front, retain dimensions and block rectangular transfer',()=>{
  const r=wardrobe(cabinetRecipe(),1);
  r.bays[0].corner={kind:'fillet',size:15};
  r.bays[1].corner={kind:'chamfer',size:10};
  const result=generateCabinet(r);
  assert.equal(result.design,null);
  assert.equal(result.profiles.length,8);
  const packet=JSON.parse(cabinetPlanText(r,result));
  assert.equal(packet.version,2);
  packet.estimate.totalCents=0;
  const restored=parseCabinetPlan(JSON.stringify(packet));
  assert.deepEqual(generateCabinet(restored),result);
  assert.throws(()=>parseCabinetPlan(JSON.stringify({...packet,version:1})),/Unsupported/);
  restored.width=1150;
  assert.notEqual(generateCabinet(restored).profiles[0].path,result.profiles[0].path);
  for(const bay of restored.bays)delete bay.corner;
  assert.ok(generateCabinet(restored).design);
});

test('fillet and chamfer outlines have analytic areas, lengths and annotated drawings',()=>{
  const recipe=cabinetRecipe();
  for(const kind of ['fillet','chamfer']){
    recipe.bays[0].corner={kind,size:12};
    const {panels,profiles:[profile]}=generateCabinet(recipe);
    const p=panels.find(p=>p.id===profile.panel);
    assert.equal(profile.area,p.length*p.width-(kind==='fillet'?4-Math.PI:2)*144);
    assert.equal(profile.perimeter,2*(p.length+p.width)-96+(kind==='fillet'?2*Math.PI:4*Math.SQRT2)*12);
    const svg=frontDrawing(p,profile);
    assert.ok(svg.includes((kind==='fillet'?'R':'C')+'12 mm × 4'));
    assert.ok(svg.includes(p.length+' mm'));
    assert.ok(svg.includes(p.width+' mm'));
    assert.ok(svg.includes(profile.path));
  }
});

test('invalid corner inputs and drilling intersections cannot silently revert to square',()=>{
  const r=cabinetRecipe();
  for(const corner of [null,{kind:'other',size:10},{kind:'fillet',size:0},{kind:'fillet',size:300},
      {kind:'chamfer',size:10,extra:true},{kind:'fillet',size:'12'}]){
    r.bays[0].corner=corner;
    assert.throws(()=>generateCabinet(r));
  }
  r.bays[0].hinge=80;
  r.bays[0].corner={kind:'chamfer',size:95};
  assert.throws(()=>generateCabinet(r),/intersects/);
  r.bays[0].kind='open';
  assert.throws(()=>generateCabinet(r),/Open bays/);
});
