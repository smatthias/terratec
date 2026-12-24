// All four corners use one tangent setback. Templates are separate from rectangular CAM.
export function cornerProfile(p,kind,r){
  const w=p.length,h=p.width;
  if(!['fillet','chamfer'].includes(kind)||!Number.isFinite(r)||r<=0||2*r>=Math.min(w,h))
    throw Error('Choose a positive setback below half the shorter core dimension');
  for(const f of p.features){
    const x=Math.min(f.u,w-f.u),y=Math.min(f.v,h-f.v);
    // Outside the tangent square, the nearest fillet boundary is a straight edge.
    const clearance=kind==='chamfer'?(x+y-r)/Math.SQRT2:
      x<r&&y<r?r-Math.hypot(r-x,r-y):Math.min(x,y);
    if(clearance<=f.diameter/2)throw Error('Corner intersects a drilling location');
  }
  const corner=(x,y)=>(kind==='fillet'?'A '+r+' '+r+' 0 0 1 ':'L ')+x+' '+y;
  const path=['M',r,0,'H',w-r,corner(w,r),'V',h-r,corner(w-r,h),'H',r,corner(0,h-r),'V',r,corner(r,0),'Z'].join(' ');
  const area=w*h-(kind==='fillet'?4-Math.PI:2)*r*r;
  const perimeter=2*(w+h)-8*r+(kind==='fillet'?2*Math.PI:4*Math.SQRT2)*r;
  return {path,area,perimeter,kind,size:r};
}

