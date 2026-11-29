import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom,addProjectRoom,setProjectRoomPlacement,switchProjectRoom} from './project-rooms.mjs';
import {createHistory,commitHistory} from './history.mjs';
import {travelRoomHistory} from './room-history.mjs';
import {connectRoomOpening} from './opening-links.mjs';
import {roomAdjacencies} from './room-adjacency.mjs';
const base=()=>validateProject({schemaVersion:1,units:'m',name:'Opening commands',room:{width:6,depth:4,height:3}});
const door=()=>({id:'door-command',type:'door',wall:'north',offset:1,width:.9,height:2,sill:0});
const window=()=>({id:'window-command',type:'window',wall:'east',offset:1,width:1,height:1,sill:1});
const batch=(p,commands)=>JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands});
const add=opening=>({op:'add-opening',opening}),update=opening=>({op:'update-opening',opening});
const prepare=(p,commands)=>prepareDesignCommands(p,batch(p,commands));
test('mixed opening, wall and furniture commands preview all states and undo as one edit',()=>{
 const p=base(),before=structuredClone(p),preview=prepare(p,[add(door()),add(window()),update({...door(),wall:'south',offset:2,hinge:'B',swing:'out'}),{op:'move-wall',wall:'south',distance:.5},{op:'add-cabinet',item:{id:'storage',name:'Storage',width:.6,depth:.4,height:1,x:0,z:0}}]);
 assert.deepEqual(p,before);assert.equal(preview.openingEdits.length,2);assert.equal(preview.openingEdits[0].action,'add');assert.equal(preview.openingEdits[0].before,null);assert.equal(preview.openingEdits[0].after.wall,'south');assert.equal(preview.openingEdits[0].after.hinge,'B');
 const next=applyPreparedDesignCommands(p,preview),undo=travelRoomHistory(next,commitHistory(createHistory(p.room),next.room),'undo');assert.equal(next.room.depth,4.5);assert.deepEqual(undo.project,p);assert.deepEqual(travelRoomHistory(undo.project,undo.history,'redo').project,next);
});
test('hinge, swing, size, sill and type-only edits appear in opening previews',()=>{
 let p=applyPreparedDesignCommands(base(),prepare(base(),[add(door()),add(window())]));
 for(const opening of [{...door(),hinge:'B',swing:'out'},{...door(),height:2.2},{...window(),sill:1.2},{...door(),type:'window',sill:.5,height:1}]){const preview=prepare(p,[update(opening)]);assert.equal(preview.openingEdits.length,1);assert.equal(preview.openingEdits[0].action,'update');assert.notDeepEqual(preview.openingEdits[0].before,preview.openingEdits[0].after);}
 const preview=prepare(p,[{op:'remove-opening',id:'door-command'}]);assert.deepEqual(preview.removedOpenings,[p.room.openings[0]]);assert.equal(preview.openingEdits[0].after,null);
});
test('host, dimensions, clearances, overlap, identities and unknown fields reject the whole batch',()=>{
 const p=base(),before=structuredClone(p);
 for(const opening of [{...door(),wall:'missing'},{...door(),offset:0},{...door(),width:8},{...door(),height:3},{...door(),sill:.1},{...door(),offset:'1'},{...door(),id:'bad id'},{...door(),extra:true},{...window(),sill:0},{...window(),hinge:'A'},{...door(),hinge:'C'},{...door(),swing:'sideways'},{id:'incomplete'}])assert.throws(()=>prepare(p,[{op:'move-wall',wall:'north',distance:.1},add(opening)]),/Command 2:/);
 assert.throws(()=>prepare(p,[add(door()),add(door())]),/already exists/);assert.throws(()=>prepare(p,[add(door()),add({...door(),id:'overlap',offset:1.5})]),/separation/);
 for(const command of [update(door()),{op:'remove-opening',id:'missing'},{...add(door()),extra:true},{op:'remove-opening',id:'missing',wall:'north'}])assert.throws(()=>prepare(p,[command]));assert.deepEqual(p,before);
});
test('opening edits enforce locks, no-op detection, stale previews and recomputation',()=>{
 const p=applyPreparedDesignCommands(base(),prepare(base(),[add(door())])),locked=validateProject(withActiveRoom(p,{...p.room,locked:true}));
 for(const command of [add(window()),update({...door(),offset:2}),{op:'remove-opening',id:door().id}])assert.throws(()=>prepare(locked,[command]),/locked/);
 assert.throws(()=>prepare(p,[update(door())]),/no change/);assert.throws(()=>prepare(base(),[add(door()),{op:'remove-opening',id:door().id}]),/no change/);
 const preview=prepare(p,[update({...door(),offset:2})]);assert.throws(()=>applyPreparedDesignCommands({...p,name:'Changed'},preview),/changed after preview/);preview.request.commands[0].opening.offset=3;assert.throws(()=>applyPreparedDesignCommands(p,preview),/Commands changed/);
});
test('opening edits preserve inactive rooms and reject broken linked openings without mutation',()=>{
 let p=setProjectRoomPlacement(addProjectRoom(base(),{id:'room-other',name:'Other'}),'room-other',{x:6,z:0,rotation:0});p=switchProjectRoom(p,'room-1');p=applyPreparedDesignCommands(p,prepare(p,[add({...door(),wall:'east'})]));p=connectRoomOpening(p,{candidateId:roomAdjacencies(p.rooms)[0].id,sourceRoomId:'room-1',openingId:door().id,id:'connection',pairedOpeningId:'paired'});
 const before=structuredClone(p);for(const command of [update({...door(),wall:'east',offset:2}),update({...door(),wall:'east',hinge:'B'}),{op:'remove-opening',id:door().id}])assert.throws(()=>prepare(p,[command]));assert.deepEqual(p,before);
 const next=applyPreparedDesignCommands(p,prepare(p,[add({...window(),wall:'south'})]));assert.deepEqual(next.rooms[1],p.rooms[1]);assert.deepEqual(next.openingLinks,p.openingLinks);
});
test('openings can target generated walls and each intermediate opening edit must fit',()=>{
 const p=base(),split={op:'replace-wall',wall:'north',segments:[{a:{x:-3,z:-2},b:{x:0,z:-2.5}},{a:{x:0,z:-2.5},b:{x:3,z:-2}}]};const preview=prepare(p,[split,add({...door(),wall:'north-1',offset:.5})]);assert.equal(preview.room.openings[0].wall,'north-1');
 assert.throws(()=>prepare(p,[split,add(door())]),/valid wall/);assert.throws(()=>prepare(p,[add({...door(),offset:8}),update(door())]),/Command 1:/);
 const populated=applyPreparedDesignCommands(p,prepare(p,[add(door())]));const removed=prepare(populated,[{op:'remove-opening',id:door().id},add({...door(),offset:2})]);assert.equal(removed.openingEdits[0].action,'update');assert.equal(removed.removedOpenings.length,0);
});
