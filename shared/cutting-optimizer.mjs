import {validateStock} from './stock.mjs';
import {packPanels} from './nesting.mjs';
import {isWood,isMetal} from './materials.mjs';

const eps=1e-7;
const area=r=>r.width*r.height;
const sum=(items,fn)=>items.reduce((n,r)=>n+fn(r),0);
export const stockKey=b=>JSON.stringify([b.material,b.thickness,b.layout.stock.stockLengthMm,b.layout.stock.stockWidthMm]);
export const inventoryKey='terratec.offcuts.v1';

export function inventory(rows){
  if(!Array.isArray(rows)||rows.length>100)throw Error('Keep at most 100 offcuts');
  const ids=new Set();
  return rows.map(({id,material,thickness,width,height,grain})=>{
    if(typeof id!=='string'||!id.trim()||id!==id.trim()||id.length>60||ids.has(id.toLowerCase()))
      throw Error('Each offcut needs a unique label of up to 60 characters');
    ids.add(id.toLowerCase());
    if(!isWood(material)&&!isMetal(material)||!Number.isFinite(thickness)||thickness<=0||thickness>0.2||
        typeof grain!=='boolean'||![width,height].every(n=>Number.isFinite(n)&&n>=1&&n<=10000))
      throw Error('Check offcut material, thickness, grain and dimensions (1–10000 mm)');
    return {id,material,thickness,width,height,grain};
  });
}
export function storeInventory(storage,previous,items){
  const next=JSON.stringify(inventory(items));
  if(storage.getItem(inventoryKey)!==previous)throw Error('Stock changed in another window. Reload inventory first.');
  storage.setItem(inventoryKey,next);
  return next;
}

// A placed blank's width is its X extent, not the original blank width.
function blanks(batch){
  const panels=batch.layout.sheets.flatMap(s=>s.panels.map(({x,y,height,width,rotated,...p})=>
    ({...p,length:rotated?height:width,width:rotated?width:height}))).concat(batch.layout.unplaced);
  if(panels.length!==batch.panelCount)throw Error('Batch panel count mismatch');
  return panels;
}

function pack(parts,stock,remnants,vertical,turnFirst){
  const {stockTrimMm:t,stockKerfMm:k,stockAllowRotation:rotate}=stock;
  const sheets=[],unplaced=[];
  function sheet(width,height,offcut=null,grain=false){
    return {width,height,offcut,grain,cutMm:0,cuts:0,panels:[],free:[{x:t,y:t,width:width-2*t,height:height-2*t}]};
  }
  for(const r of remnants)sheets.push(sheet(r.width,r.height,r.id,r.grain));
  const options=part=>{
    const choices=[{width:part.length,height:part.width,rotated:false}];
    if(rotate&&part.width!==part.length)choices.push({width:part.width,height:part.length,rotated:true});
    return turnFirst?choices.reverse():choices;
  };
  for(const p of parts){
    const choices=options(p);
    let best;
    function inspect(s){
      for(const [index,r] of s.free.entries())for(const option of choices){
        if(s.grain&&option.rotated||option.width>r.width+eps||option.height>r.height+eps)continue;
        const slack=area(r)-area(option);
        if(!best||slack<best.slack)best={s,index,r,option,slack};
      }
    }
    for(const s of sheets)inspect(s);
    if(!best){
      const fresh=sheet(stock.stockLengthMm,stock.stockWidthMm);
      inspect(fresh);
      if(!best){unplaced.push(p);continue;}
      sheets.push(fresh);
    }
    const {s,index,r,option}=best;
    s.panels.push({...p,...option,x:r.x,y:r.y});
    s.free.splice(index,1);
    const right=r.width-option.width-k,bottom=r.height-option.height-k;
    // Adaptive splits leave the larger of the two possible continuous strips.
    const across=vertical??(right*r.height>=bottom*r.width);
    if(r.width-option.width>eps){s.cuts++;s.cutMm+=across?r.height:option.height;}
    if(r.height-option.height>eps){s.cuts++;s.cutMm+=across?option.width:r.width;}
    if(right>eps)s.free.push({x:r.x+option.width+k,y:r.y,width:right,height:across?r.height:option.height});
    if(bottom>eps)s.free.push({x:r.x,y:r.y+option.height+k,width:across?option.width:r.width,height:bottom});
  }
  return {sheets:sheets.filter(s=>s.panels.length),unplaced};
}
function measure(layout){
  const {sheets,unplaced}=layout;
  const purchased=sheets.filter(s=>!s.offcut).length;
  const input=sum(sheets,area),used=sum(sheets,s=>sum(s.panels,area));
  const largest=sheets.reduce((n,s)=>s.free.reduce((a,r)=>Math.max(a,area(r)),n),0);
  return {...layout,purchased,unused:input-used,utilisation:input?used/input:0,largest,
    score:[unplaced.length,purchased,input,sheets.length,-largest,sum(sheets,s=>sum(s.panels,p=>Number(p.rotated)))]};
}
function better(a,b){
  for(const [i,n] of a.score.entries())if(n!==b.score[i])return n<b.score[i];
  return false;
}

