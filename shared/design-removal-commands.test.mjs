import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom} from './project-rooms.mjs';
import {togglePointConstraint,setLengthConstraint} from './room-constraints.mjs';
import {wallIds} from './room-topology.mjs';
import {createHistory,commitHistory} from './history.mjs';
import {travelRoomHistory} from './room-history.mjs';
const base=()=>validateProject({schemaVersion:7,units:'m',name:'Removal commands',presets:[],room:{height:3,furniture:[],outline:[{x:-3,z:-2},{x:3,z:-2},{x:2,z:2},{x:-2,z:2}],openings:[{id:'removed-door',type:'door',wall:'south',offset:1,width:.9,height:2,sill:0},{id:'retained-door',type:'door',wall:'east',offset:.5,width:.9,height:2,sill:0}]}});
const remove={op:'remove-wall',wall:'south'},batch=(p,commands)=>JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands});
test('removal preview exposes topology and removed openings without mutation; mixed batch undoes atomically',()=>{
 const p=base(),before=structuredClone(p),commands=[{op:'add-cabinet',item:{id:'cabinet',name:'Storage',width:.6,depth:.4,height:1.2,x:0,z:0}},remove,{op:'move-wall',wall:'north',distance:.2}],preview=prepareDesignCommands(p,batch(p,commands));
 assert.deepEqual(p,before);assert.deepEqual(preview.removedOpenings,[p.room.openings[0]]);assert.deepEqual(preview.wallChanges.filter(w=>w.action==='retired').map(w=>w.id),['south']);assert.deepEqual(preview.retiredCorners,['south-east','south-west']);assert.deepEqual(preview.addedCorners,['east+west']);assert.equal(preview.openingChanges.some(o=>o.id==='retained-door'),true);
 const next=applyPreparedDesignCommands(p,preview);assert.deepEqual(wallIds(next.room),['north','east','west']);assert.deepEqual(next.room.openings.map(o=>o.id),['retained-door']);assert.equal(next.room.furniture.length,1);
 const undo=travelRoomHistory(next,commitHistory(createHistory(p.room),next.room),'undo');assert.deepEqual(undo.project,p);assert.deepEqual(travelRoomHistory(undo.project,undo.history,'redo').project,next);
});
test('removal preserves constraints and locks and rejects invalid intermediate geometry and references',()=>{
 const p=base(),before=structuredClone(p);
 for(const room of [togglePointConstraint(p.room,'south-east'),setLengthConstraint(p.room,'east',Math.sqrt(17)),{...p.room,locked:true}]){const source=validateProject(withActiveRoom(p,room));assert.throws(()=>prepareDesignCommands(source,batch(source,[remove])));}
 for(const command of [{...remove,wall:'missing'},{...remove,distance:1},{op:'remove-wall'},{...remove,wall:null}])assert.throws(()=>prepareDesignCommands(p,batch(p,[command])));
 assert.throws(()=>prepareDesignCommands(p,batch(p,[remove,remove])),/Command 2: Unknown wall/);
 const triangle=applyPreparedDesignCommands(p,prepareDesignCommands(p,batch(p,[remove])));assert.throws(()=>prepareDesignCommands(triangle,batch(triangle,[{op:'remove-wall',wall:'north'}])),/at least 3 walls/);
 const rectangle=validateProject({schemaVersion:1,units:'m',name:'Box',room:{width:6,depth:4,height:3}});assert.throws(()=>prepareDesignCommands(rectangle,batch(rectangle,[remove])),/parallel/);assert.deepEqual(p,before);
});
test('removal after split resolves generated IDs and rejects stale or altered application',()=>{
 const p=validateProject({schemaVersion:1,units:'m',name:'Split removal',room:{width:6,depth:4,height:3}}),split={op:'replace-wall',wall:'north',segments:[{a:{x:-3,z:-2},b:{x:0,z:-2.5}},{a:{x:0,z:-2.5},b:{x:3,z:-2}}]},preview=prepareDesignCommands(p,batch(p,[split,{op:'remove-wall',wall:'north-1'}]));
 assert.deepEqual(wallIds(preview.room),['north-2','east','south','west']);assert.throws(()=>applyPreparedDesignCommands({...p,name:'Changed'},preview),/changed after preview/);
 preview.request.commands.pop();assert.throws(()=>applyPreparedDesignCommands(p,preview),/Commands changed/);
});

test('removal cannot delete a connected opening and preserves inactive rooms',async()=>{
 const {addProjectRoom,setProjectRoomPlacement,switchProjectRoom}=await import('./project-rooms.mjs'),{connectRoomOpening}=await import('./opening-links.mjs'),{roomAdjacencies}=await import('./room-adjacency.mjs');
 let p=addProjectRoom(base(),{id:'room-other',name:'Other'});p=switchProjectRoom(p,'room-1');const inactive=structuredClone(p.rooms[1]);assert.deepEqual(applyPreparedDesignCommands(p,prepareDesignCommands(p,batch(p,[remove]))).rooms[1],inactive);
 p=setProjectRoomPlacement(p,'room-other',{x:6,z:0,rotation:0});
 // Use matching trapezoids so the slanted east/west boundaries coincide.
 p=validateProject({...p,rooms:p.rooms.map(entry=>entry.id==='room-other'?{...entry,placement:{x:6,z:0,rotation:0},room:{...base().room,outline:[{x:-3,z:-2},{x:3,z:-2},{x:4,z:2},{x:-4,z:2}],width:8,openings:[]}}:entry)});
 p=connectRoomOpening(p,{candidateId:roomAdjacencies(p.rooms)[0].id,sourceRoomId:'room-1',openingId:'retained-door',id:'connection',pairedOpeningId:'paired'});
 const before=structuredClone(p);assert.throws(()=>prepareDesignCommands(p,batch(p,[{op:'remove-wall',wall:'east'}])));assert.deepEqual(p,before);
});
