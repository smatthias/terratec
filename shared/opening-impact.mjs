import {wallSegment} from './room-topology.mjs';
// Compare retained openings by identity, including world orientation: a rotated
// wall can leave the centre fixed while moving both ends of the opening.
export function openingPlacement(room,opening){const wall=wallSegment(room,opening.wall),point=along=>({x:wall.a.x+wall.tx*along,z:wall.a.z+wall.tz*along});return {wall:opening.wall,offset:opening.offset,a:point(opening.offset),b:point(opening.offset+opening.width),centre:point(opening.offset+opening.width/2)};}
export function openingPositionChanges(before,after){
 const current=new Map(after.openings.map(o=>[o.id,o]));
 return before.openings.flatMap(opening=>{const next=current.get(opening.id);if(!next)return [];const a=openingPlacement(before,opening),b=openingPlacement(after,next),moved=['a','b'].some(key=>Math.hypot(a[key].x-b[key].x,a[key].z-b[key].z)>1e-9);return a.wall!==b.wall||Math.abs(a.offset-b.offset)>1e-9||moved?[{id:opening.id,type:opening.type,before:a,after:b}]:[];});
}
