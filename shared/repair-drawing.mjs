import {openingPlacement} from './opening-impact.mjs';
// A single transform keeps both outlines and every opening in the same frame.
export function repairDrawing(source,preview){
 const all=[...source.outline,...preview.room.outline],minX=Math.min(...all.map(p=>p.x)),minZ=Math.min(...all.map(p=>p.z)),spanX=Math.max(...all.map(p=>p.x))-minX,spanZ=Math.max(...all.map(p=>p.z))-minZ,scale=Math.min(220/Math.max(spanX,.1),120/Math.max(spanZ,.1)),point=p=>({x:10+(p.x-minX)*scale,y:10+(p.z-minZ)*scale}),path=points=>points.map(p=>{const q=point(p);return q.x+','+q.y;}).join(' ');
 const marker=(id,type,state,placement)=>({id,type,state,a:point(placement.a),b:point(placement.b),centre:point(placement.centre)});
 const openings=preview.openingChanges.flatMap(c=>[marker(c.id,c.type,'saved',c.before),marker(c.id,c.type,'proposed',c.after)]);
 for(const o of preview.removedOpenings)openings.push(marker(o.id,o.type,'removed',openingPlacement(source,o)));
 return {before:path(source.outline),after:path(preview.room.outline),openings};
}
