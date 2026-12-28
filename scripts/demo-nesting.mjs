function mountNesting(data){
  const el=id=>document.getElementById(id);
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const area=n=>(n/1e6).toFixed(2)+' m²';
  const ns='http://www.w3.org/2000/svg';
  function svg(tag,attrs){
    const node=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    return node;
  }
  function drawSheets(key,row){
    const container=el(key);
    container.replaceChildren();
    const {stockLengthMm:w,stockWidthMm:h}=row.stock;
    for(const [i,panels] of row[key].entries()){
      const figure=document.createElement('figure'),caption=document.createElement('figcaption');
      caption.textContent='Sheet '+(i+1)+' · '+panels.length+' panels';
      const sheet=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':caption.textContent});
      for(const p of panels){
        const [job,batch,...parts]=p.id.split('/');
        const rect=svg('rect',{x:p.x,y:p.y,width:p.width,height:p.height,
          fill:p.reused?'#efaa43':p.rotated?'#5681b4':'#168379',stroke:'#fff','stroke-width':3});
        const title=svg('title',{});
        title.textContent=data.names[job]+' · B'+batch+' · '+parts.join('/')+' · '+p.width+' × '+p.height+' mm';
        rect.append(title);sheet.append(rect);
      }
      figure.append(caption,sheet);container.append(figure);
    }
  }
  function update(){
    const {rows,totals:t}=el('grain').checked?data.locked:data.standard;
    const index=el('group').selectedIndex;
    el('group').replaceChildren(...rows.map((r,i)=>new Option(r.site+' · '+r.material+' · '+r.thickness*1000+
      ' mm · '+r.stock.stockLengthMm+' × '+r.stock.stockWidthMm+' · '+money(r.savedCents),i)));
    el('group').selectedIndex=Math.max(0,index);
    const r=rows[el('group').selectedIndex];
    el('sheets').textContent=t.before+' → '+t.after;
    el('unused').textContent=area(t.beforeUnused)+' → '+area(t.afterUnused);
    el('savings').textContent=money(t.savedCents);
    el('reused').textContent=t.reused;
    el('panels').textContent=t.panels+' panels · '+rows.length+' stock groups';
    el('detail').textContent='Separate jobs '+r.baseline.length+' · Carry forward '+r.rolling+
      ' · Joint nesting '+r.pooled+' sheets · '+r.stock.stockKerfMm+' mm kerf · '+r.stock.stockTrimMm+' mm trim';
    el('method').textContent=r.method+' · '+r.chosen.length+' sheets';
    el('original').textContent='Separate jobs · '+r.baseline.length+' sheets';
    drawSheets('baseline',r);drawSheets('chosen',r);
  }
  el('grain').onchange=el('group').onchange=update;
  update();
}

export function nestingPage(data){
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Material nesting</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1150px,94%);margin:24px auto}
header,article,section{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}a{color:#aff7dc}
h1{margin:8px 0}nav,.compare,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px;margin:16px 0}
b{display:block;font-size:1.32rem}select{font:inherit;width:100%;padding:8px}figure{margin:0 0 15px}
svg{background:#e2e7e6;width:100%;display:block}span{font-weight:bold}input{accent-color:#147365}
</style><main><header>SYNTHETIC DEMO · <a href="/">Workspace</a> · <a href="/fleet.html">Fleet</a>
<h1>Material nesting</h1><div id="panels"></div></header>
<p><input id="grain" type="checkbox"> <label for="grain">Lock grain along sheet length for both layouts</label></p>
<div class="grid"><article>New sheets<b id="sheets"></b></article><article>Unused area<b id="unused"></b></article>
<article>Purchase savings<b id="savings"></b></article><article>Offcuts reused<b id="reused"></b></article></div>
<p>Totals cover all jobs. Unused area includes trim, kerf and remaining stock. Savings use quoted sheet prices only.
This preview leaves purchasing, inventory and machine files unchanged.</p>
<section><label for="group">Compare a workshop and stock group</label><select id="group"></select>
<p id="detail"></p><span style="color:#116961">■ Direct</span> · <span style="color:#385c92">■ Rotated</span> · <span style="color:#995500">■ Reused stock</span> · Hover for panel details.</section>
<div class="compare"><section><h2 id="original"></h2><div id="baseline"></div></section>
<section><h2 id="method"></h2><div id="chosen"></div></section></div></main>
<script>${mountNesting.toString()}
mountNesting(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
