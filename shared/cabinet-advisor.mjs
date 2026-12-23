const clone=value=>JSON.parse(JSON.stringify(value));
export const priorities={balanced:[40,30,20,10],cost:[100,0,0,0],stock:[10,60,25,5],simplicity:[10,10,10,70]};
const metrics=['cents','sheets','area','operations'];
function variants(recipe){
  const list=[],seen=new Set();
  function add(label,edit){
    const r=clone(recipe);
    edit(r);
    const key=JSON.stringify([r.pitch,r.bays]);
    if(!seen.has(key)){seen.add(key);list.push({label,recipe:r});}
  }
  add('Current design',()=>{});
  if(recipe.bays.length>1){
    add('Equal bay widths',r=>r.bays.forEach(b=>b.weight=1));
    add('Reverse bay order',r=>r.bays.reverse());
    recipe.bays.forEach((_,i)=>add('Give bay '+(i+1)+' twice the width of each other bay',r=>
      r.bays.forEach((b,j)=>b.weight=i===j?2:1)));
  }
  recipe.bays.forEach((b,i)=>{
    if(!['single','double'].includes(b.kind))return;
    const kind=b.kind==='single'?'double':'single';
    add('Bay '+(i+1)+' · '+kind+' door layout',r=>r.bays[i].kind=kind);
  });
  if(recipe.pitch&&recipe.bays.some(b=>b.kind!=='open'))add('Replace pulls with single knobs',r=>r.pitch=0);
  return list;
}
export function compareCabinets(input,goal,generate){
  if(!Object.hasOwn(priorities,goal))throw Error('Choose a comparison priority');
  const source=JSON.stringify(input),rows=[],rejected=[];
  for(const [id,variant] of variants(JSON.parse(source)).entries()){
    const {recipe,label}=variant;
    try{
      const p=generate(recipe);
      const widths=p.layout.map(b=>+b.width.toFixed(3));
      const area=p.panels.reduce((sum,b)=>sum+b.length*b.width,0)/1e6;
      rows.push({id,label,recipe,cents:p.totalCents,sheets:p.costs.find(c=>c.key==='sheet').quantity,
        area:+area.toFixed(6),operations:p.panels.length+p.holes,holes:p.holes,panels:p.panels.length,
        widths,cam:!!p.design,warnings:p.warnings});
    }catch(e){
      if(!id)throw e;
      rejected.push({label,reason:e.message});
    }
  }
  const weights=priorities[goal],base=rows[0];
  const minima=metrics.map(key=>Math.min(...rows.map(r=>r[key])));
  for(const row of rows){
    row.score=+metrics.reduce((sum,key,i)=>sum+weights[i]*(row[key]?minima[i]/row[key]:1),0).toFixed(3);
    row.delta=Object.fromEntries(metrics.map(key=>[key,+(row[key]-base[key]).toFixed(6)]));
  }
  rows.sort((a,b)=>(goal==='cost'?a.cents-b.cents:b.score-a.score)||a.id-b.id);
  return {source,goal,rows,rejected};
}
export function approveCabinet(input,report,id,generate){
  if(JSON.stringify(input)!==report.source)throw Error('Design changed. Compare again.');
  const checked=compareCabinets(input,report.goal,generate).rows.find(r=>r.id===id);
  if(!id||!checked||JSON.stringify(checked)!==JSON.stringify(report.rows.find(r=>r.id===id)))
    throw Error('Review a current alternative first');
  return checked.recipe;
}
export function checkAdvice(report,choice){
  if(!choice||Object.keys(choice).length!==2||!report.rows.some(r=>r.id===choice.id)||
    typeof choice.reason!=='string'||!choice.reason.trim()||choice.reason.length>600)
    throw Error('Invalid cabinet review');
  return {id:choice.id,reason:choice.reason};
}
export function readAdvice(report,text){
  if(typeof text!=='string'||text.length>65536)throw Error('Review too large');
  const value=JSON.parse(text);
  if(value?.format!=='terratec-cabinet-review'||value.version!==1||value.source!==report.source||value.goal!==report.goal)
    throw Error('Review does not match the current plan and priority');
  return checkAdvice(report,value.choice);
}
