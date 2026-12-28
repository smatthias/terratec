import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet,parseCabinetPlan,cabinetPlanText} from './cabinet-generator.mjs';
import {contour,trace,pathData,frontDxf,sheetReview} from './front-workshop.mjs';
import {wardrobe} from './wardrobe.mjs';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' differs from '+y);
function fixture(kind){
  const r=cabinetRecipe();
  Object.assign(r.bays[0],{corner:{kind,size:15},hinge:80});
  const result=generateCabinet(r),profile=result.profiles[0];
  return {r,result,profile,p:result.panels.find(p=>p.id===profile.panel)};
}

for(const kind of ['fillet','chamfer']){
  test(kind+' outside paths close and maintain the correct offset through every corner',()=>{
    const {profile,p}=fixture(kind);
    for(const radius of [0,.5,3,5]){
      const segments=contour(p,profile,radius);
      near(segments.reduce((n,s)=>n+s.length,0),profile.perimeter+2*Math.PI*radius);
      assert.deepEqual(segments[0].from,segments.at(-1).to);
      assert.doesNotMatch(pathData(segments),/NaN|Infinity/);
      const end=trace(segments,1);
      near(end[0],15);near(end[1],-radius);
      for(const s of segments){
        const [u,v]=trace([s],.5);
        const x=Math.min(u,p.length-u),y=Math.min(v,p.width-v);
        if(kind==='fillet')near(Math.hypot(Math.max(0,15-x),Math.max(0,15-y)),15+radius);
        else if(s.centre)near(Math.hypot(u-s.centre[0],v-s.centre[1]),radius);
        else if(x<15&&y<15)near((15-x-y)/Math.SQRT2,radius);
        else near(Math.min(x,y),-radius);
      }
    }
    assert.throws(()=>trace(contour(p,profile),1.2));
    assert.throws(()=>contour(p,profile,-1));
  });
  test(kind+' DXF keeps nominal geometry, closed vertices, millimetres and face-specific depths',()=>{
    const {p,profile,result}=fixture(kind);
    const dxf=frontDxf(p,profile);
    assert.ok(dxf.includes('$INSUNITS\r\n70\r\n4'));
    assert.ok(dxf.includes('90\r\n8\r\n70\r\n1'));
    assert.equal(dxf.match(/CIRCLE/g).length,6);
    assert.ok(dxf.includes('DRILL_A_DEPTH_18'));
    assert.ok(dxf.includes('DRILL_B_DEPTH_10'));
    assert.equal(dxf.split('42\r\n'+Math.tan(Math.PI/8)+'\r\n').length-1,kind==='fillet'?4:0);
    assert.equal(result.design,null);
  });
}

test('clearance nesting charges stock for blanks, reports net area and rejects partial utilisation',()=>{
  const {result,r,profile,p}=fixture('fillet');
  const snapshot=structuredClone(result);
  const review=sheetReview(result,r,6,true);
  near(review.blank-review.net,p.length*p.width-profile.area);
  assert.equal(review.unplaced.length,0);
  assert.equal(review.sheets.flatMap(s=>s.panels).length,result.panels.length);
  for(const s of review.sheets)for(const a of s.panels){
    assert.ok(a.x>=6&&a.y>=6&&a.x+a.width<=r.stockLengthMm-6&&a.y+a.height<=r.stockWidthMm-6);
    for(const b of s.panels)if(a!==b)assert.ok(a.x+a.width+12<=b.x||b.x+b.width+12<=a.x||
      a.y+a.height+12<=b.y||b.y+b.height+12<=a.y);
  }
  const locked=sheetReview(result,r,6,false);
  assert.ok(locked.sheets.every(s=>s.panels.every(p=>!p.rotated)));
  const bad=sheetReview(result,{...r,stockWidthMm:110},6,false);
  assert.ok(bad.unplaced.length);
  assert.equal(bad.utilisation,null);
  for(const d of [NaN,0,11,'6'])assert.throws(()=>sheetReview(result,r,d,true));
  assert.deepEqual(result,snapshot);
});

test('rail spans follow clear bay geometry and survive plan reload without changing the quote',()=>{
  const r=wardrobe(cabinetRecipe(),0);
  const original=generateCabinet(r);
  r.bays[0].rail=true;
  const result=generateCabinet(r);
  assert.equal(result.totalCents,original.totalCents);
  assert.deepEqual(result.rails,[{bay:1,span:result.layout[0].width,centre:1543,depth:300}]);
  assert.deepEqual(parseCabinetPlan(cabinetPlanText(r,result)),r);
  r.width+=40;
  near(generateCabinet(r).rails[0].span,result.rails[0].span+20);
  r.bays[0].opening=120;
  assert.throws(()=>generateCabinet(r),/rail/);
  r.bays[0]={kind:'drawers',weight:1,count:4,rail:true};
  assert.throws(()=>generateCabinet(r),/rail/);
});
