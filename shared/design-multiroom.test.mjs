import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,updatePart} from './furniture-design-edit.mjs';
import {placedDesignItem} from './design-placement.mjs';
import {validateProject} from './project.mjs';
import {addProjectRoom,switchProjectRoom,withActiveRoom} from './project-rooms.mjs';
import {copyFurniture,cutFurniture,pasteFurniture,rotateFurniture} from './furniture-clipboard.mjs';
import {createHistory,commitHistory,undoHistory,redoHistory} from './history.mjs';
import {travelRoomHistory} from './room-history.mjs';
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

test('paste resolves a stale design before searching the destination for free space',()=>{
 const p=fixture(),design=p.furnitureDesigns[0],clipboard=copyFurniture(p.room,['studio-copy']),before=structuredClone(clipboard);
 const enlarged=updatePart(design,design.parts[0].id,{length:1200});
 const destination=validateProject({schemaVersion:1,units:'m',name:'Destination',room:{width:2,depth:2,height:2.8}}).room;
 destination.furniture=[{id:'blocker',type:'cabinet',name:'Blocker',width:1.9,depth:.3,height:.72,thickness:.018,shelves:0,x:0,z:.65,rotation:0}];
 const result=pasteFurniture(destination,clipboard,{makeId:()=> 'fresh-copy',designs:[enlarged]});
 const item=result.room.furniture.find(f=>f.id==='fresh-copy');assert.equal(item.depth,1.2);assert.ok(item.z<0,'search uses the larger current footprint');
 assert.doesNotThrow(()=>validateProject({schemaVersion:9,units:'m',name:'Destination',presets:[],furnitureDesigns:[enlarged],room:result.room}));
 assert.deepEqual(clipboard,before);assert.equal(destination.furniture.length,1);
 assert.throws(()=>pasteFurniture(destination,clipboard,{makeId:()=> 'missing',designs:[]}),/design that does not exist/);
 const low={...destination,height:.5,furniture:[]};assert.throws(()=>pasteFurniture(low,clipboard,{makeId:()=> 'too-tall',designs:[enlarged]}),/taller than the room/);assert.equal(low.furniture.length,0);
});

test('cross-room cut and paste have independent undo/redo and preserve design links after reload',()=>{
 let p=fixture();const sourceBefore=structuredClone(p.room),sourceHistory=createHistory(p.room),cut=cutFurniture(p.room,['studio-copy']);
 const cutHistory=commitHistory(sourceHistory,cut.room);p=validateProject(withActiveRoom(p,cut.room));
 p=switchProjectRoom(p,'room-kitchen');const destinationBefore=structuredClone(p.room),destinationHistory=createHistory(p.room);
 const result=pasteFurniture(p.room,cut.clipboard,{makeId:()=> 'moved-copy',designs:p.furnitureDesigns});const pastedHistory=commitHistory(destinationHistory,result.room);p=validateProject(withActiveRoom(p,result.room));
 const moved=p.room.furniture.find(f=>f.id==='moved-copy');assert.equal(moved.designId,'shared-box');assert.equal(moved.name,'Shared cabinet');assert.equal(p.rooms[0].room.furniture.length,0);
 const undone=travelRoomHistory(p,pastedHistory,'undo');assert.deepEqual(undone.project.room,destinationBefore);assert.equal(undone.project.rooms[0].room.furniture.length,0);
 const redone=travelRoomHistory(undone.project,undone.history,'redo');assert.deepEqual(redone.project.room,result.room);
 p=switchProjectRoom(redone.project,'room-1');const restored=travelRoomHistory(p,cutHistory,'undo');assert.deepEqual(restored.project.room,sourceBefore);assert.equal(restored.project.rooms[1].room.furniture.length,2);
 const recut=travelRoomHistory(restored.project,restored.history,'redo');assert.equal(recut.project.room.furniture.length,0);assert.deepEqual(parseProjectJson(serializeProjectJson(recut.project)),recut.project);
});

