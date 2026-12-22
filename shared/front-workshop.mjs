import {packPanels} from './nesting.mjs';

// CCW in the panel's U/V frame. Rotate the bottom-right quadrant into
// each successive corner. A chamfer has two 45 degree transitions.
export function contour(panel,profile,offset=0){
  const {length:w,width:h}=panel,{size:s,kind}=profile;
  if(![w,h,s,offset].every(Number.isFinite)||offset<0||s<=0||2*s>=Math.min(w,h)||
      !['fillet','chamfer'].includes(kind))throw Error('Invalid front contour');
  const segments=[];
  let from=[s,-offset];
  function add(to,centre,angle,turn){
    const length=centre?turn*Math.hypot(from[0]-centre[0],from[1]-centre[1]):Math.hypot(to[0]-from[0],to[1]-from[1]);
    segments.push({from,to,centre,angle,turn,length});
    from=to;
  }
  const q=Math.PI/2,d=offset/Math.SQRT2;
  for(let i=0;i<4;i++){
    const at=(x,y)=>[[w+x,y],[w-y,h+x],[-x,h-y],[y,-x]][i];
    const start=(i-1)*q;
    add(at(-s,-offset));
    if(kind==='fillet')add(at(offset,s),at(-s,s),start,q);
    else{
      if(offset)add(at(-s+d,-d),at(-s,0),start,q/2);
      add(at(d,s-d));
      if(offset)add(at(offset,s),at(0,s),start+q/2,q/2);
    }
  }
  return segments;
}
export function trace(segments,fraction){
  if(!Number.isFinite(fraction)||fraction<0||fraction>1)throw Error('Invalid path position');
  const length=segments.reduce((n,s)=>n+s.length,0);
  let remaining=fraction*length;
  for(const s of segments){
    if(remaining<=s.length){
      const f=remaining/s.length;
      if(!s.centre)return s.from.map((v,i)=>v+(s.to[i]-v)*f);
      const a=s.angle+s.turn*f,r=s.length/s.turn;
      return [s.centre[0]+r*Math.cos(a),s.centre[1]+r*Math.sin(a)];
    }
    remaining-=s.length;
  }
  return segments.at(-1).to;
}
export function pathData(segments){
  return 'M '+segments[0].from.join(' ')+segments.map(s=>
    (s.centre?' A '+[s.length/s.turn,s.length/s.turn,0,0,1].join(' ')+' ':' L ')+s.to.join(' ')).join('')+' Z';
}

// One unoffset, unmirrored core per drawing. Pilot layers stay separate
// from outside geometry and retain the original face and depth.
export function frontDxf(panel,profile){
  const out=[],put=(...values)=>out.push(...values);
  put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC');
  const layer=f=>'DRILL_'+f.face+'_DEPTH_'+f.depth;
  const layers=['0','CORE',...new Set(panel.features.map(layer))];
  put(0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',5,'10',100,'AcDbSymbolTable',70,layers.length);
  for(const name of layers)put(0,'LAYER',2,name,70,0,62,name==='CORE'?7:3,6,'CONTINUOUS');
  put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  const edges=contour(panel,profile);
  put(0,'LWPOLYLINE',100,'AcDbEntity',8,'CORE',100,'AcDbPolyline',90,edges.length,70,1);
  for(const s of edges)put(10,s.from[0],20,s.from[1],42,s.turn?Math.tan(s.turn/4):0);
  for(const f of panel.features)put(0,'CIRCLE',100,'AcDbEntity',8,layer(f),100,'AcDbCircle',10,f.u,20,f.v,30,0,40,f.diameter/2);
  put(0,'ENDSEC',0,'EOF');
  return out.join('\r\n')+'\r\n';
}

export function sheetReview(preview,recipe,diameter,rotation){
  if(!Number.isFinite(diameter)||diameter<1||diameter>10)throw Error('Choose a cutter diameter from 1 to 10 mm');
  const profiles=new Map(preview.profiles.map(p=>[p.panel,p]));
  let blank=0,net=0,outline=0;
  for(const p of preview.panels){
    const profile=profiles.get(p.id);
    blank+=p.length*p.width;
    net+=profile?.area??p.length*p.width;
    outline+=profile?.perimeter??2*(p.length+p.width);
  }
  const {stockWidthMm,stockLengthMm}=recipe;
  const layout=packPanels(preview.panels,{stockWidthMm,stockLengthMm,stockTrimMm:diameter,
    stockKerfMm:2*diameter,stockAllowRotation:rotation});
  const utilisation=layout.unplaced.length?null:net/(stockWidthMm*stockLengthMm*layout.sheets.length);
  return {...layout,blank,net,outline,utilisation};
}
