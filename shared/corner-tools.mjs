import {moveCorners,snapPoint} from './geometry.mjs';
import {cornerPoint} from './room-topology.mjs';

// Pin every selected corner in one solve. Snapping the offset preserves spacing.
export function transformCorners(room,ids,operation,{x=0,z=0,grid=0}={}){
  if(ids.length<2||new Set(ids).size!==ids.length) throw Error('Select at least two distinct corners');
  const points=ids.map(id=>({...cornerPoint(room,id)}));
  if(operation==='move'){
    const delta=snapPoint({x,z},grid===0?1:grid,grid!==0);
    for(const p of points){p.x+=delta.x;p.z+=delta.z;}
  }else if(['align-x','align-z','mirror-x','mirror-z'].includes(operation)){
    const axis=operation.at(-1),mirror=operation.startsWith('mirror');
    if(mirror&&!Number.isFinite(({x,z})[axis])) throw Error('Enter a finite symmetry axis');
    if(mirror&&ids.length!==2) throw Error('Select two corners for symmetry');
    for(const p of points.slice(1)){
      p[axis]=mirror?2*({x,z}[axis])-points[0][axis]:points[0][axis];
      if(mirror){
        const along=axis==='x'?'z':'x';
        p[along]=points[0][along];
      }
    }
  }else throw Error('Unknown corner operation');
  return {...room,outline:moveCorners(room,Object.fromEntries(ids.map((id,i)=>[id,points[i]])),1,false)};
}
