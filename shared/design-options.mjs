import {validateProject} from './project.mjs';
import {activeRoomId} from './project-rooms.mjs';
import {prepareDesignCommands} from './design-commands.mjs';
import {autoArrange} from './furniture-autoarrange.mjs';
import {cabinetBom} from './cabinet-parts.mjs';

// Illustrative EUR per square metre of 18 mm panel, replaceable at review.
export const sampleRates=Object.freeze({birch:32,oak:48,white:24});

function parseEdit(line){
  let match=line.match(/^set ([a-z0-9-]+) (?:length )?to (\d+(?:\.\d+)?)\s*(mm|cm|m)$/);
  if(match)return {op:'set-length',wall:match[1],length:Number(match[2])/{mm:1000,cm:100,m:1}[match[3]]};
  match=line.match(/^set ([a-z0-9-]+) and ([a-z0-9-]+) to (\d+(?:\.\d+)?)\s*(?:°|degrees?)$/);
  if(match)return {op:'set-angle',wall:match[1],other:match[2],degrees:Number(match[3])};
  match=line.match(/^make ([a-z0-9-]+) and ([a-z0-9-]+) equal(?: length)?$/);
  if(match)return {op:'equal-length',wall:match[1],other:match[2]};
  throw Error('Use a displayed instruction pattern and an existing wall ID');
}

export function designOptions(input,instruction,rates=sampleRates){
  if(typeof instruction!=='string'||instruction.length>500)throw Error('Use up to 500 characters');
  const project=validateProject(input),room=project.room;
  function preview(commands){
    const text=JSON.stringify({version:1,units:'m',roomId:activeRoomId(project),commands},null,2);
    const result=prepareDesignCommands(project,text);
    return {text,room:result.room,changed:result.wallChanges.length};
  }
  const line=instruction.trim().toLowerCase().replace(/\s+/g,' ');
  const layout=line.match(/^add ([1-6]) (?:(oak|birch|white) )?cabinets?(?: (\d{3,4}) x (\d{3,4}) x (\d{3,4}) mm)?$/);
  if(!layout)return [{...preview(line.split(/\s*;\s*/).map(parseEdit)),label:'Wall edits'}];
  const count=Number(layout[1]),materials=layout[2]?[layout[2]]:Object.keys(sampleRates);
  const [width,depth,height]=layout[3]?layout.slice(3).map(n=>Number(n)/1000):[.8,.5,.9];
  if(Math.min(width,depth,height)<.2||height>room.height||room.furniture.length+count>64)throw Error('Check cabinet size, ceiling height and remaining furniture capacity');
  if(room.width>30||room.depth>30)throw Error('Layout comparison supports rooms up to 30 m per side');
  for(const key of materials)if(!Number.isFinite(rates[key])||rates[key]<0||rates[key]>10000)throw Error('Enter panel rates between 0 and 10000 EUR/m²');
  const ids=new Set(room.furniture.map(f=>f.id));
  const items=Array.from({length:count},(_,i)=>{
    let n=i+1;while(ids.has('layout-'+n))n++;
    const id='layout-'+n;ids.add(id);
    return {id,name:'Cabinet '+(i+1),type:'cabinet',width,depth,height,rotation:0,thickness:.018,shelves:1,material:materials[0]};
  });
  const results=[],seen=new Set();
  // Seed the existing clearance-aware planner from opposite corners.
  for(const anchor of [room.outline[0],room.outline[Math.floor(room.outline.length/2)]]){
    const furniture=room.furniture.concat(items.map(item=>({...item,x:anchor.x,z:anchor.z})));
    let plan;
    try{plan=autoArrange({...room,furniture},items.map(i=>i.id));}
    catch(error){if(!error.message.startsWith('Not enough free floor space'))throw error;continue;}
    if(plan.unplaced.length)continue;
    const added=plan.room.furniture.slice(-count);
    const key=JSON.stringify(added.map(i=>[i.x,i.z,i.rotation]).sort());
    if(seen.has(key))continue;
    seen.add(key);
    for(const material of materials){
      const commands=added.map(({id,name,x,z,rotation})=>({op:'add-cabinet',item:{id,name,x,z,rotation,width,depth,height,material}}));
      const result=preview(commands);
      const area=result.room.furniture.slice(-count).reduce((sum,item)=>sum+cabinetBom(item).blankArea,0);
      results.push({...result,label:'Layout '+seen.size+' · '+material,area,cents:Math.round(area*rates[material]*100)});
    }
  }
  if(!results.length)throw Error('No complete wall layout found. Try fewer or narrower cabinets.');
  return results.sort((a,b)=>a.cents-b.cents);
}
