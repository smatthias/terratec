import {installation,copyServices} from './installation.mjs';
import {validateProject} from './project.mjs';
import {roomEntries} from './project-rooms.mjs';
import {roomFootprint,placedRoomPoint} from './room-placement.mjs';
import {wallSegment} from './room-topology.mjs';
import {buildingQuantities} from './building-quantities.mjs';

export const studyLimit=2*1024*1024;
function check(value,min,max,label){
  if(!Number.isFinite(value)||value<min||value>max)throw Error(label+' must be '+min+'–'+max);
  return value;
}
export function storey(project,name){
  return {name,x:0,z:0,slab:0.2,risers:17,going:0.27,width:1,project:validateProject(project)};
}
export function newStudy(project){
  return {format:'terratec-building-study',version:1,levels:[storey(project,'Ground')],
    roof:{kind:'gable',pitch:30,overhang:0.3},waste:5};
}
export function duplicateLevel(study,index){
  if(!Number.isInteger(index)||!study.levels[index])throw Error('Choose a storey');
  if(study.levels.length>=12)throw Error('Up to 12 levels');
  const copy=JSON.parse(JSON.stringify(study.levels[index]));
  copyServices(copy);
  copy.name='Level '+(study.levels.length+1);
  study.levels.splice(index+1,0,copy);
}
export function alignLevel(study,index){
  if(!Number.isInteger(index)||index<1||index>=study.levels.length)throw Error('Choose an upper storey');
  const {levels}=buildingStudy(study),lower=levels[index-1].box,upper=levels[index].box;
  const level=study.levels[index];
  const x=check(level.x+lower.x-upper.x,-1000,1000,'X');
  const z=check(level.z+lower.z-upper.z,-1000,1000,'Z');
  Object.assign(level,{x,z});
}
export function editOpening(project,roomId,oldId,opening){
  const next=validateProject(project);
  const entry=roomEntries(next).find(r=>r.id===roomId);
  if(!entry||entry.room.locked)throw Error('Choose an unlocked room');
  const list=entry.room.openings;
  if(oldId){
    const i=list.findIndex(o=>o.id===oldId);
    if(i<0)throw Error('Opening not found');
    if(next.openingLinks?.some(l=>[l.a,l.b].some(e=>e.roomId===roomId&&e.openingId===oldId)))
      throw Error('Edit linked openings in the source project');
    if(opening)list[i]={...opening,id:oldId};
    else list.splice(i,1);
  }else list.push(opening);
  return validateProject(next);
}
function stair(level,rise){
  const n=check(level.risers,2,100,'Risers');
  if(!Number.isInteger(n))throw Error('Use whole risers');
  const going=check(level.going,0.05,2,'Tread going'),width=check(level.width,0.1,10,'Stair width');
  const run=(n-1)*going,step=rise/n;
  let path='M0 '+rise;
  for(let i=1;i<=n;i++)path+=' V'+(rise-i*step)+(i<n?' h'+going:'');
  return {rise,run,step,risers:n,going,width,treadArea:run*width,path};
}
function bounds(points){
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
  const x=Math.min(...xs),z=Math.min(...zs);
  return {x,z,width:Math.max(...xs)-x,depth:Math.max(...zs)-z};
}
function footprint(entry,level){
  const place=p=>({x:p.x+level.x,z:p.z+level.z});
  const outline=roomFootprint(entry).map(place);
  const openings=entry.room.openings.map(o=>{
    const w=wallSegment(entry.room,o.wall);
    const point=d=>place(placedRoomPoint({x:w.a.x+d*w.tx,z:w.a.z+d*w.tz},entry.placement));
    return {type:o.type,a:point(o.offset),b:point(o.offset+o.width)};
  });
  return {outline,openings,name:entry.name};
}
export function buildingStudy(input){
  if(input?.format!=='terratec-building-study'||input.version!==1||!Array.isArray(input.levels)||
      !input.levels.length||input.levels.length>12)throw Error('Expected a building study with 1–12 storeys');
  const waste=check(input.waste,0,100,'Allowance');
  let elevation=0;
  const levels=input.levels.map((l,i)=>{
    if(typeof l?.name!=='string'||!l.name.trim()||l.name.length>60)throw Error('Name each level (1–60 characters)');
    check(l.x,-1000,1000,'X');check(l.z,-1000,1000,'Z');check(l.slab,0,2,'Slab thickness');
    const project=validateProject(l.project),entries=roomEntries(project);
    const q=buildingQuantities(project),rooms=entries.map(e=>footprint(e,l));
    const box=bounds(rooms.flatMap(r=>r.outline));
    const height=Math.max(...entries.map(e=>e.room.height)),base=elevation;
    const flight=stair(l,height+l.slab);
    elevation+=height+(i<input.levels.length-1?l.slab:0);
    return {name:l.name,base,height,rooms,box,totals:q.totals,overlaps:q.overlaps,
      stair:i<input.levels.length-1?flight:null};
  });
  const {kind,pitch,overhang}=input.roof??{};
  if(!['flat','gable','mono'].includes(kind))throw Error('Choose a roof type');
  check(pitch,0,75,'Pitch');check(overhang,0,5,'Overhang');
  const box=levels.at(-1).box,width=box.width+2*overhang,depth=box.depth+2*overhang;
  const radians=kind==='flat'?0:pitch*Math.PI/180;
  const rise=Math.tan(radians)*width/(kind==='gable'?2:1);
  const roof={kind,x:box.x-overhang,z:box.z-overhang,width,depth,rise,
    area:width*depth/Math.cos(radians),peak:elevation+rise};
  const blocked=levels.some(l=>l.overlaps.length);
  const sum=key=>levels.reduce((n,l)=>n+l.totals[key],0);
  const totals={floor:blocked?null:sum('combinedFloorArea'),volume:blocked?null:sum('combinedInteriorVolume'),
    wallFaces:sum('netWallFaceArea'),doors:sum('logicalDoors'),windows:sum('logicalWindows'),
    treads:levels.reduce((n,l)=>n+(l.stair?.treadArea??0),0),
    slabVolume:blocked?null:levels.slice(0,-1).reduce((n,l,i)=>n+l.totals.combinedFloorArea*input.levels[i].slab,0)};
  const order={};
  for(const [key,n] of Object.entries({floor:totals.floor,wallFaces:totals.wallFaces,roof:roof.area,treads:totals.treads}))
    order[key]=n===null?null:n*(1+waste/100);
  return {levels,roof,blocked,totals,order,services:installation(input,levels),bounds:bounds(levels.flatMap(l=>l.rooms.flatMap(r=>r.outline)))};
}
export function studyText(input){
  const report=buildingStudy(input);
  const text=JSON.stringify({format:input.format,version:1,levels:input.levels,roof:input.roof,waste:input.waste,
    quantities:{services:report.services,units:'m, m², m³',totals:report.totals,order:report.order,roof:report.roof,
      levels:report.levels.map(({rooms,box,...l})=>l)}});
  if(new TextEncoder().encode(text).length>studyLimit)throw Error('Study exceeds 2 MiB');
  return text;
}
export function parseStudy(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>studyLimit)throw Error('Study exceeds 2 MiB');
  const input=JSON.parse(text);
  buildingStudy(input);
  const {format,version,roof,waste,levels}=input;
  return {format,version,roof,waste,levels:levels.map(l=>({...l,project:validateProject(l.project)}))};
}
