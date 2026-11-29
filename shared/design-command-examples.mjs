import {validateProject} from './project.mjs';
import {activeRoomId} from './project-rooms.mjs';
import {roomWalls,cornerIds} from './room-topology.mjs';
export const DESIGN_COMMAND_EXAMPLES=Object.freeze([
 {id:'cabinet',label:'Add a cabinet'},
 {id:'wall',label:'Move a wall'},
 {id:'opening',label:'Add a window'},
 {id:'point',label:'Lock a corner'},
 {id:'length',label:'Fix a wall length'},
 {id:'relationship',label:'Relate two walls'}
]);
// Examples use current identities, but remain editable proposals requiring preview.
export function designCommandExample(input,kind,itemId) {
 const project=validateProject(input),room=project.room,walls=roomWalls(room),wall=walls[0];let command,hint;
 if(kind==='cabinet'){
  if(typeof itemId!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(itemId)||room.furniture.some(i=>i.id===itemId))throw Error('Choose a unique example furniture ID');
  const x=room.outline.reduce((n,p)=>n+p.x,0)/room.outline.length,z=room.outline.reduce((n,p)=>n+p.z,0)/room.outline.length;
  command={op:'add-cabinet',item:{id:itemId,name:'Command cabinet',width:.6,depth:.4,height:Math.min(1.2,room.height),x,z}};hint='Cabinet starts at the corner-average centre. Adjust its size or position if preview reports a collision.';
 }else if(kind==='wall'){
  command={op:'move-wall',wall:wall.id,distance:.25};hint='Moves the first wall outward by 0.25 m. Check opening, furniture and constraint impacts in preview.';
 }else if(kind==='opening'){
  if(typeof itemId!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(itemId)||room.openings.some(i=>i.id===itemId))throw Error('Choose a unique example opening ID');
  if(wall.length<.3||room.height<.3)throw Error('Choose a larger room to try the window example');
  command={op:'add-opening',opening:{id:itemId,type:'window',wall:wall.id,offset:.05,width:Math.min(.9,wall.length-.1),height:Math.min(1,room.height-.15),sill:.1}};hint='Window uses the first wall. Adjust offset and size if another opening occupies this span.';
 }else if(kind==='point'){
  const corner=cornerIds(room).find(id=>!(room.constraints??[]).some(c=>c.type==='point'&&c.corner===id));if(!corner)throw Error('Every corner is already locked; explicitly unlock one before loading this example');
  command={op:'lock-point',corner};hint='Locks an unlocked corner at its current coordinates. No coordinates are guessed.';
 }else if(kind==='length'){
  const target=walls.find(w=>!(room.constraints??[]).some(c=>c.type==='length'&&c.wall===w.id));if(!target)throw Error('Every wall already has a fixed length; edit an existing set-length command instead');
  command={op:'set-length',wall:target.id,length:target.length};hint='Fixes the current wall length. Change the length in JSON to propose a geometry edit.';
 }else if(kind==='relationship'){
  let pair,best=Infinity;for(let a=0;a<walls.length;a++)for(let b=a+1;b<walls.length;b++)if(!(room.constraints??[]).some(c=>c.other&&[walls[a].id,walls[b].id].includes(c.wall)&&[walls[a].id,walls[b].id].includes(c.other))){const u=walls[a],v=walls[b],score=Math.min(Math.abs(u.tx*v.tz-u.tz*v.tx),Math.abs(u.tx*v.tx+u.tz*v.tz));if(score<best){best=score;pair=[u,v];}}
  if(!pair)throw Error('Every wall pair already has a relationship; edit an existing set-relationship command instead');
  const [a,b]=pair,parallel=Math.abs(a.tx*b.tz-a.tz*b.tx)<=Math.abs(a.tx*b.tx+a.tz*b.tz);
  command={op:'set-relationship',wall:a.id,other:b.id,relationship:parallel?'parallel':'perpendicular'};hint='Uses a wall pair without a saved relationship and the closer angle rule. The solver may move free corners or reject the proposal.';
 }else throw Error('Choose a command example');
 return {request:{version:1,units:'m',roomId:activeRoomId(project),commands:[command]},hint};
}
