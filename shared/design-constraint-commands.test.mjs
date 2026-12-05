import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom,addProjectRoom,setProjectRoomPlacement,switchProjectRoom} from './project-rooms.mjs';
import {cornerPoint} from './room-topology.mjs';
import {setAngleConstraint,CONSTRAINT_TOLERANCE} from './room-constraints.mjs';
import {createHistory,commitHistory} from './history.mjs';
import {travelRoomHistory} from './room-history.mjs';
import {connectRoomOpening} from './opening-links.mjs';
import {roomAdjacencies} from './room-adjacency.mjs';
const base=()=>validateProject({schemaVersion:1,units:'m',name:'Constraint commands',room:{width:6,depth:4,height:3}});
const prepare=(p,commands)=>prepareDesignCommands(p,JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands}));
const lock=corner=>({op:'lock-point',corner}),unlock=corner=>({op:'unlock-point',corner}),length=(wall,n)=>({op:'set-length',wall,length:n});
test('point and length batches capture coordinates, preview residuals and undo geometry plus rules atomically',()=>{
 const p=base(),before=structuredClone(p),preview=prepare(p,[lock('north-west'),length('north',7)]);assert.deepEqual(p,before);assert.equal(preview.constraintChanges.length,2);assert.deepEqual(preview.constraintChanges[0].after,{type:'point',corner:'north-west',x:-3,z:-2});assert.equal(preview.constraintChanges[1].after.length,7);assert.ok(preview.wallChanges.length>0);assert.ok(preview.constraintResiduals.every(r=>r.satisfied&&r.residual<=CONSTRAINT_TOLERANCE));
 const next=applyPreparedDesignCommands(p,preview);assert.deepEqual(cornerPoint(next.room,'north-west'),{x:-3,z:-2});assert.deepEqual(cornerPoint(next.room,'north-east'),{x:4,z:-2});const undo=travelRoomHistory(next,commitHistory(createHistory(p.room),next.room),'undo');assert.deepEqual(undo.project,p);assert.deepEqual(travelRoomHistory(undo.project,undo.history,'redo').project,next);
});
test('explicit rule removal keeps current geometry and remaining rules; repeated lock never toggles',()=>{
 const p=base(),constrained=applyPreparedDesignCommands(p,prepare(p,[lock('north-west'),length('north',6)])),preview=prepare(constrained,[unlock('north-west'),{op:'remove-length',wall:'north'}]);assert.deepEqual(preview.room.outline,p.room.outline);assert.equal(preview.room.constraints,undefined);assert.ok(preview.constraintChanges.every(c=>c.action==='remove'&&c.after===null));assert.throws(()=>prepare(constrained,[lock('north-west')]),/already locked/);assert.throws(()=>prepare(p,[unlock('north-west')]),/not locked/);assert.throws(()=>prepare(p,[{op:'remove-length',wall:'north'}]),/no fixed length/);assert.throws(()=>prepare(p,[lock('north-west'),unlock('north-west')]),/no change/);
 const angular=validateProject(withActiveRoom(constrained,setAngleConstraint(constrained.room,'north','south','parallel'))),next=applyPreparedDesignCommands(angular,prepare(angular,[{op:'remove-length',wall:'north'}]));assert.equal(next.room.constraints.some(c=>c.type==='parallel'),true);assert.equal(next.room.constraints.some(c=>c.type==='point'),true);
});
test('conflicting rules, malformed requests and locks reject the entire batch without mutation',()=>{
 const p=base(),before=structuredClone(p);assert.throws(()=>prepare(p,[lock('north-west'),lock('north-east'),length('north',7)]),/Command 3:.*conflicts/);
 for(const command of [lock('missing'),{...lock('north-west'),x:1},{op:'lock-point'},length('missing',7),length('north',null),length('north','7'),length('north',.01),length('north',2000),{...length('north',7),extra:true},{op:'remove-length',wall:'north',length:6}])assert.throws(()=>prepare(p,[command]));
 const locked=validateProject(withActiveRoom(p,{...p.room,locked:true}));for(const command of [lock('north-west'),length('north',6)])assert.throws(()=>prepare(locked,[command]),/locked/);assert.deepEqual(p,before);
});
test('solver changes validate opening fit and furniture before later commands can conceal an invalid intermediate state',()=>{
 const p=base(),source=validateProject(withActiveRoom(p,{...p.room,openings:[{id:'door',type:'door',wall:'north',offset:4,width:1,height:2,sill:0}]}));assert.throws(()=>prepare(source,[length('north',3),{op:'remove-opening',id:'door'}]),/Command 1:.*Opening must fit/);
 const furnished=validateProject(withActiveRoom(p,{...p.room,furniture:[{id:'cab',name:'Cabinet',type:'cabinet',x:2,z:-1,width:1,depth:.5,height:1,rotation:0,thickness:.018,shelves:1,material:'oak'}]}));assert.throws(()=>prepare(furnished,[length('north',1),{op:'remove',id:'cab'}]),/Command 1:/);
});
test('constraint batches reject stale/tampered previews and preserve inactive rooms and linked openings',()=>{
 let p=setProjectRoomPlacement(addProjectRoom(base(),{id:'room-other',name:'Other'}),'room-other',{x:6,z:0,rotation:0});p=switchProjectRoom(p,'room-1');p=validateProject(withActiveRoom(p,{...p.room,openings:[{id:'source',type:'door',wall:'east',offset:1,width:.9,height:2,sill:0}]}));p=connectRoomOpening(p,{candidateId:roomAdjacencies(p.rooms)[0].id,sourceRoomId:'room-1',openingId:'source',id:'connection',pairedOpeningId:'paired'});
 const before=structuredClone(p);assert.throws(()=>prepare(p,[length('north',7)]));assert.deepEqual(p,before);const preview=prepare(p,[lock('north-west'),length('north',6)]),next=applyPreparedDesignCommands(p,preview);assert.deepEqual(next.rooms[1],p.rooms[1]);assert.deepEqual(next.openingLinks,p.openingLinks);assert.throws(()=>applyPreparedDesignCommands({...p,name:'Changed'},preview),/changed after preview/);preview.request.commands[1].length=5;assert.throws(()=>applyPreparedDesignCommands(p,preview));
});
