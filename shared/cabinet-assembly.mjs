import {partSize} from './furniture-design.mjs';

const mm=n=>String(+n.toFixed(3));
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function assemblyRows(design,edges){
  const finishes=new Map(edges.map(e=>[e.panel,e]));
  return design.parts.map((p,i)=>{
    const edge=finishes.get(p.id);
    return {number:i+1,name:p.name,core:[p.length,p.width,p.thickness].map(mm).join(' × '),
      finished:edge?[edge.finishedWidth,edge.finishedHeight].map(mm).join(' × '):'—',
      holes:p.features.map(f=>[f.face,mm(f.u),mm(f.v),mm(f.diameter),mm(f.depth)].join(' / '))};
  });
}

// Parallel projection, viewed from the front, right and above. Expand the
// distances between centres without changing any individual panel size.
export function assemblySvg(design,spread=60,selected=0){
  if(!Number.isFinite(spread)||spread<0||spread>150)throw Error('Choose an explosion from 0 to 150%');
  const points=[];
  const pieces=design.parts.map((p,i)=>{
    const size=partSize(p);
    const origin=axis=>p[axis]+spread/100*(p[axis]+size[axis]/2);
    const corners=Array.from({length:8},(_,j)=>{
      const x=origin('x')+(j&1?size.x:0),y=origin('y')+(j&2?size.y:0),z=origin('z')+(j&4?size.z:0);
      const point=[(x-z)*Math.sqrt(3)/2,(x+z)/2-y];
      points.push(point);
      return point;
    });
    const depth=['x','y','z'].reduce((sum,k)=>sum+origin(k)+size[k]/2,0);
    return {n:i+1,corners,depth,p};
  });
  const min=k=>Math.min(...points.map(p=>p[k])),max=k=>Math.max(...points.map(p=>p[k]));
  const left=min(0),top=min(1),height=Math.max(700,Math.ceil(pieces.length/2)*30+40);
  const scale=Math.min(800/(max(0)-left),(height-60)/(max(1)-top));
  const maxX=max(0),maxY=max(1);
  const map=([x,y])=>[500+(x-(left+maxX)/2)*scale,height/2+(y-(top+maxY)/2)*scale];
  const labels=[];
  const solids=pieces.sort((a,b)=>a.depth-b.depth).map(({corners,n,p})=>{
    const c=corners.map(map);
    labels.push({n,x:(c[0][0]+c[7][0])/2,y:(c[0][1]+c[7][1])/2});
    const colors=n===selected?['#13736d','#59ddc1','#2cbea6']:['#99673f','#f4ddb5','#d8af7c'];
    const faces=[[1,3,7,5],[2,3,7,6],[4,5,7,6]];
    return `<g data-panel="${n}" opacity="${selected&&selected!==n ? 0.28 : 1}"><title>${n} · ${escape(p.name)}</title>`+
      faces.map((face,k)=>`<polygon points="${face.map(j=>c[j].map(mm).join(',')).join(' ')}" fill="${colors[k]}" stroke="#273d46"/>`).join('')+'</g>';
  });
  labels.sort((a,b)=>a.x-b.x);
  const middle=Math.ceil(labels.length/2);
  const keys=[labels.slice(0,middle),labels.slice(middle)].map((group,side)=>
    group.sort((a,b)=>a.y-b.y).map(({n,x,y},i)=>{
      if(selected&&selected!==n)return '';
      const tx=side?960:40,ty=(i+.5)*height/group.length;
      return `<path d="M${tx} ${mm(ty)} L${mm(x)} ${mm(y)}" stroke="#226b71" opacity=".65"/><circle cx="${mm(x)}" cy="${mm(y)}" r="3" fill="#226b71"/><text x="${tx}" y="${mm(ty+8)}" text-anchor="middle" font-size="23" stroke="white" paint-order="stroke" stroke-width="5" fill="#17344a">${n}</text>`;
    }).join(''));
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Numbered cabinet assembly" viewBox="0 0 1000 ${height}">${solids.join('')}${keys.join('')}</svg>`;
}

// All generated holes are face drills. Keep face B in the original U/V
// frame and use a dashed ring to distinguish it from face A.
export function panelDiagram(p){
  const w=p.length,h=p.width,unit=Math.max(w,h)/38;
  const border=unit*4;
  const dimension=(x,y,n,angle)=>`<text transform="translate(${x} ${y}) rotate(${angle})" text-anchor="middle" font-size="${unit*1.6}" fill="#17344a">${mm(n)} mm</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Panel dimensions and face drilling" viewBox="${-border} ${-border} ${w+2*border} ${h+2*border}">
  <rect width="${w}" height="${h}" fill="#f8ebd1" stroke="#17344a" stroke-width="${unit*.08}"/>
  ${dimension(w/2,-unit,w,0)}${dimension(-unit,h/2,h,-90)}
  ${p.features.map(f=>`<circle cx="${f.u}" cy="${h-f.v}" r="${f.diameter/2}" fill="#17344a"/><circle cx="${f.u}" cy="${h-f.v}" r="${unit*(f.face==='A' ? 0.35 : 0.6)}" fill="none" stroke="${f.face==='A'?'#08766b':'#bd5121'}" stroke-width="${unit*.1}" stroke-dasharray="${f.face==='A'?'none':unit*.35}"/>`).join('')}
  <text x="0" y="${h+2*unit}" font-size="${unit*1.25}">0,0</text></svg>`;
}

export function assemblyDocument(design,edges,spread){
  const rows=assemblyRows(design,edges),name=escape(design.name);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${name} · Assembly</title>
<style>@page{size:A4 landscape;margin:12mm}body{max-width:1100px;margin:auto;color:#183748;font:14px system-ui}
svg{display:block;width:100%;height:145mm}h2{break-before:page}table{width:100%;border-collapse:collapse}
th,td{text-align:left;padding:6px;border-bottom:1px solid #acd1cf}tr{break-inside:avoid}
h1,h2{overflow-wrap:anywhere}th{background:#e5f2ee}@media print{body{font-size:10pt}}</style>
<h1>${name} · Assembly</h1>${assemblySvg(design,spread)}
<p>TerraTec · ${rows.length} panels · ${spread}% spread · Diagram for identification only. Use written dimensions in mm.</p>
<h2>Panel schedule · ${name}</h2><p>Core sizes before edging. Finished sizes apply to banded fronts. Hole coordinates use the original panel’s local U/V minimum corner for both faces. Verify fitting details before machining.</p>
<table><thead><tr><th>No.</th><th>Panel</th><th>Core L × W × T</th><th>Finished L × W</th><th>Face / U / V / Ø / depth</th></tr></thead><tbody>
${rows.map(r=>`<tr><td>${r.number}</td><td>${escape(r.name)}</td><td>${r.core}</td><td>${r.finished}</td><td>${r.holes.join('<br>')||'—'}</td></tr>`).join('')}
</tbody></table>
${design.parts.map((p,i)=>p.features.length?`<h2>${i+1} · ${escape(p.name)} · Core dimensions</h2>${panelDiagram(p)}<p>Face A solid · Face B dashed · U right, V up. Rings identify centres. See panel schedule for exact diameters and depths.</p>`:'').join('')}</html>`;
}
