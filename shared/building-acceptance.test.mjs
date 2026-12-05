import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateProject} from './project.mjs';
import {switchProjectRoom} from './project-rooms.mjs';
import {buildingQuantities,buildingQuantitiesJson,buildingQuantitiesCsv} from './building-quantities.mjs';
import {wallMaterialTakeoff} from './wall-takeoff.mjs';
import {wallProfileTakeoff} from './wall-profile-takeoff.mjs';
import {wallMaterialCostEstimate,wallMaterialCostJson,wallMaterialCostCsv} from './wall-material-cost.mjs';
import {buildingPlanDrawing,exportBuildingPlanSvg} from './building-plan-svg.mjs';
import {buildingSheetPreview} from './building-sheet-preview.mjs';
const p=validateProject(JSON.parse(await readFile(new URL('../fixtures/building-acceptance/source-v1.json',import.meta.url),'utf8')));
const expected=JSON.parse(await readFile(new URL('../fixtures/building-acceptance/expected-v1.json',import.meta.url),'utf8'));
const near=(actual,wanted)=>assert.ok(Math.abs(actual-wanted)<1e-8,`${actual} != ${wanted}`);
const fields=(actual,wanted)=>{for(const [key,value] of Object.entries(wanted))typeof value==='number'?near(actual[key],value):assert.equal(actual[key],value);};
const estimate=(source=p,assignments=expected.assignments,pricing=expected.pricing)=>wallMaterialCostEstimate(source,expected.profile,assignments,pricing);

test('R04 independent three-room quantities distinguish finish faces from construction and linked voids',()=>{
 const before=structuredClone(p),building=buildingQuantities(p),uniform=wallMaterialTakeoff(p,expected.profile);fields(building.totals,expected.building);fields(uniform.totals,expected.uniform);assert.equal(building.status,'non-overlapping-rooms');assert.equal(uniform.shared.length,1);assert.equal(uniform.shared[0].heightMismatch,true);assert.equal(uniform.shared[0].linkedOpeningPairs,1);
 assert.deepEqual(JSON.parse(buildingQuantitiesJson(p)),building);assert.match(buildingQuantitiesCsv(p),/"combinedFloorArea","36","m²"/);assert.deepEqual(p,before);
});

test('R04 per-wall materials, waste and integer costs match hand calculations',()=>{
 const before=structuredClone(p),q=wallProfileTakeoff(p,expected.profile,expected.assignments),cost=estimate();assert.equal(q.status,'available');assert.equal(cost.status,'available');assert.equal(cost.totalCents,expected.totalCents);
 for(const row of expected.groups){const group=q.materialGroups.find(g=>g.material===row.material),line=cost.lines.find(g=>g.material===row.material);near(group.netReferenceArea,row.netReferenceArea);near(group.nominalMaterialVolume,row.nominalMaterialVolume);fields(line,{purchaseVolumeM3:row.purchaseVolumeM3,lineCents:row.lineCents});}
 assert.deepEqual(JSON.parse(wallMaterialCostJson(p,expected.profile,expected.assignments,expected.pricing)),cost);assert.match(wallMaterialCostCsv(p,expected.profile,expected.assignments,expected.pricing),/"Total minor units","65585"/);assert.deepEqual(p,before);
});

test('R04 missing and zero rates remain distinct; shared-profile conflicts and unresolved/overlapping rooms withhold costs',()=>{
 assert.equal(estimate(p,expected.assignments,{...expected.pricing,rates:[]}).totalCents,null);
 const zero=estimate(p,expected.assignments,{...expected.pricing,rates:expected.pricing.rates.map(row=>({...row,unitRateCentsPerM3:0}))});assert.equal(zero.status,'available');assert.equal(zero.totalCents,0);
 const conflict=estimate(p,[...expected.assignments,{roomId:'room-b',wallId:'west',material:'R04 Panel',thicknessM:.1}]);assert.equal(conflict.status,'withheld-quantities');assert.equal(conflict.takeoffStatus,'conflicting-shared-profiles');assert.equal(conflict.totalCents,null);
 const unlinked=validateProject({...p,openingLinks:[]}),before=structuredClone(unlinked);assert.equal(wallMaterialTakeoff(unlinked,expected.profile).status,'unresolved-shared-openings');assert.equal(estimate(unlinked).totalCents,null);assert.deepEqual(unlinked,before);
 const overlapping=validateProject({...p,openingLinks:[],rooms:p.rooms.map(room=>room.id==='room-b'?{...room,placement:{x:0,z:0,rotation:0}}:room)}),q=buildingQuantities(overlapping);assert.equal(q.totals.combinedFloorArea,null);assert.equal(q.totals.combinedInteriorVolume,null);assert.equal(estimate(overlapping).totalCents,null);
});

test('R04 active-room changes and collection ordering cannot change whole-building totals or prices',()=>{
 const before=structuredClone(p);for(const entry of p.rooms){const switched=switchProjectRoom(p,entry.id);fields(buildingQuantities(switched).totals,expected.building);fields(wallMaterialTakeoff(switched,expected.profile).totals,expected.uniform);assert.equal(estimate(switched).totalCents,expected.totalCents);}
 const reordered=validateProject({...p,rooms:[...p.rooms].reverse()});fields(buildingQuantities(reordered).totals,expected.building);assert.equal(estimate(reordered).totalCents,expected.totalCents);assert.deepEqual(p,before);
});

test('R04 physical sheets and logical opening symbols match independent layout expectations',()=>{
 const before=structuredClone(p),drawing=buildingPlanDrawing(p),preview=buildingSheetPreview(p,expected.print);assert.equal(drawing.rooms.length,expected.plan.roomCount);assert.equal(drawing.openingRecords,expected.plan.openingRecords);assert.equal(drawing.openings.length,expected.plan.openingSymbols);assert.equal(drawing.connections.length,expected.plan.connections);assert.equal(drawing.adjacencies.length,expected.plan.adjacencies);
 fields(preview,{pageCount:5,width:210,height:297});assert.deepEqual(preview.tiles.map(tile=>[tile.row,tile.column]),[[1,1],[1,2],[1,3],[1,4],[1,5]]);near(preview.tiles[1].x-preview.tiles[0].x,3.6);assert.equal((preview.html.match(/<main class="sheet"/g)??[]).length,5);assert.match(preview.html,/@page\{size:A4 portrait/);assert.match(preview.html,/data-print-scale="1:20"/);
 const a3=buildingSheetPreview(p,{paper:'A3',orientation:'landscape',scale:100});fields(a3,{pageCount:1,width:420,height:297});assert.match(exportBuildingPlanSvg(p,{scale:100,paper:'A3',orientation:'landscape'}),/width="420mm" height="297mm"/);
 assert.throws(()=>buildingSheetPreview(p,{paper:'A4',orientation:'portrait',scale:20}),/does not fit/);assert.deepEqual(p,before);
});
