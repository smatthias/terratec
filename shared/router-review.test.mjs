import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {camPlan} from './design-cam.mjs';
import {partProgram} from './cam-export.mjs';
import {reviewRouter,locate,pointAt,sweep} from './router-review.mjs';
const source=()=>JSON.parse(readFileSync(new URL('../fixtures/controller-grbl/design-v1.json',import.meta.url)));
const program=moves=>({partId:'panel',face:'A',sheet:{lengthMm:100,widthMm:100,thicknessMm:18},
  blocks:[{tool:{number:1,diameter:6,rpm:8000},operation:'drill',moves}]});
const line=(x,y,z,g=1)=>({x,y,z,g,f:600});
const review=(moves,cam={})=>reviewRouter(program(moves),{safeZ:5,...cam},1200);

test('both R06 faces use the original work coordinates and NC bytes remain unchanged',()=>{
  const design=source(),plan=camPlan(design),before=structuredClone(plan);
  assert.equal(plan.programs.length,2);
  for(const p of plan.programs){
    const nc=partProgram(design,p.partId,p.face);
    const r=reviewRouter(p,plan.cam,1000);
    assert.deepEqual(r.origin,{x:10,y:10});
    assert.equal(r.moves.length,p.blocks.flatMap(b=>b.moves).length);
    assert.ok(Math.abs(r.tools.reduce((sum,t)=>sum+t.seconds,0)-r.seconds)<1e-8);
    assert.equal(partProgram(design,p.partId,p.face),nc);
  }
  assert.deepEqual(plan,before);
});
test('blocked export can be reviewed without relaxing existing limits',()=>{
  const d=source();
  d.cam.machine.maxFeed=10;
  const plan=camPlan(d),p=plan.programs[0];
  assert.equal(plan.ready,false);
  assert.throws(()=>partProgram(d,p.partId,p.face));
  assert.ok(reviewRouter(p,plan.cam,1000).moves.length);
  assert.throws(()=>partProgram(d,p.partId,p.face));
});
test('motion time, seek bounds and rapid-only speed changes',()=>{
  const moves=[line(20,0,5,0),line(20,0,-5)];
  const r=review(moves);
  assert.equal(r.seconds,2);
  assert.equal(r.feedSeconds,1);
  assert.equal(locate(r,-1).point.x,0);
  assert.equal(locate(r,.5).point.x,10);
  assert.equal(locate(r,1).index,1);
  assert.equal(locate(r,10).point.z,-5);
  assert.equal(reviewRouter(program(moves),{safeZ:5},600).seconds,3);
  for(const n of [0,-1,'',Infinity])assert.throws(()=>reviewRouter(program(moves),{safeZ:5},n));
});
test('helical bores preserve direction, length, depth and extrema',()=>{
  for(const g of [2,3]){
    const r=review([line(8,10,0),{...line(8,10,-4,g),i:-5,j:0}],{machine:{offsetX:0,offsetY:0}});
    const bore=r.moves[1],point=pointAt(bore,.25);
    assert.equal(point.z,-1);
    assert.equal(point.y,g===2?5:15);
    assert.equal(bore.duration,60*Math.hypot(10*Math.PI,4)/600);
    assert.ok(bore.problems.includes('Cutter outside XY area'));
    const depths=[];
    sweep(bore,.5,(a,b,r,d)=>depths.push(d));
    assert.equal(depths.at(-1),2);
    assert.throws(()=>review([{...line(4,5,0,g),i:2,j:0}]),/circle/);
  }
});
test('fixture sweep checks touching radius across a move and filters panel, face and height',()=>{
  const fixture={id:'clamp',x:10,y:3,width:2,height:2,topZ:5};
  const check=f=>review([line(20,0,5,0)],{machine:{offsetX:10,offsetY:10,fixtures:[f]}}).flagged;
  assert.deepEqual(check(fixture),[0]);
  for(const patch of [{topZ:4},{y:3.1},{partId:'other'},{face:'B'}])assert.deepEqual(check({...fixture,...patch}),[]);
});
test('cut display clips to the surface, ignores rapids and detects travel, feed and spindle issues',()=>{
  const p=program([{...line(0,0,-80),f:2001},line(30,0,-80,0)]);
  p.blocks[0].tool.rpm=9001;p.sheet.lengthMm=410;
  const r=reviewRouter(p,{safeZ:5},1000);
  assert.ok(r.warnings.length);
  assert.match(r.moves[0].problems.join(' '),/Z span.*Feed.*RPM/);
  assert.match(r.moves[1].problems.join(' '),/Lateral rapid/);
  const cuts=[];
  for(const m of r.moves)sweep(m,1,(a,b,r,d)=>cuts.push({a,b,r,d}));
  assert.ok(cuts.every(c=>c.a.z<=1e-7&&c.b.z<=0&&c.b.x===0&&c.r===3));
  assert.equal(cuts.at(-1).d,80);
});
