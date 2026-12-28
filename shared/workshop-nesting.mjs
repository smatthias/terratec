import {optimizeCuts,stockKey} from './cutting-optimizer.mjs';
import {packPanels} from './nesting.mjs';

const area=r=>r.width*r.height;
const total=(list,fn)=>list.reduce((n,r)=>n+fn(r),0);

// Keep every placement in the coordinate system of its original purchased sheet.
// A consumed rectangle leaves the pool before any of its children are added.
function rolling(batches){
  let pool=[],sequence=0,reused=0;
  const sheets=[];
  for(const batch of batches){
    const inventory=pool.slice(0,100).map(r=>r.stock);
    const [cut]=optimizeCuts([batch],{offcuts:inventory}).results;
    if(cut.unplaced.length)throw Error('Incomplete rolling layout');
    for(const source of cut.sheets){
      let x=0,y=0,sheet;
      if(source.offcut){
        const index=pool.findIndex(r=>r.stock.id===source.offcut);
        if(index<0)throw Error('Offcut already used');
        const [parent]=pool.splice(index,1);
        ({x,y,sheet}=parent);
        reused++;
      }else{
        sheet={panels:[]};
        sheets.push(sheet);
      }
      for(const p of source.panels)sheet.panels.push({...p,x:p.x+x,y:p.y+y,reused:!!source.offcut});
      for(const r of source.free){
        if(Math.min(r.width,r.height)<100)continue;
        pool.push({sheet,x:x+r.x,y:y+r.y,stock:{id:'piece-'+(++sequence),material:batch.material,
          thickness:batch.thickness,width:r.width,height:r.height,grain:!cut.stock.stockAllowRotation}});
      }
    }
    pool.sort((a,b)=>area(b.stock)-area(a.stock));
  }
  return {sheets,reused};
}

function compare(group){
  const {batches,price,stock}=group;
  const parts=batches.flatMap(b=>b.layout.sheets.flatMap(s=>s.panels));
  const baseline=batches.flatMap(b=>b.layout.sheets);
  const merged={...batches[0],panelCount:parts.length,layout:{stock,sheets:baseline,unplaced:[]}};
  const pooled=optimizeCuts([merged]);
  if(pooled.blocked)throw Error('Incomplete pooled layout');
  const reuse=rolling(batches);
  const candidates=[['Carry forward',reuse.sheets],['Joint nesting',pooled.results[0].sheets],['Original',baseline]];
  const [method,chosen]=candidates.sort((a,b)=>a[1].length-b[1].length)[0];
  const used=total(parts,area),size=stock.stockLengthMm*stock.stockWidthMm;
  const compact=sheets=>sheets.map(s=>s.panels.map(({id,x,y,width,height,rotated,reused=false})=>
    ({id,x,y,width,height,rotated,reused})));
  return {site:group.site,material:batches[0].material,thickness:batches[0].thickness,stock,price,
    method,panels:parts.length,baseline:compact(baseline),chosen:compact(chosen),
    rolling:reuse.sheets.length,pooled:pooled.purchased,reused:method==='Carry forward'?reuse.reused:0,
    beforeUnused:baseline.length*size-used,afterUnused:chosen.length*size-used,
    savedCents:(baseline.length-chosen.length)*price};
}

export function workshopNesting(jobs,{grain=false}={}){
  const groups=new Map();
  const ids=new Set();
  for(const job of jobs){
    if(ids.has(job.id))throw Error('Duplicate job');
    ids.add(job.id);
    const rev=job.revisions.at(-1),site=rev.fulfilment.workshop;
    for(const batch of rev.manifest.batches){
      const stock={...batch.layout.stock};
      if(grain)stock.stockAllowRotation=false;
      const price=rev.quotes.at(-1).costing.lines.find(l=>l.batch===batch.number)?.unitCents;
      if(!Number.isSafeInteger(price)||price<0)throw Error('Missing sheet price');
      const key=JSON.stringify([site,stockKey(batch),stock.stockTrimMm,stock.stockKerfMm,stock.stockAllowRotation,price]);
      const blanks=batch.layout.sheets.flatMap(s=>s.panels.map(p=>({
        id:job.id+'/'+batch.number+'/'+p.id,length:p.rotated?p.height:p.width,width:p.rotated?p.width:p.height
      })));
      if(blanks.length!==batch.panelCount||batch.layout.unplaced.length)throw Error('Incomplete source batch');
      const layout=packPanels(blanks,stock);
      if(layout.unplaced.length)throw Error('Grain constraint prevents placement');
      if(!groups.has(key))groups.set(key,{site,stock,price,batches:[]});
      groups.get(key).batches.push({...batch,layout});
    }
  }
  const rows=[...groups.values()].map(compare);
  const totals={before:total(rows,r=>r.baseline.length),after:total(rows,r=>r.chosen.length),
    panels:total(rows,r=>r.panels),reused:total(rows,r=>r.reused),savedCents:total(rows,r=>r.savedCents),
    beforeUnused:total(rows,r=>r.beforeUnused),afterUnused:total(rows,r=>r.afterUnused)};
  return {rows,totals};
}
