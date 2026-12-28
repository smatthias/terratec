import {optimizeCuts,stockKey} from './cutting-optimizer.mjs';

export const libraryKey='terratec.profile-tools.v1';
export function validateTool(t){
  if(typeof t?.name!=='string'||!t.name.trim()||t.name.length>60)throw Error('Name the cutter (up to 60 characters)');
  const tool={name:t.name.trim()};
  for(const [key,min,max] of [['diameter',1,10],['step',0.1,25],['feed',1,100000]]){
    if(!Number.isFinite(t[key])||t[key]<min||t[key]>max)throw Error('Check '+key+' ('+min+'–'+max+')');
    tool[key]=t[key];
  }
  return tool;
}
export function toolLibrary(raw){
  const list=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(list)||list.length>50)throw Error('Store up to 50 cutter presets');
  const tools=list.map(validateTool);
  if(new Set(tools.map(t=>t.name.toLowerCase())).size!==tools.length)throw Error('Use distinct preset names');
  return tools;
}
export function writeTools(storage,previous,items){
  const raw=JSON.stringify(toolLibrary(JSON.stringify(items)));
  if(storage.getItem(libraryKey)!==previous)throw Error('Tool library changed. Reload first.');
  storage.setItem(libraryKey,raw);
  return raw;
}

// The perimeter of an exterior parallel curve on a convex core increases
// by 2π times the cutter radius, including the turns around chamfers.
export function passPlan(panel,profile,input){
  const tool=validateTool(input);
  const {length,width,thickness}=panel;
  if(![length,width,thickness].every(n=>Number.isFinite(n)&&n>0)||thickness>25)
    throw Error('Check panel dimensions');
  const mm=(profile?.perimeter??2*(length+width))+Math.PI*tool.diameter;
  const depths=Array.from({length:Math.ceil(thickness/tool.step)},(_,i)=>Math.min(thickness,(i+1)*tool.step));
  return {mm,depths,minutes:mm*depths.length/tool.feed};
}

export function productionPlan(preview,recipe,stock,input,offcuts){
  const tool=validateTool(input);
  if(stock.stock.stockTrimMm!==tool.diameter||stock.stock.stockKerfMm!==2*tool.diameter)
    throw Error('Refresh cutter clearance');
  const batch={number:1,material:recipe.material,materialLabel:recipe.material,
    thickness:recipe.thickness/1000,panelCount:preview.panels.length,layout:stock};
  const prices={[stockKey(batch)]:Math.round(recipe.rates.sheet*100)};
  const fresh=optimizeCuts([batch],{prices}).results[0];
  const comparison=optimizeCuts([batch],{offcuts,prices});
  const result=comparison.results[0];
  if(comparison.blocked)return {blocked:true,missing:result.unplaced.map(p=>p.name)};
  const panels=new Map(preview.panels.map(p=>[p.id,p]));
  const shapes=new Map(preview.profiles.map(p=>[p.panel,p]));
  const sequence=[];
  let minutes=0,travel=0;
  for(const [i,sheet] of result.sheets.entries()){
    const source=sheet.offcut?'Offcut '+sheet.offcut:'Stock '+(i+1);
    const sorted=[...sheet.panels].sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id));
    const jobs=sorted.map(p=>{
      const part=panels.get(p.id);
      if(!part||!panels.delete(p.id))throw Error('Unexpected panel in cutting layout');
      return {part,id:p.id,name:part.name,x:p.x,y:p.y,rotated:p.rotated};
    });
    for(const face of ['B','A']){
      const drills=jobs.flatMap(({part,name})=>{
        const count=part.features.filter(f=>f.face===face).length;
        return count?[{name,count}]:[];
      });
      if(drills.length)sequence.push({source,stage:'Drill '+face,drills});
    }
    for(const {part,...job} of jobs){
      const plan=passPlan(part,shapes.get(part.id),tool);
      minutes+=plan.minutes;
      travel+=plan.mm*plan.depths.length;
      sequence.push({source,stage:'Profile',...job,...plan});
    }
  }
  if(panels.size)throw Error('Incomplete panel sequence');
  return {blocked:false,tool,sequence,minutes,travel,purchased:result.purchased,
    offcuts:comparison.usedOffcuts,price:result.priceCents,cost:result.purchased*result.priceCents,
    freshCost:fresh.unplaced.length?null:fresh.purchased*result.priceCents,
    baselineCost:result.baselineBlocked?null:result.baseline*result.priceCents};
}
