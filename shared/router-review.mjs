import {fixtureApplies} from './machine-limits.mjs';

// Nominal standard-kit comparison only. Travel is a span, not a G54 Z offset.
export const router=Object.freeze({name:'Genmitsu 4040-PRO',x:400,y:400,z:78,feed:2000,rpm:9000});
const eps=1e-7;
export function pointAt(move,t){
  const {a,b,arc}=move;
  if(t<=0)return a;
  if(t>=1)return b;
  const z=a.z+(b.z-a.z)*t;
  if(!arc)return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z};
  const angle=arc.start+arc.turn*t;
  return {x:arc.x+arc.r*Math.cos(angle),y:arc.y+arc.r*Math.sin(angle),z};
}

export function reviewRouter(program,cam,rapid){
  if(!Number.isFinite(rapid)||rapid<1||rapid>100000)throw Error('Enter a rapid estimate from 1 to 100000 mm/min');
  const {lengthMm:w,widthMm:h,thicknessMm:depth}=program.sheet;
  const origin=cam.machine?{x:cam.machine.offsetX,y:cam.machine.offsetY}:{x:(router.x-w)/2,y:(router.y-h)/2};
  const fixtures=(cam.machine?.fixtures??[]).filter(f=>fixtureApplies(f,program));
  const warnings=[],moves=[],tools=[];
  const outside=(x,y,X,Y)=>x+origin.x< -eps||y+origin.y< -eps||X+origin.x>router.x+eps||Y+origin.y>router.y+eps;
  if(outside(0,0,w,h))warnings.push('Panel exceeds nominal XY area');
  for(const f of fixtures)if(outside(f.x,f.y,f.x+f.width,f.y+f.height))warnings.push('Fixture outside nominal XY area · '+f.id);
  let a={x:0,y:0,z:cam.safeZ},low=0,high=cam.safeZ,seconds=0,feedSeconds=0;
  let priorSpan=false;
  for(const block of program.blocks){
    const tool=block.tool,r=tool.diameter/2;
    const group={number:tool.number,operation:block.operation,start:moves.length,seconds:0,feedSeconds:0};
    tools.push(group);
    for(const m of block.moves){
      if(moves.length>=100000)throw Error('Review supports up to 100000 moves per face');
      const b={x:m.x,y:m.y,z:m.z},problems=[];
      const speed=m.g===0?rapid:m.f;
      if(![0,1,2,3].includes(m.g)||![b.x,b.y,b.z,r,speed].every(Number.isFinite)||speed<=0||r<=0)
        throw Error('Invalid CAM move');
      let arc=null,xy=Math.hypot(b.x-a.x,b.y-a.y);
      let x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),X=Math.max(a.x,b.x),Y=Math.max(a.y,b.y);
      if(m.g===2||m.g===3){
        // TerraTec boring moves are complete circles, including helical descents.
        const radius=Math.hypot(m.i,m.j),cx=a.x+m.i,cy=a.y+m.j;
        if(!Number.isFinite(radius)||radius<=0||xy>eps)throw Error('Expected a complete CAM bore circle');
        arc={x:cx,y:cy,r:radius,start:Math.atan2(-m.j,-m.i),turn:(m.g===2?-2:2)*Math.PI};
        xy=2*Math.PI*radius;
        x=cx-radius;X=cx+radius;y=cy-radius;Y=cy+radius;
      }
      low=Math.min(low,b.z);high=Math.max(high,b.z);
      if(high-low>router.z+eps&&!priorSpan){problems.push('Z span exceeds nominal travel');priorSpan=true;}
      if(outside(x-r,y-r,X+r,Y+r))problems.push('Cutter outside XY area');
      if(m.g&&m.f>router.feed)problems.push('Feed above reference');
      if(m.g&&tool.rpm>router.rpm)problems.push('RPM above reference');
      if(m.g===0&&xy>eps&&Math.min(a.z,b.z)<0)problems.push('Lateral rapid below stock surface');
      for(const f of fixtures){
        if(Math.min(a.z,b.z)<=f.topZ+eps&&x-r<=f.x+f.width+eps&&X+r>=f.x-eps&&
          y-r<=f.y+f.height+eps&&Y+r>=f.y-eps)problems.push('Possible fixture contact · '+f.id);
      }
      const duration=60*Math.hypot(xy,b.z-a.z)/speed;
      moves.push({a,b,arc,g:m.g,r,number:tool.number,operation:block.operation,start:seconds,duration,problems});
      seconds+=duration;group.seconds+=duration;
      if(m.g){feedSeconds+=duration;group.feedSeconds+=duration;}
      a=b;
    }
  }
  if(!moves.length)throw Error('No moves on this face');
  return {w,h,depth,origin,fixtures,warnings,tools,moves,seconds,feedSeconds,span:high-low,
    flagged:moves.flatMap((m,i)=>m.problems.length?[i]:[])};
}

export function locate(review,time){
  const {moves,seconds}=review;
  const clamped=Math.max(0,Math.min(seconds,time));
  let i=0,hi=moves.length-1;
  while(i<hi){
    const mid=(i+hi)>>1;
    if(moves[mid].start+moves[mid].duration<=clamped)i=mid+1;else hi=mid;
  }
  const m=moves[i],fraction=m.duration?(clamped-m.start)/m.duration:1;
  return {index:i,fraction,point:pointAt(m,fraction)};
}

// Split only the submerged portion. Ramps use small depth increments.
export function sweep(move,fraction,paint){
  if(!move.g||fraction<=0)return;
  const a=move.a.z,b=pointAt(move,fraction).z;
  if(Math.min(a,b)>=0)return;
  const start=a>0?fraction*a/(a-b):0,stop=b>0?fraction*a/(a-b):fraction;
  const n=Math.max(move.arc?96:1,Math.min(96,Math.ceil(Math.abs(b-a)*3)));
  let p=pointAt(move,start);
  for(let i=1;i<=n;i++){
    const q=pointAt(move,i===n?stop:start+(stop-start)*i/n);
    paint(p,q,move.r,-Math.min(p.z,q.z));
    p=q;
  }
}