test('mixed cabinet/design Plan paste preserves rigid spacing, rotation and current links',()=>{
 const p=fixture(),design=p.furnitureDesigns[0],cabinet={id:'cabinet',type:'cabinet',name:'Cabinet',width:.8,depth:.5,height:.9,thickness:.018,shelves:1,x:-1,z:.25,rotation:90};
 const source={...p.room,furniture:[...p.room.furniture,cabinet]},clipboard=copyFurniture(source,['studio-copy','cabinet']),before=structuredClone(clipboard);
 const destination=addProjectRoom(p,{id:'room-empty',name:'Empty'}).room;let n=0;
 const result=pasteFurniture(destination,clipboard,{makeId:()=>`mixed-${++n}`,designs:p.furnitureDesigns,point:{x:.13,z:.13},spacing:.25});
 const [placed,cab]=result.room.furniture;assert.equal(placed.designId,design.id);assert.equal(cab.type,'cabinet');assert.equal(cab.rotation,90);
 assert.equal(placed.x-cab.x,2);assert.equal(placed.z-cab.z,-.25);assert.equal(placed.name,'Shared cabinet (copy)');assert.equal(cab.name,'Cabinet (copy)');
 assert.deepEqual(clipboard,before);assert.equal(destination.furniture.length,0);
 const invalid=()=>pasteFurniture(destination,clipboard,{makeId:()=>`invalid-${++n}`,designs:p.furnitureDesigns,point:{x:3,z:0}});
 assert.throws(invalid,/Cannot paste here/);assert.equal(destination.furniture.length,0);assert.deepEqual(clipboard,before);
});

test('a stale mixed group that now overlaps is rejected before any item can be pasted',()=>{
 const p=fixture(),design=p.furnitureDesigns[0];
 const placed={...p.room.furniture[0],x:0,z:0},cabinet={id:'cabinet',type:'cabinet',name:'Neighbour',width:.8,depth:.5,height:.9,thickness:.018,shelves:1,x:0,z:.7,rotation:0};
 const clipboard=copyFurniture({...p.room,furniture:[placed,cabinet]},['studio-copy','cabinet']),before=structuredClone(clipboard);
 const expanded=updatePart(design,design.parts[0].id,{length:1200}),destination=addProjectRoom(p,{id:'room-empty',name:'Empty'}).room;
 assert.throws(()=>pasteFurniture(destination,clipboard,{makeId:(()=>{let n=0;return ()=>`overlap-${++n}`;})(),designs:[expanded],point:{x:0,z:0}}),/overlap/);
 assert.equal(destination.furniture.length,0);assert.deepEqual(clipboard,before);
});

test('mixed rotation rejects a collision without consuming history; removing the obstacle allows retry',()=>{
 const p=fixture(),placed={...p.room.furniture[0],x:1,z:0},cabinet={id:'rot-cab',type:'cabinet',name:'Rotating cabinet',width:1.2,depth:.5,height:.9,thickness:.018,shelves:1,x:-1,z:0,rotation:0};
 const clean={...p.room,furniture:[placed,cabinet]},blocker={...cabinet,id:'blocker',name:'Obstacle',width:.3,depth:.3,x:-.15,z:-1.15};
 const blocked={...clean,furniture:[...clean.furniture,blocker]},before=structuredClone(blocked),history=commitHistory(createHistory(clean),blocked);
 assert.throws(()=>rotateFurniture(blocked,['studio-copy','rot-cab'],90),/overlap/);assert.deepEqual(blocked,before);
 const project=validateProject(withActiveRoom(p,blocked)),recovered=travelRoomHistory(project,history,'undo');assert.deepEqual(recovered.project.room,validateProject(withActiveRoom(p,clean)).room);
 const rotated=rotateFurniture(recovered.project.room,['studio-copy','rot-cab'],90);const [designItem,cab]=rotated.furniture;
 assert.deepEqual([designItem.x,designItem.z,designItem.rotation],[-.15,-1.15,90]);assert.deepEqual([cab.x,cab.z,cab.rotation],[-.15,.85,90]);assert.equal(designItem.designId,placed.designId);
 const applied=validateProject(withActiveRoom(recovered.project,rotated)),rotHistory=commitHistory(recovered.history,applied.room);
 const undone=travelRoomHistory(applied,rotHistory,'undo');assert.deepEqual(undone.project,recovered.project);const redone=travelRoomHistory(undone.project,undone.history,'redo');assert.deepEqual(redone.project,applied);assert.deepEqual(parseProjectJson(serializeProjectJson(applied)),applied);
});

