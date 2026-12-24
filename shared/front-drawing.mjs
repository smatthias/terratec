const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function frontDrawing(p,{path,kind,size}){
  const w=p.length,h=p.width,u=Math.max(w,h)/42,m=u*4;
  const label=(x,y,text,angle=0)=>`<text transform="translate(${x} ${y}) rotate(${angle})" text-anchor="middle" fill="#133b4e" font-size="${u}" font-family="sans-serif">${esc(text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w+2*m}mm" height="${h+2*m}mm" viewBox="${-m} ${-m} ${w+2*m} ${h+2*m}" role="img" aria-label="Front core template">
<title>${esc(p.name)} · ${esc(kind)} ${esc(size)} mm · reference only</title>
<path d="${esc(path)}" stroke="#164454" stroke-width=".4" fill="#f3e5cd"/>
${p.features.map(f=>`<circle cx="${f.u}" cy="${h-f.v}" r="${f.diameter/2}" fill="${f.face==='B'?'#d85c29':'#175754'}"/>`).join('')}
${label(w/2,-u,+w.toFixed(3)+' mm')}${label(-u,h/2,+h.toFixed(3)+' mm',-90)}
${label(w/2,h+2*u,(kind==='fillet'?'R':'C')+size+' mm × 4')}
</svg>`;
}
