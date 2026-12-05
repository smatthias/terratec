import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseProjectJson,serializeProjectJson} from './project-json.mjs';
import {validateProject} from './project.mjs';
import {duplicateDesign,updatePart} from './furniture-design-edit.mjs';
import {withActiveRoom,switchProjectRoom} from './project-rooms.mjs';
const fixture=async()=>parseProjectJson(await readFile(new URL('../fixtures/acceptance/local-workshop-v1.json',import.meta.url),'utf8'));

test('R02 fixture duplication owns private layer/part/feature IDs and copy edits leave source placements intact',async()=>{
 const p=await fixture(),before=structuredClone(p),original=p.furnitureDesigns.find(d=>d.id==='acceptance-box');let n=0;
 const copy=duplicateDesign(original,{id:'lifecycle-copy',makeId:()=>`lifecycle-${++n}`});
 for(const field of ['parts','layers'])assert.ok(copy[field].every(item=>!original[field].some(old=>old.id===item.id)));
 const features=new Set(original.parts.flatMap(part=>(part.features??[]).map(f=>f.id)));assert.ok(copy.parts.flatMap(part=>part.features??[]).every(f=>!features.has(f.id)));
 const edited=updatePart(copy,copy.parts[0].id,{width:900,material:'oak'}),next=validateProject({...p,furnitureDesigns:[...p.furnitureDesigns,edited]});
 assert.deepEqual(next.rooms,p.rooms);assert.deepEqual(next.furnitureDesigns.slice(0,2),p.furnitureDesigns);assert.deepEqual(p,before);assert.deepEqual(parseProjectJson(serializeProjectJson(next)),next);
});

test('R02 deletion is blocked by the last inactive reference, then leaves the independent design and placement intact',async()=>{
 let p=await fixture();const independent=structuredClone(p.furnitureDesigns.find(d=>d.id==='acceptance-copy')),store=structuredClone(p.rooms.find(r=>r.id==='room-store'));
 const removeDesign=project=>validateProject({...project,furnitureDesigns:project.furnitureDesigns.filter(d=>d.id!=='acceptance-box')});
 assert.throws(()=>removeDesign(p),/refers to a design that does not exist/);
 p=validateProject(withActiveRoom(p,{...p.room,furniture:[]}));const before=structuredClone(p);assert.throws(()=>removeDesign(p),/Room “Kitchen” .*refers to a design that does not exist/);assert.deepEqual(p,before);
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,furniture:[]}));p=removeDesign(p);
 assert.deepEqual(p.furnitureDesigns,[independent]);assert.deepEqual(p.rooms.find(r=>r.id==='room-store'),store);assert.deepEqual(parseProjectJson(serializeProjectJson(p)),p);
});
