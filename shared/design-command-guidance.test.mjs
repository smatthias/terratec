import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DESIGN_COMMAND_EXAMPLES,designCommandExample} from './design-command-examples.mjs';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom,addProjectRoom} from './project-rooms.mjs';
const base=()=>validateProject({schemaVersion:1,units:'m',name:'Guidance',room:{width:6,depth:4,height:3}});
const prepare=(p,commands)=>prepareDesignCommands(p,JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands}));
test('every guided example uses current room identities and previews without changing the project',()=>{
 const p=addProjectRoom(base(),{id:'room-other',name:'Other'}),before=structuredClone(p);
 for(const {id} of DESIGN_COMMAND_EXAMPLES){const {request,hint}=designCommandExample(p,id,'example-item');assert.equal(request.roomId,'room-other');assert.equal(request.commands.length,1);assert.ok(hint.length>0);assert.doesNotThrow(()=>prepareDesignCommands(p,JSON.stringify(request)));}assert.deepEqual(p,before);
});
test('examples use generated topology and skip saved locks and length rules',()=>{
 const p=base(),split={op:'replace-wall',wall:'north',segments:[{a:{x:-3,z:-2},b:{x:0,z:-2.5}},{a:{x:0,z:-2.5},b:{x:3,z:-2}}]},source=applyPreparedDesignCommands(p,prepare(p,[split,{op:'lock-point',corner:'west+north-1'},{op:'set-length',wall:'north-1',length:Math.sqrt(9.25)}]));
 const wall=designCommandExample(source,'wall','id');assert.equal(wall.request.commands[0].wall,'north-1');const point=designCommandExample(source,'point','id');assert.notEqual(point.request.commands[0].corner,'west+north-1');const length=designCommandExample(source,'length','id');assert.notEqual(length.request.commands[0].wall,'north-1');for(const kind of ['point','length','relationship'])assert.doesNotThrow(()=>prepareDesignCommands(source,JSON.stringify(designCommandExample(source,kind,'id').request)));
});
test('examples reject missing choices, duplicate IDs, exhausted locks and unsuitable rooms',()=>{
 const p=base();assert.throws(()=>designCommandExample(p,'unknown','id'));assert.throws(()=>designCommandExample(p,'cabinet','bad id'));const populated=applyPreparedDesignCommands(p,prepare(p,[{op:'add-cabinet',item:{id:'used',name:'Used',width:.6,depth:.4,height:1,x:0,z:0}}]));assert.throws(()=>designCommandExample(populated,'cabinet','used'),/unique/);const locked=applyPreparedDesignCommands(p,prepare(p,['north-west','north-east','south-east','south-west'].map(corner=>({op:'lock-point',corner}))));assert.throws(()=>designCommandExample(locked,'point','id'),/already locked/);
 const tiny=validateProject({schemaVersion:1,units:'m',name:'Tiny',room:{width:.2,depth:.2,height:.2}});assert.throws(()=>designCommandExample(tiny,'opening','id'),/larger room/);
});
test('command errors identify the exact operation, target and bounded solver diagnostics',()=>{
 const p=base(),before=structuredClone(p);assert.throws(()=>prepare(p,[{op:'move-wall',wall:'north',distance:.25},{op:'move-wall',wall:'missing',distance:.25}]),error=>{assert.deepEqual(error.designCommandDiagnostic,{stage:'command',index:2,operation:'move-wall',target:'missing',message:'Unknown wall'});return true;});
 assert.throws(()=>prepare(p,[{op:'lock-point',corner:'north-west'},{op:'lock-point',corner:'north-east'},{op:'set-length',wall:'north',length:7}]),error=>{const d=error.designCommandDiagnostic;assert.equal(d.index,3);assert.equal(d.operation,'set-length');assert.equal(d.target,'north');assert.ok(d.constraintDiagnostic.iterations<=256);assert.ok(d.constraintDiagnostic.rows.some(r=>!r.satisfied));return true;});assert.deepEqual(p,before);
});
test('request and final batch errors do not falsely identify a single command',()=>{
 const p=base();assert.throws(()=>prepareDesignCommands(p,'{'),error=>{assert.equal(error.designCommandDiagnostic.stage,'request');assert.equal(error.designCommandDiagnostic.index,undefined);return true;});assert.throws(()=>prepare(p,[{op:'move-wall',wall:'north',distance:0}]),error=>{assert.equal(error.designCommandDiagnostic.stage,'batch');return true;});
 const furnished=applyPreparedDesignCommands(p,prepare(p,[{op:'add-cabinet',item:{id:'a',name:'A',width:.6,depth:.4,height:1,x:-1,z:0}},{op:'add-cabinet',item:{id:'b',name:'B',width:.6,depth:.4,height:1,x:1,z:0}}]));assert.throws(()=>prepare(furnished,[{op:'move',id:'a',x:1,z:0}]),error=>{assert.equal(error.designCommandDiagnostic.stage,'batch');assert.equal(error.designCommandDiagnostic.index,undefined);return true;});
 assert.throws(()=>prepare(p,[{op:'x'.repeat(200),id:'y'.repeat(200)}]),error=>{assert.equal(error.designCommandDiagnostic.operation.length,80);assert.equal(error.designCommandDiagnostic.target.length,80);return true;});
});
