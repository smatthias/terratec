import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom,addProjectRoom,setProjectRoomPlacement,switchProjectRoom} from './project-rooms.mjs';
import {createHistory,commitHistory} from './history.mjs';
import {travelRoomHistory} from './room-history.mjs';
import {connectRoomOpening} from './opening-links.mjs';
import {roomAdjacencies} from './room-adjacency.mjs';
const base=()=>validateProject({schemaVersion:1,units:'m',name:'Relationships',room:{width:6,depth:4,height:3}});
const prepare=(p,commands)=>prepareDesignCommands(p,JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands}));
const set=(wall,other,relationship)=>({op:'set-relationship',wall,other,relationship}),remove=(wall,other)=>({op:'remove-relationship',wall,other});
test('parallel/perpendicular batches preview rule-only additions and undo/redo as one edit',()=>{
 const p=base(),before=structuredClone(p),preview=prepare(p,[set('south','north','parallel'),set('east','north','perpendicular')]);assert.deepEqual(p,before);assert.equal(preview.constraintChanges.length,2);assert.equal(preview.wallChanges.length,0);assert.ok(preview.constraintResiduals.every(r=>r.satisfied&&r.unit==='normalized'&&r.residual<=1e-6));assert.deepEqual(preview.room.constraints[0],{type:'parallel',wall:'north',other:'south'});
 const next=applyPreparedDesignCommands(p,preview),undo=travelRoomHistory(next,commitHistory(createHistory(p.room),next.room),'undo');assert.deepEqual(undo.project,p);assert.deepEqual(travelRoomHistory(undo.project,undo.history,'redo').project,next);
});
test('unordered pairs never duplicate and explicit removal preserves geometry and other rules',()=>{
 const p=base(),preview=prepare(p,[set('north','south','parallel'),set('south','north','parallel'),{op:'lock-point',corner:'north-west'},{op:'set-length',wall:'west',length:4}]);
 assert.equal(preview.room.constraints.filter(c=>c.other).length,1);const next=applyPreparedDesignCommands(p,preview),before=structuredClone(next),removed=prepare(next,[remove('south','north')]);assert.deepEqual(removed.room.outline,next.room.outline);assert.equal(removed.room.constraints.some(c=>c.other),false);assert.equal(removed.room.constraints.length,2);assert.equal(removed.constraintChanges[0].action,'remove');assert.throws(()=>prepare(next,[set('south','north','parallel')]),/no change/);assert.throws(()=>prepare(p,[remove('north','south')]),/no saved relationship/);
 // Replacing the pair's rule still must produce valid geometry; a failed solver must retain it.
 assert.throws(()=>prepare(next,[set('south','north','perpendicular')]));assert.deepEqual(next,before);
});
test('malformed pairs and locked-point conflicts reject complete batches without changing source',()=>{
 const p=base(),before=structuredClone(p);for(const command of [set('north','north','parallel'),set('north','missing','parallel'),set('north','south','diagonal'),set('north','south',null),{op:'set-relationship',wall:'north'},{...set('north','south','parallel'),length:6},{...remove('north','south'),relationship:'parallel'}])assert.throws(()=>prepare(p,[command]));
 const commands=['north-west','north-east','south-east','south-west'].map(corner=>({op:'lock-point',corner}));assert.throws(()=>prepare(p,[...commands,set('north','south','perpendicular')]),/Command 5:.*conflicts/);const locked=validateProject(withActiveRoom(p,{...p.room,locked:true}));assert.throws(()=>prepare(locked,[set('north','south','parallel')]),/locked/);assert.deepEqual(p,before);
});
test('generated wall identities, stale previews and changed requests retain normal guards',()=>{
 const p=base(),split={op:'replace-wall',wall:'north',segments:[{a:{x:-3,z:-2},b:{x:0,z:-2.5}},{a:{x:0,z:-2.5},b:{x:3,z:-2}}]};const preview=prepare(p,[split,set('north-1','south','parallel')]);assert.ok(preview.room.constraints.some(c=>c.wall==='north-1'&&c.other==='south'));assert.ok(preview.constraintResiduals.every(r=>r.satisfied));assert.throws(()=>prepare(p,[split,set('north','south','parallel')]),/Unknown wall/);assert.throws(()=>applyPreparedDesignCommands({...p,name:'Changed'},preview),/changed after preview/);preview.request.commands.pop();assert.throws(()=>applyPreparedDesignCommands(p,preview),/Commands changed/);
});
test('relationship solving preserves inactive rooms and rejects broken linked openings',()=>{
 let p=setProjectRoomPlacement(addProjectRoom(base(),{id:'room-other',name:'Other'}),'room-other',{x:6,z:0,rotation:0});p=switchProjectRoom(p,'room-1');p=validateProject(withActiveRoom(p,{...p.room,openings:[{id:'source',type:'door',wall:'east',offset:1,width:.9,height:2,sill:0}]}));p=connectRoomOpening(p,{candidateId:roomAdjacencies(p.rooms)[0].id,sourceRoomId:'room-1',openingId:'source',id:'connection',pairedOpeningId:'paired'});const before=structuredClone(p);assert.throws(()=>prepare(p,[set('north','south','perpendicular')]));assert.deepEqual(p,before);const next=applyPreparedDesignCommands(p,prepare(p,[set('north','south','parallel')]));assert.deepEqual(next.rooms[1],p.rooms[1]);assert.deepEqual(next.openingLinks,p.openingLinks);
});
