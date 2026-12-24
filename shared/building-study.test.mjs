import test from 'node:test';
import assert from 'node:assert/strict';
import {newStudy,duplicateLevel,alignLevel,buildingStudy,studyText,parseStudy,studyLimit,editOpening} from './building-study.mjs';
import {addProjectRoom,setProjectRoomPlacement} from './project-rooms.mjs';
import {connectRoomOpening} from './opening-links.mjs';
import {roomAdjacencies} from './room-adjacency.mjs';
const project={schemaVersion:1,name:'House',units:'m',room:{width:6,depth:4,height:2.8}};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b);
const door={type:'door',id:'door',wall:'east',offset:0.3,width:1,height:2,sill:0};
const pair=x=>setProjectRoomPlacement(addProjectRoom(project,{id:'room-2',name:'Side'}),'room-2',{x,z:0,rotation:0});

test('stacking is distinct from planar overlap and the source remains independent',()=>{
  const s=newStudy(project);
  duplicateLevel(s,0);
  const a=buildingStudy(s);
  assert.equal(a.blocked,false);
  assert.equal(a.totals.floor,48);
  close(a.totals.volume,134.4);
  close(a.totals.slabVolume,4.8);
  close(a.order.floor,50.4);
  close(a.levels[1].base,3);
  assert.equal(a.levels[1].stair,null);
  const flight=a.levels[0].stair;
  close(flight.step,3/17);close(flight.run,16*.27);
  assert.equal(flight.path.match(/ V/g).length,17);
  s.levels[1].project.room.height=3.5;
  assert.equal(s.levels[0].project.room.height,2.8);
  assert.equal(project.room.height,2.8);
});

test('aligning different footprints matches minimum corners and preserves room transforms',()=>{
  const s=newStudy(pair(6));
  duplicateLevel(s,0);
  Object.assign(s.levels[1],{x:12,z:4,project:newStudy({...project,room:{...project.room,width:4}}).levels[0].project});
  alignLevel(s,1);
  const [a,b]=buildingStudy(s).levels;
  assert.equal(a.box.x,b.box.x);assert.equal(a.box.z,b.box.z);
  assert.equal(b.box.width,4);
  assert.equal(s.levels[0].project.rooms[1].placement.x,6);
  assert.throws(()=>alignLevel(s,0));
});

test('overlap on one floor withholds building totals and retains diagnostic room faces',()=>{
  const s=newStudy(pair(0));
  const result=buildingStudy(s);
  assert.equal(result.blocked,true);
  for(const key of ['floor','slabVolume','volume'])assert.equal(result.totals[key],null);
  assert.equal(result.order.floor,null);
  assert.equal(result.totals.wallFaces,112);
});

test('gable, mono and flat areas follow the top envelope with overhang',()=>{
  const s=newStudy(project);
  const g=buildingStudy(s).roof;
  close(g.area,6.6*4.6/Math.cos(Math.PI/6));
  close(g.rise,3.3*Math.tan(Math.PI/6));
  s.roof.kind='mono';
  close(buildingStudy(s).roof.rise,2*g.rise);
  s.roof.kind='flat';
  close(buildingStudy(s).roof.area,6.6*4.6);
  close(buildingStudy(s).roof.peak,2.8);
});

test('door and window changes validate dimensions and update the selected floor only',()=>{
  const s=newStudy(project);
  duplicateLevel(s,0);
  const top=s.levels[1];
  top.project=editOpening(top.project,'room-1','',door);
  const win={type:'window',wall:'north',id:'w',offset:1,width:1.5,height:1,sill:1};
  top.project=editOpening(top.project,'room-1','',win);
  const a=buildingStudy(s);
  assert.equal(a.totals.doors,1);assert.equal(a.totals.windows,1);
  close(a.totals.wallFaces,108.5);
  assert.equal(a.levels[0].rooms[0].openings.length,0);
  assert.throws(()=>editOpening(top.project,'room-1','w',{...win,width:20}));
  top.project=editOpening(top.project,'room-1','w',{...win,width:2});
  close(buildingStudy(s).totals.wallFaces,108);
  top.project=editOpening(top.project,'room-1','door',null);
  assert.equal(buildingStudy(s).totals.doors,0);
});

test('linked openings count once on each level and reject one-sided changes',()=>{
  const p=editOpening(pair(6),'room-1','',door);
  const linked=connectRoomOpening(p,{candidateId:roomAdjacencies(p.rooms)[0].id,sourceRoomId:'room-1',openingId:'door',id:'door-link',pairedOpeningId:'paired'});
  const s=newStudy(linked);duplicateLevel(s,0);
  assert.equal(buildingStudy(s).totals.doors,2);
  assert.throws(()=>editOpening(linked,'room-1','door',null),/linked/);
  assert.equal(buildingStudy(parseStudy(studyText(s))).totals.doors,2);
});

test('saved studies recalculate untrusted totals and reject invalid geometry and oversized inputs',()=>{
  const s=newStudy(project),file=JSON.parse(studyText(s));
  file.quantities.totals.floor=999;
  assert.equal(buildingStudy(parseStudy(JSON.stringify(file))).totals.floor,24);
  assert.throws(()=>parseStudy(' '.repeat(studyLimit+1)),/2 MiB/);
  for(const patch of [{risers:2.5},{going:-1},{slab:-1},{width:0},{x:NaN},{name:''}])
    assert.throws(()=>buildingStudy({...s,levels:[{...s.levels[0],...patch}]}));
  for(let i=1;i<12;i++)duplicateLevel(s,0);
  assert.throws(()=>duplicateLevel(s,0),/12/);
});
