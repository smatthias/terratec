import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateProject} from './project.mjs';
import {exportBuildingDxf,readBuildingDxf,verifyBuildingDxf,MAX_BUILDING_DXF_BYTES} from './building-dxf.mjs';
const project=JSON.parse(await readFile(new URL('../fixtures/building-acceptance/source-v1.json',import.meta.url),'utf8'));
const original=exportBuildingDxf(project),body='0\nSECTION\n2\nENTITIES\n';
const changeEntities=edit=>{const [prefix,tail]=original.split(body);return prefix+body+edit(tail);};

test('building DXF is deterministic, millimetre/north-up and leaves source data unchanged',()=>{
 const before=structuredClone(project);assert.equal(exportBuildingDxf(project),original);const entities=readBuildingDxf(original);assert.equal(entities.length,22);const north=entities.find(e=>e.source.kind==='wall'&&e.source.roomId==='room-a'&&e.source.wallId==='north');assert.deepEqual([north.x,north.y,north.x2,north.y2],[-3000,2000,3000,2000]);assert.equal(entities.filter(e=>e.type==='ARC').length,1);assert.equal(verifyBuildingDxf(project,original).units,'mm');assert.deepEqual(project,before);
});
test('an independently audited and resaved R2000 file retains geometry and source identifiers',async()=>{
 const text=await readFile(new URL('../fixtures/building-dxf/independent-roundtrip-v1.dxf',import.meta.url),'utf8');assert.equal(verifyBuildingDxf(project,text).status,'consistent');
 const reordered=original.replace('{"kind":"wall","roomId":"room-a","wallId":"north"}','{"wallId":"north","kind":"wall","roomId":"room-a"}');assert.equal(verifyBuildingDxf(project,reordered).status,'consistent');
});
test('wrong units, edited coordinates, unsupported entities and lost identifiers are rejected',()=>{
 const cases=[original.replace('$INSUNITS\n70\n4','$INSUNITS\n70\n6'),changeEntities(s=>s.replace('11\n3000\n','11\n3001\n')),changeEntities(s=>s.replace('0\nLINE\n','0\nCIRCLE\n')),changeEntities(s=>s.replace('1001\nTERRATEC\n','1001\nOTHER\n')),changeEntities(s=>s.replace('30\n0\n','30\n1\n'))];for(const text of cases)assert.throws(()=>verifyBuildingDxf(project,text));
 assert.throws(()=>readBuildingDxf(original.replace('$INSUNITS\n70\n4','$INSUNITS\n70\n4\n9\n$INSUNITS\n70\n4')));assert.throws(()=>readBuildingDxf('x'.repeat(MAX_BUILDING_DXF_BYTES+1)));assert.throws(()=>readBuildingDxf(original+'junk'));assert.throws(()=>readBuildingDxf(original.replace('ENDSEC\n0\nSECTION','SECTION\n0\nSECTION')));
});
test('text transforms are checked and project geometry changes invalidate the comparison',()=>{
 const edited=changeEntities(s=>s.replace('50\n0\n','50\n90\n'));assert.throws(()=>verifyBuildingDxf(project,edited));const p=validateProject({...project,rooms:project.rooms.map(r=>r.id==='room-c'?{...r,placement:{...r.placement,x:-7}}:r)});assert.throws(()=>verifyBuildingDxf(p,original));
});
test('documented label transliteration and 2D-only losses do not mutate a project or imply BIM import',()=>{
 const p=structuredClone(project);p.rooms[2].name='Küche\n0\nENDSEC';const text=exportBuildingDxf(p);assert.ok(readBuildingDxf(text).some(e=>e.type==='TEXT'&&e.text==='Kuche 0 ENDSEC'));assert.equal(verifyBuildingDxf(p,text).status,'consistent');assert.equal(p.rooms[2].name,'Küche\n0\nENDSEC');
 const taller=validateProject({...project,rooms:project.rooms.map(r=>r.id==='room-c'?{...r,room:{...r.room,height:3}}:r)});assert.equal(verifyBuildingDxf(taller,original).status,'consistent','height is intentionally outside a planar drawing comparison');
});
