import {colours} from './installation.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const metres=n=>+n.toFixed(3);
export function installationSvg(report,i){
  const {nodes,routes}=report.services,level=report.levels[i];
  const all=level.rooms.flatMap(r=>r.outline).concat(nodes.filter(n=>n.level===i));
  const lines=[];
  for(const r of routes){
    const a=nodes[r.from-1],b=nodes[r.to-1];
    if(a.level===i){
      all.push(b);
      lines.push([a,b,r]);
    }
    if(i>=Math.min(a.level,b.level)&&i<=Math.max(a.level,b.level)&&a.level!==b.level)all.push(b);
  }
  const xs=all.map(p=>p.x),zs=all.map(p=>p.z),x=Math.min(...xs),z=Math.min(...zs);
  const w=Math.max(...xs)-x,h=Math.max(...zs)-z,u=Math.max(w,h)/42;
  const symbols=[];
  for(const r of routes){
    const a=nodes[r.from-1],b=nodes[r.to-1];
    if(a.level!==b.level&&i>=Math.min(a.level,b.level)&&i<=Math.max(a.level,b.level))
      symbols.push(`<circle cx="${b.x}" cy="${b.z}" r="${u*.95}" stroke="${colours[r.system]}" stroke-dasharray="${u*.35}" fill="none"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x-3*u} ${z-3*u} ${w+6*u} ${h+6*u}" role="img" aria-label="Installation plan" stroke-width="${u*.14}">
  ${level.rooms.map(r=>`<polygon points="${r.outline.map(p=>p.x+','+p.z).join(' ')}" fill="#eff3f5" stroke="#718691"/>`).join('')}
  ${lines.map(([a,b,r])=>`<path d="M${a.x} ${a.z} H${b.x} V${b.z}" stroke="${colours[r.system]}" fill="none"/>`).join('')}
  ${symbols.join('')}
  ${nodes.filter(n=>n.level===i).map(n=>`<circle cx="${n.x}" cy="${n.z}" r="${u*.52}" fill="${colours[n.system]}"/><text x="${n.x+u*.6}" y="${n.z-u*.6}" font-size="${u*1.25}" font-family="sans-serif" fill="#152f40" stroke="white" paint-order="stroke">${n.no}</text>`).join('')}</svg>`;
}
export function installationSheets(report){
  const {nodes,routes,lengths,order}=report.services;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>TerraTec installation study</title>
  <style>body{font:14px system-ui;color:#203849;max-width:1050px;margin:auto}svg{width:100%;height:130mm}section{break-before:page}td,th{padding:5px;border-bottom:1px solid #ccc;text-align:left}h2{overflow-wrap:anywhere}@page{size:A4 landscape;margin:12mm}</style>
  <h1>Installation study · metres</h1><p>Concept routes only. X then Z on the source floor, then vertical at the destination. Dashed rings show risers. No obstacle, gradient, capacity or compliance checks.</p>
  <table><tr><th>System</th><th>Length</th><th>With allowance</th></tr>
  ${Object.keys(lengths).map(k=>`<tr><td style="color:${colours[k]}">${k}</td><td>${metres(lengths[k])}</td><td>${metres(order[k])}</td></tr>`).join('')}</table>
  <h2>Connections</h2><table><tr><th>From → to</th><th>System</th><th>Horizontal</th><th>Vertical</th><th>Total</th></tr>
  ${routes.map(r=>`<tr><td>${r.from} → ${r.to}</td><td>${r.system}</td><td>${metres(r.horizontal)}</td><td>${metres(r.vertical)}</td><td>${metres(r.length)}</td></tr>`).join('')}</table>
  ${report.levels.map((l,i)=>`<section><h2>${i+1} · ${esc(l.name)}</h2>${installationSvg(report,i)}<table><tr><th>Point</th><th>Type</th><th>World X</th><th>World Z</th><th>Above floor</th></tr>
  ${nodes.filter(n=>n.level===i).map(n=>`<tr><td>${n.no}</td><td>${n.type}</td><td>${metres(n.x)}</td><td>${metres(n.z)}</td><td>${metres(n.y-l.base)}</td></tr>`).join('')}</table></section>`).join('')}</html>`;
}
