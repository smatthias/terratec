import {moveWall,replaceWall,removeWall} from './room-construction.mjs';
import {endpointRequestRoom} from './endpoint-request.mjs';
import {validateProject} from './project.mjs';
import {withActiveRoom} from './project-rooms.mjs';
import {constraintKey} from './constraint-display.mjs';
import {setLengthConstraint,setAngleConstraint,constraintDiagnostics} from './room-constraints.mjs';
import {assertUnlocked} from './room-lock.mjs';
import {openingPositionChanges} from './opening-impact.mjs';
import {cornerIds} from './room-topology.mjs';
function replacementRoom(room,attempt){
 const segments=attempt.type==='wall-split'?attempt.segments:[attempt.segment];
 if(!Array.isArray(segments)||segments.length<(attempt.type==='wall-split'?2:1)||segments.length>8||segments.some(s=>!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['a','b'].includes(k))||[s.a,s.b].some(p=>!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['x','z'].includes(k))||![p.x,p.z].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1000))))throw Error('Expected captured wall lines with finite A/B coordinates');
 return replaceWall(room,attempt.wall,segments.map(s=>({a:{...s.a},b:{...s.b}})));
}
export function previewConstraintRepair(project,attempt,relaxedKeys){
 const source=validateProject(project);assertUnlocked(source.room,'repair constraints');
 const fields={length:['type','wall','length'],angle:['type','wall','other','relationship','degrees'],endpoints:['type','wall','points'],'wall-move':['type','wall','distance'],'wall-replace':['type','wall','segment'],'wall-split':['type','wall','segments'],'wall-remove':['type','wall']};
 if(!attempt||!Object.hasOwn(fields,attempt.type)||Object.keys(attempt).some(k=>!fields[attempt.type].includes(k)))throw Error('Choose a captured length, relationship, endpoint or wall construction edit');
 if(!Array.isArray(relaxedKeys)||!relaxedKeys.length||relaxedKeys.length>64||new Set(relaxedKeys).size!==relaxedKeys.length)throw Error('Choose one or more saved rules to relax');
 const saved=new Set((source.room.constraints??[]).map(constraintKey));if(relaxedKeys.some(key=>!saved.has(key)))throw Error('A chosen rule no longer exists');
 const room={...source.room,constraints:(source.room.constraints??[]).filter(c=>!relaxedKeys.includes(constraintKey(c)))},changed=attempt.type==='length'?setLengthConstraint(room,attempt.wall,attempt.length):attempt.type==='angle'?setAngleConstraint(room,attempt.wall,attempt.other,attempt.relationship,attempt.degrees):attempt.type==='endpoints'?endpointRequestRoom(room,attempt):attempt.type==='wall-move'?moveWall(room,attempt.wall,attempt.distance):attempt.type==='wall-remove'?removeWall(room,attempt.wall):replacementRoom(room,attempt),next=validateProject(withActiveRoom(source,changed)).room;
 const beforeCorners=new Map(cornerIds(source.room).map((id,i)=>[id,source.room.outline[i]])),afterCorners=new Map(cornerIds(next).map((id,i)=>[id,next.outline[i]]));
 const changes=[...new Set([...beforeCorners.keys(),...afterCorners.keys()])].flatMap(corner=>{const before=beforeCorners.get(corner),after=afterCorners.get(corner);return !before||!after||Math.hypot(before.x-after.x,before.z-after.z)>1e-9?[{corner,before:before?{...before}:null,after:after?{...after}:null}]:[];});
 return {sourceKey:JSON.stringify(project),attempt:{...attempt,...(attempt.type==='endpoints'?{points:attempt.points.map(p=>({...p}))}:attempt.type==='wall-split'?{segments:attempt.segments.map(s=>({a:{...s.a},b:{...s.b}}))}:attempt.type==='wall-replace'?{segment:{a:{...attempt.segment.a},b:{...attempt.segment.b}}}:{})},relaxedKeys:[...relaxedKeys],room:next,changes,openingChanges:openingPositionChanges(source.room,next),removedOpenings:source.room.openings.filter(o=>!next.openings.some(n=>n.id===o.id)).map(o=>({...o})),residuals:constraintDiagnostics(next)};
}
export function constraintRepairRoom(project,preview){
 if(!preview||preview.sourceKey!==JSON.stringify(project))throw Error('Project changed after repair preview; preview again');
 const fresh=previewConstraintRepair(project,preview.attempt,preview.relaxedKeys);if(JSON.stringify(fresh.room)!==JSON.stringify(preview.room))throw Error('Repair preview changed; preview again');return fresh.room;
}
