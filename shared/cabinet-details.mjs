import {partSize} from './furniture-design.mjs';
const mm=n=>String(+n.toFixed(3));
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function frontCores(design){
  return design.parts.map((p,i)=>({p,n:i+1})).filter(({p})=>p.orientation==='front'&&p.features.some(f=>f.face==='A')&&p.name!=='Back');
}

// All four corners use one tangent setback. Templates are separate from rectangular CAM.
export function cornerTemplate(p,kind,r){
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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" role="img" aria-label="Front core template">
<title>${esc(p.name)} · ${kind} ${r} mm · reference only</title>
<path d="${path}" stroke="#164454" stroke-width=".4" fill="#f3e5cd"/>
${p.features.map(f=>`<circle cx="${f.u}" cy="${h-f.v}" r="${f.diameter/2}" fill="${f.face==='B'?'#d85c29':'#175754'}"/>`).join('')}</svg>`;
}

export function baySections(design){
  const parts=design.parts.map((p,i)=>({...p,n:i+1,size:partSize(p)}));
  const walls=parts.filter(p=>p.orientation==='side'&&!p.name.startsWith('Bay ')).sort((a,b)=>a.x-b.x);
  const height=walls[0].size.y,depth=walls[0].size.z;
  return walls.slice(1).map((right,i)=>{
    const start=walls[i].x+walls[i].size.x,width=right.x-start;
    // A quarter-width plane avoids the meeting gap of paired doors.
    const plane=start+width/4;
    const cut=parts.filter(p=>p.x<=plane&&plane<p.x+p.size.x).sort((a,b)=>a.y-b.y);
    const members=parts.filter(p=>p.name.startsWith('Bay '+(i+1)+' '));
    const steps=['Check carcass panels '+parts.filter(p=>!p.name.startsWith('Bay ')).map(p=>p.n).join(', ')+' for square and verify the clear opening.'];
    const shelves=members.filter(p=>p.name.includes('shelf'));
    if(shelves.length)steps.push('Match support holes to shelf panels '+shelves.map(p=>p.n).join(', ')+' from bottom to top.');
    for(const base of members.filter(p=>p.name.endsWith(' base'))){
      const drawer=members.filter(p=>p.name.startsWith(base.name.slice(0,-4)));
      steps.push('Check slide space and dry-fit box panels '+drawer.slice(1).map(p=>p.n).join(', ')+' before aligning front '+drawer[0].n+'.');
    }
    for(const p of members.filter(p=>p.name.includes('door')))
      steps.push('Check door '+p.n+' against the hinge template. '+(p.features.some(f=>f.face==='B')?'Confirm rear pilot locations and shelf clearance.':'No hinge pilots specified.'));
    return {bay:i+1,plane,width,height,depth,cut,steps};
  });
}

export function sectionSvg({height,depth,cut,plane}){
  const unit=Math.max(height,depth)/42;
  const label=(x,y,s)=>`<text x="${x}" y="${y}" font-size="${unit}" fill="#17344a">${s}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Bay section" viewBox="${-unit} ${-4*unit} ${depth+20*unit} ${height+7*unit}">
${label(0,-2*unit,'H '+mm(height)+' · D '+mm(depth)+' · X '+mm(plane)+' mm')}
${cut.map((p,i)=>{
    const y=height-p.y-p.size.y,ty=height-(i+.5)*height/cut.length;
    return `<rect x="${p.z}" y="${y}" width="${p.size.z}" height="${p.size.y}" fill="${p.orientation==='horizontal'?'#cf9b65':'#3e8983'}" stroke="#17344a" stroke-width="${unit*.06}"/>
    <path d="M${p.z+p.size.z/2} ${y+p.size.y/2} L${depth+unit*2} ${ty}" stroke="#446276" stroke-width="${unit*.06}"/>
    ${label(depth+unit*2.4,ty+unit*.3,'#'+p.n+' · Y '+mm(p.y))}`;
  }).join('')}
${label(0,height+2*unit,'Back → front · Y from base (mm)')}</svg>`;
}
export function sectionDocument(design){
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(design.name)} · Sections</title>
<style>@page{size:A4 landscape;margin:12mm}body{font:14px system-ui;color:#17344a;margin:0}section{display:grid;grid-template-columns:55% 1fr;gap:4%;break-after:page}section:last-child{break-after:auto}svg{width:100%;height:174mm}li{margin:8px 0}h1{overflow-wrap:anywhere}</style>
${baySections(design).map(s=>`<section>${sectionSvg(s)}<div><h1>${esc(design.name)} · Bay ${s.bay}</h1>
<p>Clear width ${mm(s.width)} mm · Section at one quarter of the bay from the left. X from cabinet left. Panel numbers match the assembly schedule.</p>
<h2>Assembly checks</h2><ol>${s.steps.map(step=>'<li>'+step+'</li>').join('')}</ol>
<p>Panel envelopes only. Holes, fittings and optional corner templates omitted. Use written dimensions.</p></div></section>`).join('')}</html>`;
}