test('mixed quarter turns reject walls and inverse turns preserve links and distances',()=>{
 const p=fixture(),placed={...p.room.furniture[0],x:1,z:0},cabinet={id:'rot-cab',type:'cabinet',name:'Cabinet',width:1.2,depth:.5,height:.9,thickness:.018,shelves:1,x:-1,z:0,rotation:0};
 const room={...p.room,furniture:[placed,cabinet]},narrow={...room,depth:2,outline:[{x:-3,z:-1},{x:3,z:-1},{x:3,z:1},{x:-3,z:1}]},before=structuredClone(narrow);
 assert.throws(()=>rotateFurniture(narrow,['studio-copy','rot-cab'],90),/fit inside the room/);assert.deepEqual(narrow,before);
 const turned=rotateFurniture(room,['studio-copy','rot-cab'],90),restored=rotateFurniture(turned,['studio-copy','rot-cab'],-90);
 // Quarter turns preserve the bounding-box pivot; the inverse restores the
 // complete normalized furniture, including dimensions, names and links.
 for(let i=0;i<2;i++){assert.equal(restored.furniture[i].rotation,room.furniture[i].rotation);assert.equal(restored.furniture[i].designId,room.furniture[i].designId);}
 assert.deepEqual(restored.furniture,validateProject(withActiveRoom(p,room)).room.furniture);
 assert.ok(Math.abs(Math.hypot(...['x','z'].map(axis=>turned.furniture[0][axis]-turned.furniture[1][axis]))-2)<1e-8);
});

test('design history updates every placement and rejected redo leaves its cursor reusable',()=>{
 let p=fixture();const original=p.furnitureDesigns[0],larger=updatePart(original,original.parts[0].id,{width:900});
 let history=commitHistory(createHistory(original),larger);p=validateProject({...p,furnitureDesigns:[larger]});
 assert.ok(p.rooms.every(entry=>entry.room.furniture[0].height===.9));
 const undone=undoHistory(history);p=validateProject({...p,furnitureDesigns:[undone.present]});history=undone;
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,height:.8}));p=switchProjectRoom(p,'room-1');
 const before=structuredClone(p),cursor=structuredClone(history),candidate=redoHistory(history);
 assert.throws(()=>validateProject({...p,furnitureDesigns:[candidate.present]}),/Room “Kitchen” .*taller than the room/);assert.deepEqual(p,before);assert.deepEqual(history,cursor);
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,height:1}));
 const retry=redoHistory(history);p=validateProject({...p,furnitureDesigns:[retry.present]});history=retry;
 assert.equal(history.future.length,0);assert.ok(p.rooms.every(entry=>entry.room.furniture[0].height===.9));assert.deepEqual(parseProjectJson(serializeProjectJson(p)),p);
});

test('design undo can be blocked by another room without modifying its placements or cursor',()=>{
 let p=fixture();const original=p.furnitureDesigns[0],larger=updatePart(original,original.parts[0].id,{width:900});
 let history=commitHistory(createHistory(larger),original);p=validateProject({...p,furnitureDesigns:[original]});
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,height:.8}));p=switchProjectRoom(p,'room-1');
 const before=structuredClone(p),cursor=structuredClone(history),candidate=undoHistory(history);
 assert.throws(()=>validateProject({...p,furnitureDesigns:[candidate.present]}),/Room “Kitchen” .*taller than the room/);assert.deepEqual(p,before);assert.deepEqual(history,cursor);
 p=switchProjectRoom(p,'room-kitchen');p=validateProject(withActiveRoom(p,{...p.room,height:1}));
 const retry=undoHistory(history);p=validateProject({...p,furnitureDesigns:[retry.present]});history=retry;
 assert.ok(p.rooms.every(entry=>entry.room.furniture[0].height===.9));assert.deepEqual(history.present,larger);assert.equal(history.future.length,1);
});
