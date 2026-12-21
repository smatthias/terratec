import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet,parseCabinetPlan} from './cabinet-generator.mjs';
import {partSize} from './furniture-design.mjs';
import {camPlan} from './design-cam.mjs';
import {partCollisions} from './design-cnc.mjs';
import {rectangle} from './geometry.mjs';
import {parseProjectJson,serializeProjectJson} from './project-json.mjs';
import {manufacturingBatches} from './manufacturing.mjs';

const bay=(kind,count,weight=1)=>({kind,count,weight});
const project=design=>({name:'Studio',schemaVersion:9,units:'m',presets:[],furnitureDesigns:[design],
  room:{outline:rectangle(5,5),height:3,furniture:[],openings:[]}});
const costs=result=>Object.fromEntries(result.costs.map(c=>[c.key,c.quantity]));

test('default cabinet produces editable non-overlapping panels and stock totals matching manufacturing',()=>{
  const recipe=cabinetRecipe(),snapshot=structuredClone(recipe);
  const result=generateCabinet(recipe,'unit'),{design}=result;
  assert.deepEqual(recipe,snapshot);
  assert.equal(design.parts.length,24);
  assert.deepEqual(partCollisions(design),[]);
  assert.equal(camPlan(design).ready,true);
  assert.equal(result.holes,16);
  assert.deepEqual(costs(result),{sheet:3,edge:6.936,hinge:2,slide:3,pull:4,pin:8});
  assert.equal(result.totalCents,30540);
  const restored=parseProjectJson(serializeProjectJson(project(design)));
  assert.deepEqual(restored.furnitureDesigns[0],design);
  const [batch]=manufacturingBatches([{type:'design',designId:'unit',id:'placed',name:'Unit'}],[design]);
  assert.equal(batch.panelCount,24);
  assert.equal(batch.layout.sheets.length,3);
  assert.equal(batch.layout.unplaced.length,0);
});

test('unequal bays close exactly and opposing pins leave a solid web in the divider',()=>{
  const r={...cabinetRecipe(),width:1500,bays:[bay('open',2),bay('double',2,2),bay('single',0,3)]};
  const {design,layout,holes}=generateCabinet(r);
  assert.equal(layout[1].width,2*layout[0].width);
  assert.equal(layout[2].x+layout[2].width,r.width-r.thickness);
  const divider=design.parts.find(p=>p.name==='Divider 1');
  assert.equal(divider.features.length,8);
  assert.deepEqual(new Set(divider.features.map(f=>f.face)),new Set(['A','B']));
  assert.ok(divider.features.every(f=>2*f.depth<=r.thickness-3));
  assert.equal(holes,22);
  assert.deepEqual(partCollisions(design),[]);
});

test('drawer boxes respect running gaps, banding changes front cores and knobs require one hole',()=>{
  const r={...cabinetRecipe(),pitch:0,clearance:16,edge:2,bays:[bay('drawers',4)]};
  const {design,fronts,edges,holes}=generateCabinet(r);
  const base=design.parts.find(p=>p.name.endsWith('1 base'));
  assert.equal(base.x,r.thickness+16);
  assert.equal(partSize(base).x,r.width-2*r.thickness-32);
  assert.equal(holes,4);
  const first=design.parts.find(p=>p.name.endsWith('1 front'));
  assert.equal(first.length,fronts[0].width-4);
  assert.equal(first.width,fronts[0].height-4);
  assert.equal(first.features[0].u,first.length/2);
  assert.equal(edges.length,4);
  assert.equal(generateCabinet({...r,edge:0}).edges.length,0);
});

test('invalid layouts, unsupported rates and oversize material fail before design creation',()=>{
  for(const change of [{width:260,bays:[bay('open',0),bay('single',0)]},
      {height:300,bays:[bay('drawers',6)]},{height:300,bays:[bay('open',10)]},
      {stockLengthMm:150,stockWidthMm:180},{material:'steel'},{edge:4},{pitch:127},
      {rates:{...cabinetRecipe().rates,pin:-1}},{bays:[bay('drawers',1.5)]}])
    assert.throws(()=>generateCabinet({...cabinetRecipe(),...change}));
});

test('recipe import regenerates prices, ignores supplied totals and rejects oversized and unknown inputs',()=>{
  const recipe=cabinetRecipe(),packet={format:'terratec-cabinet-plan',version:1,recipe,estimate:{totalCents:0}};
  const loaded=parseCabinetPlan(JSON.stringify(packet));
  loaded.rates.slide+=1;
  assert.equal(generateCabinet(loaded).totalCents,generateCabinet(recipe).totalCents+300);
  assert.throws(()=>parseCabinetPlan(' '.repeat(32769)),/32 KiB/);
  assert.throws(()=>parseCabinetPlan(JSON.stringify({...packet,version:2})),/Unsupported/);
  assert.throws(()=>parseCabinetPlan(JSON.stringify({...packet,recipe:{...recipe,parts:[]}})),/fields/);
});

test('oversized generated projects fail the same serialization guard as the editor',()=>{
  const {design}=generateCabinet({...cabinetRecipe(),width:2100,bays:Array.from({length:6},()=>bay('drawers',6))});
  assert.throws(()=>serializeProjectJson(project(design)),/64 KiB/);
});
