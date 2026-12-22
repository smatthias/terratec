import {test} from 'node:test';
import assert from 'node:assert/strict';
import {designOptions,sampleRates} from './design-options.mjs';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {cabinetBom} from './cabinet-parts.mjs';
import {createHistory,commitHistory,undoHistory} from './history.mjs';
const source=validateProject({schemaVersion:1,units:'m',name:'Options',room:{width:6,depth:4,height:3}});
const apply=(p,option)=>applyPreparedDesignCommands(p,prepareDesignCommands(p,option.text));

test('two alternative plans, three materials, ranked by editable blank-area costs',()=>{
  const rates={...sampleRates,oak:12};
  const options=designOptions(source,'Add 2 cabinets',rates);
  assert.equal(options.length,6);
  assert.equal(options[0].label,'Layout 1 · oak');
  assert.equal(options[1].label,'Layout 2 · oak');
  assert.notDeepEqual(options[0].room.furniture,options[1].room.furniture);
  for(const option of options){
    const {room}=apply(source,option);
    const area=room.furniture.reduce((sum,c)=>sum+cabinetBom(c).blankArea,0);
    assert.equal(option.cents,Math.round(area*rates[room.furniture[0].material]*100));
    assert.deepEqual(room,option.room);
  }
  assert.equal(source.room.furniture.length,0);
});
test('existing furniture stays fixed, IDs stay unique and one undo restores the room',()=>{
  const p=apply(source,designOptions(source,'add 1 oak cabinet')[0]);
  const next=apply(p,designOptions(p,'add 2 birch cabinets 750 x 450 x 950 mm')[0]);
  assert.deepEqual(next.room.furniture[0],p.room.furniture[0]);
  assert.equal(next.room.furniture[2].width,.75);
  assert.equal(next.room.furniture[2].material,'birch');
  assert.deepEqual(undoHistory(commitHistory(createHistory(p.room),next.room)).present,p.room);
});
test('wall edit patterns use metres, respect locks and reject stale previews',()=>{
  const [option]=designOptions(source,'set north to 500 cm; make north and east equal length; set north and east to 85 degrees');
  const prepared=prepareDesignCommands(source,option.text);
  assert.equal(prepared.count,3);
  assert.equal(prepared.room.constraints[0].length,5);
  assert.ok(prepared.constraintResiduals.every(r=>r.satisfied));
  assert.throws(()=>applyPreparedDesignCommands({...source,name:'stale'},prepared),/changed/);
  const locked={...source,schemaVersion:9,room:{...source.room,locked:true}};
  assert.throws(()=>designOptions(locked,'make north and east equal'),/locked/);
  assert.throws(()=>designOptions(source,'set north and east to 180 degrees'),/degrees/);
});
test('incomplete layouts, invalid material rates and unsupported instructions fail closed',()=>{
  for(const line of ['add 7 cabinets','add 1 cabinet 800 x 500 x 4000 mm','add 2 cabinets 9000 x 9000 x 800 mm','set north to 5 m; remove east','add 1 steel cabinet']){
    assert.throws(()=>designOptions(source,line));
  }
  assert.throws(()=>designOptions(source,'add 1 cabinet',{...sampleRates,oak:-1}),/rates/);
});
