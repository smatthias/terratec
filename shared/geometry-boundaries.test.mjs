import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {validateOutline,moveCorner} from './geometry.mjs';
import {validateProject} from './project.mjs';
import {cornerIds,wallSegment} from './room-topology.mjs';
import {togglePointConstraint,setLengthConstraint,solveConstraints,constraintDiagnostics,CONSTRAINT_TOLERANCE} from './room-constraints.mjs';
import {replaceWall,removeWall} from './room-construction.mjs';
import {lockRoom} from './room-lock.mjs';
const vectors=JSON.parse(await readFile(new URL('../fixtures/geometry-boundaries/vectors-v1.json',import.meta.url),'utf8'));
const binary=new URL('../build/terratec-core',import.meta.url).pathname;
const native=(outline,height=3)=>JSON.parse(execFileSync(binary,['--polygon',height,...outline.flatMap(p=>[p.x,p.z])].map(String),{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:5000}));
const project=outline=>validateProject({schemaVersion:9,units:'m',name:'R03 bounds',presets:[],room:{height:3,outline,walls:outline.map((_,i)=>({id:`wall-${i}`})),openings:[],furniture:[]}});
const regular=(n,r=10,offset=0)=>Array.from({length:n},(_,i)=>({x:offset+r*Math.cos(i*2*Math.PI/n),z:offset+r*Math.sin(i*2*Math.PI/n)}));
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} differs from ${b}`);

test('R03 frozen boundary vectors agree in JavaScript and native validation',()=>{
 for(const row of vectors.cases){const before=structuredClone(row.outline);if(row.accepted){assert.deepEqual(validateOutline(row.outline),row.outline,row.id);const result=native(row.outline);near(result.area,row.area);near(result.volume,row.area*3,3e-8);}else{assert.throws(()=>validateOutline(row.outline),undefined,row.id);assert.throws(()=>native(row.outline),undefined,row.id);assert.throws(()=>project(row.outline),undefined,row.id);}assert.deepEqual(row.outline,before);}
});

test('R03 every supported wall count has analytic native quantities and a constrained solution at three scales',()=>{
 for(let n=3;n<=32;n++)for(const [radius,offset] of [[1,0],[10,300],[100,-400]]){
  const p=project(regular(n,radius,offset)),before=structuredClone(p),result=native(p.room.outline);
  const area=n*radius*radius*Math.sin(2*Math.PI/n)/2,perimeter=2*n*radius*Math.sin(Math.PI/n);near(result.area,area,1e-7);near(result.volume,area*3,3e-7);near(result.perimeter,perimeter,1e-8);
  const first=cornerIds(p.room)[0],locked=togglePointConstraint(p.room,first),length=wallSegment(locked,'wall-0').length;
  const solved=setLengthConstraint(locked,'wall-0',length*.999);assert.ok(constraintDiagnostics(solved).every(row=>row.satisfied&&row.residual<=CONSTRAINT_TOLERANCE));assert.deepEqual(solved.outline[0],p.room.outline[0]);assert.doesNotThrow(()=>validateProject({...p,schemaVersion:9,room:solved}));assert.deepEqual(p,before);
 }
});

test('R03 rejects wall and constraint counts beyond the advertised bounds without mutation',()=>{
 for(const n of [0,1,2,33]){const outline=regular(n),before=structuredClone(outline);assert.throws(()=>validateOutline(outline));assert.throws(()=>native(outline));assert.deepEqual(outline,before);}
 let p=project(regular(32));let room=p.room;for(const id of cornerIds(room))room=togglePointConstraint(room,id);
 room={...room,constraints:[...room.constraints,...room.walls.map(({id})=>({type:'length',wall:id,length:wallSegment(room,id).length}))]};p=validateProject({...p,schemaVersion:9,room});assert.equal(p.room.constraints.length,64);assert.ok(constraintDiagnostics(p.room).every(row=>row.satisfied));
 const bad={...p,schemaVersion:9,room:{...p.room,constraints:[...p.room.constraints,{type:'parallel',wall:'wall-0',other:'wall-16'}]}},before=structuredClone(bad);assert.throws(()=>validateProject(bad),/64 constraints/);assert.deepEqual(bad,before);
});

test('R03 locked and infeasible maximum-wall systems fail with bounded residual diagnostics',()=>{
 let room=project(regular(32)).room;for(const id of cornerIds(room))room=togglePointConstraint(room,id);const before=structuredClone(room);
 assert.throws(()=>setLengthConstraint(room,'wall-0',10),error=>error.constraintDiagnostic?.code==='fixed-length'&&error.constraintDiagnostic.iterations<=256);assert.deepEqual(room,before);
 assert.throws(()=>moveCorner(lockRoom(room),cornerIds(room)[0],{x:1,z:1},.25,false),/locked/i);
 const impossible={...project(regular(32)).room,constraints:Array.from({length:32},(_,i)=>({type:'length',wall:`wall-${i}`,length:i===0?100:.1}))},snapshot=structuredClone(impossible);
 assert.throws(()=>solveConstraints(impossible,impossible.outline),error=>error.constraintDiagnostic?.code==='iteration-limit'&&error.constraintDiagnostic.iterations===256&&error.constraintDiagnostic.rows.some(row=>row.residual>CONSTRAINT_TOLERANCE));assert.deepEqual(impossible,snapshot);
});

test('R03 non-finite and repeated/collapsed geometry cannot pass either boundary',()=>{
 const base=regular(5);for(const value of [NaN,Infinity,-Infinity,1000.01]){const outline=structuredClone(base);outline[1].x=value;assert.throws(()=>validateOutline(outline));assert.throws(()=>native(outline));}
 const repeated=structuredClone(base);repeated[2]={...repeated[0]};assert.throws(()=>validateOutline(repeated));assert.throws(()=>native(repeated));
});

test('R03 topology edits cannot exceed maximum walls or remove the minimum ring',()=>{
 const largest=project(regular(32)).room,before=structuredClone(largest),mid={x:10*Math.cos(Math.PI/32),z:10*Math.sin(Math.PI/32)};
 assert.throws(()=>replaceWall(largest,'wall-0',[{a:largest.outline[0],b:mid},{a:mid,b:largest.outline[1]}]));assert.deepEqual(largest,before);
 const smallest=project(regular(3)).room,snapshot=structuredClone(smallest);assert.throws(()=>removeWall(smallest,'wall-0'));assert.deepEqual(smallest,snapshot);
});
