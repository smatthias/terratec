import {validateProject} from './project.mjs';
import {activeRoomId,withActiveRoom} from './project-rooms.mjs';
import {validateOpenings} from './openings.mjs';
import {validateFurniture} from './furniture.mjs';
import {moveWall,replaceWall,removeWall} from './room-construction.mjs';
import {togglePointConstraint,setLengthConstraint,setAngleConstraint,constraintDiagnostics} from './room-constraints.mjs';
import {constraintKey} from './constraint-display.mjs';
import {roomWalls,cornerIds} from './room-topology.mjs';
import {openingPositionChanges} from './opening-impact.mjs';
import {assertUnlocked,checkRoomEdit} from './room-lock.mjs';
export const MAX_COMMAND_BYTES=32768,MAX_DESIGN_COMMANDS=20;
const copy=value=>JSON.parse(JSON.stringify(value));
const keys=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw Error('Unexpected command fields');};
const id=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(value))throw Error('Choose a valid furniture ID');};
const number=value=>{if(typeof value!=='number'||!Number.isFinite(value))throw Error('Command coordinates and dimensions must be finite numbers');};
export function prepareDesignCommands(input,text) {
  try{return prepareCommands(input,text);}catch(error){
    error.designCommandDiagnostic??={stage:'request',message:error.message};throw error;
  }
}
function prepareCommands(input,text) {
  if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_COMMAND_BYTES)throw Error('Design command input exceeds 32 KiB');
  let request;try{request=JSON.parse(text);}catch{throw Error('Enter valid command JSON');}
  keys(request,['version','units','roomId','commands']);
  if(request.version!==1||request.units!=='m')throw Error('Use command version 1 and units m');
  const before=validateProject(input);
  if(request.roomId!==activeRoomId(before))throw Error('Commands must target the current active room');
  if(!Array.isArray(request.commands)||!request.commands.length||request.commands.length>MAX_DESIGN_COMMANDS)throw Error('Provide 1–20 design commands');
  let room=copy(before.room);
  for(const [index,command] of request.commands.entries())try {
    const op=command?.op;
    if(op==='move-wall') {
      keys(command,['op','wall','distance']);number(command.distance);room=moveWall(room,command.wall,command.distance);
    }else if(op==='remove-wall') {
      keys(command,['op','wall']);room=removeWall(room,command.wall);
    }else if(op==='replace-wall') {
      keys(command,['op','wall','segments']);
      if(!Array.isArray(command.segments)||command.segments.length<1||command.segments.length>8)throw Error('Replace a wall with 1–8 lines');
      for(const segment of command.segments){keys(segment,['a','b']);for(const point of [segment.a,segment.b]){keys(point,['x','z']);number(point.x);number(point.z);}}
      room=replaceWall(room,command.wall,command.segments);
    }else if(op==='lock-point'||op==='unlock-point') {
      keys(command,['op','corner']);
      const exists=(room.constraints??[]).some(c=>c.type==='point'&&c.corner===command.corner);
      if(op==='lock-point'&&exists)throw Error('Point is already locked');
      if(op==='unlock-point'&&!exists)throw Error('Point is not locked');
      room=validateProject(withActiveRoom(before,togglePointConstraint(room,command.corner))).room;
    }else if(op==='set-length'||op==='remove-length') {
      keys(command,op==='set-length'?['op','wall','length']:['op','wall']);
      if(op==='set-length')number(command.length);
      if(op==='remove-length'&&!(room.constraints??[]).some(c=>c.type==='length'&&c.wall===command.wall))throw Error('Wall has no fixed length');
      room=validateProject(withActiveRoom(before,setLengthConstraint(room,command.wall,op==='set-length'?command.length:null))).room;
    }else if(op==='set-relationship'||op==='remove-relationship') {
      keys(command,op==='set-relationship'?['op','wall','other','relationship']:['op','wall','other']);
      if(op==='set-relationship'&&!['parallel','perpendicular'].includes(command.relationship))throw Error('Choose parallel or perpendicular');
      const existing=(room.constraints??[]).find(c=>c.other&&((c.wall===command.wall&&c.other===command.other)||(c.wall===command.other&&c.other===command.wall)));
      if(op==='remove-relationship'&&!existing)throw Error('Wall pair has no saved relationship');
      assertUnlocked(room,'change wall angles');
      if(op==='remove-relationship'||existing?.type!==command.relationship)room=validateProject(withActiveRoom(before,setAngleConstraint(room,command.wall,command.other,op==='set-relationship'?command.relationship:null))).room;
    }else if(op==='add-opening'||op==='update-opening') {
      assertUnlocked(room,'edit openings');keys(command,['op','opening']);
      keys(command.opening,['id','type','wall','offset','width','height','sill','hinge','swing']);
      if(command.opening.type!=='door'&&('hinge' in command.opening||'swing' in command.opening))throw Error('Only doors accept hinge and swing');
      const index=room.openings.findIndex(opening=>opening.id===command.opening.id);
      if(op==='add-opening'&&index>=0)throw Error('Opening ID already exists');
      if(op==='update-opening'&&index<0)throw Error('Opening ID not found');
      const openings=copy(room.openings);
      if(op==='add-opening')openings.push(command.opening);else openings[index]=command.opening;
      room.openings=validateOpenings(openings,room,room.height);
    }else if(op==='remove-opening') {
      assertUnlocked(room,'remove openings');keys(command,['op','id']);
      if(typeof command.id!=='string'||!room.openings.some(opening=>opening.id===command.id))throw Error('Opening ID not found');
      room.openings=room.openings.filter(opening=>opening.id!==command.id);
    }else if(op==='add-cabinet') {
      keys(command,['op','item']);keys(command.item,['id','name','width','depth','height','x','z','rotation','thickness','shelves','material']);
      id(command.item.id);if(room.furniture.some(item=>item.id===command.item.id))throw Error('Furniture ID already exists');
      const item={type:'cabinet',rotation:0,thickness:.018,shelves:1,material:'oak',...command.item};
      room.furniture.push(validateFurniture([item],room.outline,room.height)[0]);
    }else {
      const operations={move:['op','id','x','z'],rotate:['op','id','rotation'],rename:['op','id','name'],remove:['op','id']},fields=Object.hasOwn(operations,op)?operations[op]:null;
      if(!fields)throw Error('Supported operations: add-cabinet, move, rotate, rename, remove, move-wall, replace-wall, remove-wall, add-opening, update-opening, remove-opening, lock-point, unlock-point, set-length, remove-length, set-relationship, remove-relationship');
      keys(command,fields);id(command.id);const i=room.furniture.findIndex(item=>item.id===command.id);if(i<0)throw Error('Furniture ID not found');
      if(op==='remove')room.furniture.splice(i,1);
      if(op==='move'){number(command.x);number(command.z);room.furniture[i]={...room.furniture[i],x:command.x,z:command.z};}
      if(op==='rotate'){number(command.rotation);if(command.rotation<0||command.rotation>=360)throw Error('Rotation must be from 0 up to 360 degrees');room.furniture[i]={...room.furniture[i],rotation:command.rotation};}
      if(op==='rename'){if(typeof command.name!=='string'||!command.name.trim()||command.name.trim().length>60)throw Error('Furniture names need 1–60 characters');room.furniture[i]={...room.furniture[i],name:command.name.trim()};}
    }
  }catch(error){
    const wrapped=new Error('Command '+(index+1)+': '+error.message);
    const label=value=>typeof value==='string'?value.slice(0,80):null;
    wrapped.designCommandDiagnostic={stage:'command',index:index+1,operation:label(command?.op),target:label(command?.wall??command?.corner??command?.id??command?.opening?.id??command?.item?.id),message:error.message,...(error.constraintDiagnostic?{constraintDiagnostic:error.constraintDiagnostic}:{})};
    throw wrapped;
  }
  let next;
  try{next=validateProject(withActiveRoom(before,room));checkRoomEdit(before.room,next.room);
    if(JSON.stringify(before.room)===JSON.stringify(next.room))throw Error('The batch makes no change');
  }catch(error){error.designCommandDiagnostic={stage:'batch',message:error.message};throw error;}
  const ids=new Set([...before.room.furniture.map(i=>i.id),...next.room.furniture.map(i=>i.id)]),changes=[];
  for(const id of ids){const a=before.room.furniture.find(i=>i.id===id),b=next.room.furniture.find(i=>i.id===id);if(JSON.stringify(a)!==JSON.stringify(b))changes.push({id,action:!a?'add':!b?'remove':'update',before:a??null,after:b??null});}
  const oldWalls=new Map(roomWalls(before.room).map(w=>[w.id,w])),newWalls=new Map(roomWalls(next.room).map(w=>[w.id,w]));
  const wallChanges=[...new Set([...oldWalls.keys(),...newWalls.keys()])].flatMap(id=>{const a=oldWalls.get(id),b=newWalls.get(id);return !a||!b||['a','b'].some(k=>Math.hypot(a[k].x-b[k].x,a[k].z-b[k].z)>1e-9)?[{id,action:!a?'new':!b?'retired':'update',before:a?{a:a.a,b:a.b}:null,after:b?{a:b.a,b:b.b}:null}]:[];});
  const oldCorners=cornerIds(before.room),newCorners=cornerIds(next.room),retiredCorners=oldCorners.filter(c=>!newCorners.includes(c)),addedCorners=newCorners.filter(c=>!oldCorners.includes(c));
  const removedOpenings=before.room.openings.filter(opening=>!next.room.openings.some(current=>current.id===opening.id));
  const openingIds=new Set([...before.room.openings.map(o=>o.id),...next.room.openings.map(o=>o.id)]);
  const openingEdits=[...openingIds].flatMap(id=>{const a=before.room.openings.find(o=>o.id===id),b=next.room.openings.find(o=>o.id===id);return JSON.stringify(a)!==JSON.stringify(b)?[{id,action:!a?'add':!b?'remove':'update',before:a??null,after:b??null}]:[];});
  const oldRules=new Map((before.room.constraints??[]).map(c=>[constraintKey(c),c])),newRules=new Map((next.room.constraints??[]).map(c=>[constraintKey(c),c]));
  const constraintChanges=[...new Set([...oldRules.keys(),...newRules.keys()])].flatMap(key=>{const a=oldRules.get(key),b=newRules.get(key);return JSON.stringify(a)!==JSON.stringify(b)?[{key,action:!a?'add':!b?'remove':'update',before:a??null,after:b??null}]:[];});
  return {constraintChanges,constraintResiduals:constraintDiagnostics(next.room),openingEdits,wallChanges,retiredCorners,addedCorners,removedOpenings,openingChanges:openingPositionChanges(before.room,next.room),sourceKey:JSON.stringify(input),resultKey:JSON.stringify(next),request,count:request.commands.length,changes,room:next.room};
}
export function applyPreparedDesignCommands(project,prepared) {
  if(JSON.stringify(project)!==prepared?.sourceKey)throw Error('Project changed after preview; preview the commands again');
  const checked=prepareDesignCommands(project,JSON.stringify(prepared.request));
  if(checked.resultKey!==prepared.resultKey)throw Error('Commands changed after preview; preview again');
  return validateProject(withActiveRoom(project,checked.room));
}
