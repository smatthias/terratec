import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,updatePart} from './furniture-design-edit.mjs';
import {placedDesignItem} from './design-placement.mjs';
import {validateProject} from './project.mjs';
import {addProjectRoom,switchProjectRoom,withActiveRoom} from './project-rooms.mjs';
import {serializeProjectJson,parseProjectJson} from './project-json.mjs';

function fixture() {
 let n=0;const design=createDesign({id:'shared-box',name:'Shared cabinet',template:'box',makeId:()=>`part-${++n}`});
 let p=validateProject({schemaVersion:9,units:'m',name:'Two rooms',presets:[],furnitureDesigns:[design],room:{height:2.8,openings:[],outline:[{x:-3,z:-2},{x:3,z:-2},{x:3,z:2},{x:-3,z:2}],furniture:[placedDesignItem(design,{id:'studio-copy',x:1,z:0})]}});
 p=addProjectRoom(p,{id:'room-kitchen',name:'Kitchen'});
 p=validateProject(withActiveRoom(p,{...p.room,height:1,furniture:[placedDesignItem(design,{id:'kitchen-copy',x:-1,z:.25,rotation:90})]}));
 return switchProjectRoom(p,'room-1');
}

test('shared edits resize both rooms and preserve each placement transform and active alias',()=>{
 const p=fixture(),before=structuredClone(p),design=p.furnitureDesigns[0];
 const edited=updatePart(design,design.parts[0].id,{length:780,material:'oak'});
 const next=validateProject({...p,furnitureDesigns:[edited]});
 assert.deepEqual(p,before);
 for(const entry of next.rooms){const item=entry.room.furniture[0],old=p.rooms.find(r=>r.id===entry.id).room.furniture[0];assert.equal(item.depth,.78);for(const field of ['id','name','designId','x','z','rotation'])assert.equal(item[field],old[field]);}
 assert.deepEqual(next.room,next.rooms[0].room);
 const switched=switchProjectRoom(next,'room-kitchen');assert.deepEqual(switched.room,next.rooms[1].room);
 assert.deepEqual(parseProjectJson(serializeProjectJson(switched)),switched);
});

test('an inactive room can reject a shared edit without changing either room or the design',()=>{
 const p=fixture(),before=structuredClone(p),design=p.furnitureDesigns[0];
 // Fits the active 2.8 m studio, but not the inactive 1 m kitchen.
 const tall=updatePart(design,design.parts[0].id,{width:1200});
 assert.throws(()=>validateProject({...p,furnitureDesigns:[tall]}),/Room “Kitchen” \(room-kitchen\): .*taller than the room/);
 assert.deepEqual(p,before);
 assert.throws(()=>validateProject({...p,furnitureDesigns:[]}),/Room “Room 1” .*refers to a design that does not exist/);
});

test('placements can be removed room by room; deletion remains blocked by remaining inactive copies',()=>{
 let p=fixture();p=validateProject(withActiveRoom(p,{...p.room,furniture:[]}));
 assert.throws(()=>validateProject({...p,furnitureDesigns:[]}),/Room “Kitchen” .*refers to a design that does not exist/);
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,furniture:[]}));
 const removed=validateProject({...p,furnitureDesigns:[]});assert.equal(removed.furnitureDesigns,undefined);assert.ok(removed.rooms.every(r=>r.room.furniture.length===0));
});
