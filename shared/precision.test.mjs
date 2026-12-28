import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateProject} from './project.mjs';
import {serializeProjectJson,parseProjectJson} from './project-json.mjs';
import {createHistory,commitHistory,undoHistory,redoHistory} from './history.mjs';
import {constraintRows} from './constraint-display.mjs';
import {constraintDiagnostics,setAngleConstraint,setLengthConstraint,togglePointConstraint,validateConstraints} from './room-constraints.mjs';
import {moveCorner} from './geometry.mjs';
import {wallSegment} from './room-topology.mjs';
import {transformCorners} from './corner-tools.mjs';
const project=validateProject({schemaVersion:1,units:'m',name:'Precision',room:{width:6,depth:4,height:3}});
const room=project.room,ids=['north-west','north-east'];
const pair=(r,type,degrees)=>setAngleConstraint(r,'north','east',type,degrees);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6);
test('equal and angular dimensions coexist across edits, save, undo and redo',()=>{
  const r=pair(pair(room,'equal'),'angle',75);
  const next=setLengthConstraint(r,'north',5);
  const a=wallSegment(next,'north'),b=wallSegment(next,'east');
  near(a.length,5);near(b.length,5);near(Math.acos(a.tx*b.tx+a.tz*b.tz),75*Math.PI/180);
  assert.deepEqual(constraintRows(next).map(c=>c.symbol),['≡','75°','=5.00 m']);
  const p=validateProject({...project,schemaVersion:9,room:next});
  assert.deepEqual(parseProjectJson(serializeProjectJson(p)),p);
  const h=commitHistory(createHistory(room),p.room);
  assert.deepEqual(undoHistory(h).present,room);
  assert.deepEqual(redoHistory(undoHistory(h)).present,p.room);
  assert.throws(()=>validateProject({...p,schemaVersion:8}),/schemaVersion 9/);
});
test('reversed pair updates angle without replacing equality and removes independently',()=>{
  const r=setAngleConstraint(pair(pair(room,'angle',80),'equal'),'east','north','angle',105);
  assert.deepEqual(constraintDiagnostics(r).map(c=>c.unit),['m','rad']);
  assert.equal(r.constraints[1].degrees,105);
  assert.equal(pair(r,null).constraints[0].type,'equal');
  assert.equal(pair(r,'remove-equal').constraints[0].type,'angle');
  assert.throws(()=>validateConstraints([...r.constraints,{type:'equal',wall:'north',other:'east'}],room,false),/Duplicate/);
  for(const n of [undefined,0,180,NaN,'90'])assert.throws(()=>pair(room,'angle',n),/degrees/);
});
test('drag preserves both rules and reports pinned conflicts',()=>{
  const r=pair(pair(room,'angle',82),'equal');
  const outline=moveCorner(r,ids[0],{x:-3.2,z:-2.1},1,false);
  assert.ok(constraintDiagnostics({...r,outline}).every(row=>row.satisfied));
  const locked=[...ids,'south-east'].reduce(togglePointConstraint,room);
  for(const type of ['equal','angle'])assert.throws(()=>pair(locked,type,70),e=>e.constraintDiagnostic.rows.some(row=>row.constraint.type===type&&!row.satisfied));
});
test('translate by snapped offset and align or mirror about an axis',()=>{
  const moved=transformCorners(room,ids,'move',{x:.12,z:.26,grid:.1});
  near(moved.outline[0].x,-2.9);near(moved.outline[1].z,-1.7);
  assert.deepEqual(moved.outline.slice(2),room.outline.slice(2));
  const skew={...room,outline:moveCorner(room,ids[1],{x:2,z:-1},1,false)};
  assert.equal(transformCorners(skew,ids,'align-z').outline[1].z,-2);
  assert.deepEqual(transformCorners(skew,ids,'mirror-x').outline,room.outline);
});
test('invalid group operations leave the original intact',()=>{
  const before=structuredClone(room);
  assert.throws(()=>transformCorners(room,ids,'align-x'));
  assert.throws(()=>transformCorners(room,ids,'mirror-x',{x:''}));
  assert.throws(()=>transformCorners({...room,locked:true},ids,'move'));
  assert.throws(()=>transformCorners(togglePointConstraint(room,ids[0]),ids,'move',{z:1}),/locked/);
  assert.deepEqual(room,before);
});