export function optimizeCuts(batches,{offcuts=[],prices={},grain=false,kerf,trim,rank}={}){
  if(sum(batches,b=>b.panelCount)>1000)throw Error('Compare up to 1000 blanks at once');
  const pool=inventory(offcuts),taken=new Set();
  const results=batches.map(batch=>{
    const stock=validateStock({...batch.layout.stock,
      stockAllowRotation:!grain&&batch.layout.stock.stockAllowRotation,
      stockKerfMm:kerf??batch.layout.stock.stockKerfMm,stockTrimMm:trim??batch.layout.stock.stockTrimMm});
    const price=prices[stockKey(batch)];
    if(price!==undefined&&(!Number.isSafeInteger(price)||price<0||price>100000000))
      throw Error('Enter a nonnegative sheet price up to €1,000,000');
    const parts=blanks(batch);
    const baseline=packPanels(parts,stock);
    const available=pool.filter(r=>!taken.has(r.id)&&r.material===batch.material&&r.thickness===batch.thickness);
    const orders=[
      (a,b)=>b.length*b.width-a.length*a.width||b.length-a.length,
      (a,b)=>Math.max(b.length,b.width)-Math.max(a.length,a.width),
      (a,b)=>b.width-a.width||b.length-a.length
    ];
    let best;
    for(const compare of orders){
      const sorted=[...parts].sort((a,b)=>compare(a,b)||a.id.localeCompare(b.id));
      for(const remnants of available.length?[[],available]:[[]])
        for(const vertical of [false,true,null])for(const turn of stock.stockAllowRotation?[false,true]:[false]){
          const candidate=measure(pack(sorted,stock,remnants,vertical,turn));
          if(rank)candidate.score.splice(1,0,rank(candidate));
          if(!best||better(candidate,best))best=candidate;
        }
    }
    for(const s of best.sheets)if(s.offcut)taken.add(s.offcut);
    const comparable=!baseline.unplaced.length&&!best.unplaced.length;
    const saved=comparable?baseline.sheets.length-best.purchased:null;
    return {number:batch.number,materialId:batch.material,thickness:batch.thickness,material:batch.materialLabel,thicknessMm:batch.thickness*1000,
      stock,baseline:baseline.sheets.length,baselineBlocked:baseline.unplaced.length,
      baselineUnused:baseline.sheets.length*stock.stockLengthMm*stock.stockWidthMm-sum(baseline.sheets,s=>sum(s.panels,area)),
      saved,savingsCents:saved===null||price===undefined?null:saved*price,
      priceCents:price??null,sheets:best.sheets,unplaced:best.unplaced,purchased:best.purchased,
      unused:best.unused,utilisation:best.utilisation};
  });
  const total=field=>results.some(r=>r[field]===null)?null:sum(results,r=>r[field]);
  return {format:'terratec-cut-comparison',version:1,results,usedOffcuts:[...taken],
    purchased:total('purchased'),saved:total('saved'),savingsCents:total('savingsCents'),
    blocked:results.some(r=>r.unplaced.length>0)};
}

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function printableCuts(plan){
  if(plan.blocked)throw Error('Resolve all unplaced panels before printing');
  let body='';
  for(const b of plan.results)for(const [i,s] of b.sheets.entries()){
    const mark='B'+b.number+' / '+(s.offcut?'Offcut '+escape(s.offcut):'Sheet '+(i+1));
    const label=mark+' · '+escape(b.material)+' · '+b.thicknessMm+' mm';
    body+='<section><h2>'+label+'</h2><p>'+s.width+' × '+s.height+' mm · trim '+b.stock.stockTrimMm+
      ' mm · kerf '+b.stock.stockKerfMm+' mm · '+(s.grain||!b.stock.stockAllowRotation?'rotation locked':'rotation allowed')+
      ' · Top-left origin. Verify stock and layout before cutting.</p>'+
      '<svg viewBox="0 0 '+s.width+' '+s.height+'">'+s.panels.map((p,j)=>
        '<rect x="'+p.x+'" y="'+p.y+'" width="'+p.width+'" height="'+p.height+'" fill="#d0e7dc" stroke="#234"/>'+
        '<text x="'+(p.x+p.width/2)+'" y="'+(p.y+p.height/2)+'" text-anchor="middle" font-size="'+Math.min(38,p.height*.6,p.width/3)+'">'+(j+1)+'</text>').join('')+
      '</svg><div>'+s.panels.map((p,j)=>'<article><b>'+label+' · #'+(j+1)+'</b><br>'+escape(p.cabinetName)+' / '+escape(p.part)+
        ' · '+escape(p.shortId||p.id)+'<br>'+p.width+' × '+p.height+' mm · '+(p.rotated?'rotated':'direct')+
        '<br>X '+p.x+' · Y '+p.y+' mm</article>').join('')+'</div></section>';
  }
  return '<!doctype html><meta charset="utf-8"><title>Cutting layouts</title><style>body{font:13px system-ui;color:#142c39}section+section{break-before:page}svg{width:100%;height:42vh;border:1px solid}div{display:flex;flex-wrap:wrap}article{width:30%;border:1px dashed;padding:1%;overflow-wrap:anywhere;break-inside:avoid}@page{size:A4 landscape}</style>'+body;
}
