import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packPanels} from './nesting.mjs';
import {manufacturingBatches} from './manufacturing.mjs';
import {inventory,storeInventory,stockKey,optimizeCuts,printableCuts} from './cutting-optimizer.mjs';

const stock={stockLengthMm:1000,stockWidthMm:1000,stockKerfMm:0};
function batch(dims,settings={},material='oak',number=1){
  const list=dims.map(([length,width],i)=>({id:'p'+i,part:'Blank '+i,cabinetName:'Unit',length,width}));
  return {material,materialLabel:material,number,thickness:.018,panelCount:list.length,layout:packPanels(list,{...stock,...settings})};
}
const piece={id:'R-1',material:'oak',thickness:.018,width:600,height:400,grain:true};
const priced=(b,cents=9000)=>({[stockKey(b)]:cents});
function verify(result,dims){
  const {stock:s,sheets,unplaced}=result,t=s.stockTrimMm,k=s.stockKerfMm,e=1e-6;
  const seen=unplaced.map(p=>p.id);
  for(const sheet of sheets){
    for(const p of sheet.panels){
      seen.push(p.id);
      if(sheet.grain||!s.stockAllowRotation)assert.equal(p.rotated,false);
      assert.deepEqual(p.rotated?[p.height,p.width]:[p.width,p.height],dims[Number(p.id.slice(1))]);
      assert.ok(p.x>=t-e&&p.y>=t-e&&p.x+p.width<=sheet.width-t+e&&p.y+p.height<=sheet.height-t+e);
      for(const q of [...sheet.panels,...sheet.free])if(p!==q)assert.ok(
        p.x+p.width+k<=q.x+e||q.x+q.width+k<=p.x+e||p.y+p.height+k<=q.y+e||q.y+q.height+k<=p.y+e);
    }
  }
  assert.deepEqual(seen.sort(),dims.map((_,i)=>'p'+i).sort());
  assert.ok(result.utilisation>=0&&result.utilisation<=1+e);
}

test('multiple split directions save a sheet and preserve the original manifest layout',()=>{
  const dims=Array.from({length:6},(_,i)=>[800,i%2?500:200]);
  const b=batch(dims),before=structuredClone(b),plan=optimizeCuts([b],{prices:priced(b)});
  assert.equal(plan.results[0].baseline,3);
  assert.equal(plan.purchased,2);
  assert.equal(plan.savingsCents,9000);
  assert.equal(plan.results[0].baselineUnused-plan.results[0].unused,1000000);
  verify(plan.results[0],dims);
  assert.deepEqual(b,before);
  assert.deepEqual(plan,optimizeCuts([b],{prices:priced(b)}));
});

test('one physical offcut cannot be reused across batches or cross materials and thicknesses',()=>{
  const b=batch([[600,400]]),other=batch([[600,400]],{stockKerfMm:4},'oak',2);
  const items=[piece,{...piece,id:'thin',thickness:.016},{...piece,id:'wood',material:'birch'}];
  const plan=optimizeCuts([b,other],{offcuts:items});
  assert.deepEqual(plan.usedOffcuts,['R-1']);
  assert.equal(plan.purchased,1);
  assert.equal(plan.saved,1);
  assert.equal(plan.savingsCents,null);
  assert.equal(optimizeCuts([b],{offcuts:items,trim:1}).purchased,1);
});

test('reconstruct rotated source blanks before trying stricter grain or offcut settings',()=>{
  const dims=[[400,600]],b=batch(dims,{stockLengthMm:700,stockWidthMm:500});
  assert.equal(b.layout.sheets[0].panels[0].rotated,true);
  verify(optimizeCuts([b]).results[0],dims);
  const locked=optimizeCuts([b],{grain:true,prices:priced(b)});
  assert.ok(locked.blocked);
  assert.equal(locked.saved,null);
  assert.equal(locked.savingsCents,null);
  assert.throws(()=>printableCuts(locked),/unplaced/);
  assert.equal(optimizeCuts([b],{offcuts:[piece]}).purchased,1);
  assert.equal(optimizeCuts([b],{offcuts:[{...piece,grain:false}]}).purchased,0);
  const rescued=optimizeCuts([b],{grain:true,offcuts:[{...piece,width:400,height:600}]});
  assert.equal(rescued.blocked,false);
  assert.equal(rescued.saved,null);
});

test('trial kerf and trim apply equally to both plans and preserve sheet constraints',()=>{
  const b=batch([[500,1000],[500,1000]],{stockAllowRotation:false});
  assert.equal(optimizeCuts([b]).purchased,1);
  const trial=optimizeCuts([b],{kerf:1});
  assert.equal(trial.purchased,2);
  assert.equal(trial.results[0].baseline,2);
  assert.ok(optimizeCuts([b],{trim:1}).blocked);
  assert.throws(()=>optimizeCuts([b],{kerf:-1}));
  assert.throws(()=>optimizeCuts([b],{prices:priced(b,-2)}));
});

test('deterministic varied jobs conserve all blanks and respect free rectangles',()=>{
  for(let seed=1;seed<=30;seed++){
    const dims=Array.from({length:15},(_,j)=>[60+(seed*37+j*97)%840,80+(seed*47+j*89)%800]);
    const b=batch(dims,{stockTrimMm:seed%10,stockKerfMm:seed%6,stockAllowRotation:seed%3!==0});
    const result=optimizeCuts([b],{offcuts:[piece]}).results[0];
    assert.ok(result.purchased<=result.baseline);
    verify(result,dims);
  }
});

test('local inventory rejects stale edits, duplicate labels and invalid dimensions',()=>{
  let raw=null;
  const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
  const saved=storeInventory(storage,null,[piece]);
  assert.deepEqual(inventory(JSON.parse(saved)),[piece]);
  assert.throws(()=>storeInventory(storage,null,[]),/Reload/);
  assert.equal(raw,saved);
  assert.throws(()=>inventory([piece,{...piece,id:'r-1'}]),/unique/);
  for(const width of [-1,0,Infinity,NaN,'600'])assert.throws(()=>inventory([{...piece,width}]));
});

test('real mixed cabinet batches keep material pricing separate and escape printable labels',()=>{
  const cabinet={id:'a',name:'<script>1</script>',width:.8,height:.9,depth:.5,thickness:.018,shelves:2,material:'oak'};
  const batches=manufacturingBatches([cabinet,{...cabinet,id:'b',material:'birch'}]);
  const plan=optimizeCuts(batches,{prices:{...priced(batches[0],3000),...priced(batches[1],6000)}});
  assert.equal(plan.results.length,2);
  assert.deepEqual(plan.results.map(b=>b.priceCents),[3000,6000]);
  const html=printableCuts(plan);
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/&lt;script&gt;/);
  assert.equal(html.match(/<article>/g).length,batches.reduce((n,b)=>n+b.panelCount,0));
});
