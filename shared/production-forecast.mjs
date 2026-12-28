export const defaults={minimum:150,setup:5,handling:2,seconds:10,speed:3,hourly:45};
const limits={minimum:10000,setup:1440,handling:1440,seconds:3600,speed:1000,hourly:10000};
export function settings(values){
  const rates={};
  for(const [key,max] of Object.entries(limits)){
    const value=values[key];
    if(!Number.isFinite(value)||value<(key==='minimum'?1:key==='speed'?0.01:0)||value>max)
      throw Error('Check '+key+' (maximum '+max+')');
    rates[key]=value;
  }
  return rates;
}
const keep=(r,min)=>Math.min(r.width,r.height)>=min;
function metrics(sheets,rates){
  let usable=0,cuts=0,mm=0;
  for(const s of sheets){
    cuts+=s.cuts;mm+=s.cutMm;
    for(const r of s.free)if(keep(r,rates.minimum))usable+=r.width*r.height;
  }
  const minutes=sheets.length*rates.handling+cuts*rates.seconds/60+mm/1000/rates.speed;
  return {minutes,usable,cuts,mm};
}
export function forecast(plan,values){
  const rates=settings(values);
  if(plan.blocked)throw Error('Resolve unplaced panels before forecasting');
  let minutes=0,scrap=0,usable=0,cuts=0,mm=0,material=0,loads=0;
  for(const b of plan.results){
    const m=metrics(b.sheets,rates);
    minutes+=m.minutes+(b.sheets.length?rates.setup:0);
    loads+=b.sheets.length;cuts+=m.cuts;mm+=m.mm;
    usable+=m.usable;scrap+=Math.max(0,b.unused-m.usable);
    if(b.purchased&&b.priceCents===null)material=null;
    else if(material!==null)material+=b.purchased*b.priceCents;
  }
  const labour=Math.round(minutes*rates.hourly*100/60);
  return {minutes,loads,cuts,mm,scrap,usable,material,labour,total:material===null?null:material+labour};
}
export function compareProduction(run,values){
  const rates=settings(values);
  return ['Purchases','Scrap','Time'].map((label,i)=>{
    const plan=run(i===0?undefined:c=>{
      const m=metrics(c.sheets,rates);
      return i===1?Math.max(0,c.unused-m.usable):m.minutes;
    });
    return {label,plan,estimate:plan.blocked?null:forecast(plan,rates)};
  });
}
export function remnants(plan,minimum){
  if(plan.blocked)throw Error('Cannot return stock from an incomplete plan');
  const rows=[];
  for(const [i,b] of plan.results.entries())for(const [j,s] of b.sheets.entries()){
    for(const [k,r] of s.free.entries())if(keep(r,minimum)){
      rows.push({key:[i,j,k].join('-'),batch:b.number,source:s.offcut??'Sheet '+(j+1),
        material:b.materialId,thickness:b.thickness,grain:s.grain||!b.stock.stockAllowRotation,
        x:r.x,y:r.y,width:r.width,height:r.height});
    }
  }
  return rows;
}
// Only confirmed, measured pieces may enter inventory. Parent checks storage version on write.
export function reconcile(items,plan,minimum,entries,confirmed){
  if(!confirmed)throw Error('Confirm actual stock use first');
  const available=new Map(remnants(plan,minimum).map(r=>[r.key,r]));
  const labels=new Set(items.map(r=>r.id.toLowerCase()));
  const next=items.filter(r=>!plan.usedOffcuts.includes(r.id));
  if(items.length-next.length!==plan.usedOffcuts.length)throw Error('Reload inventory and compare again');
  for(const entry of entries){
    const r=available.get(entry.key);
    if(!r)throw Error('Invalid or repeated remnant');
    available.delete(entry.key);
    const {width,height}=entry,id=entry.id.trim();
    if(!id||labels.has(id.toLowerCase())||id.length>60)throw Error('Give each remnant a new unique label');
    if(![width,height].every(Number.isFinite)||width<1||height<1||width>r.width||height>r.height)
      throw Error('Enter measured dimensions within the remaining rectangle');
    labels.add(id.toLowerCase());
    next.push({id,width,height,material:r.material,thickness:r.thickness,grain:r.grain});
  }
  if(next.length>100)throw Error('Keep at most 100 offcuts');
  return next;
}
