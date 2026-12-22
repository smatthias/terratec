<script setup>
import {computed,ref,defineAsyncComponent} from 'vue';
import {sheetReview,contour,trace,pathData,frontDxf} from '../shared/front-workshop.mjs';
const Run=defineAsyncComponent(()=>import('./CabinetRun.vue'));
const opened=ref(false);
const props=defineProps(['preview','recipe','profile','color']);
const tool=ref(6),rotation=ref(true),progress=ref(0),sheet=ref(0),angle=ref(36);
const stock=computed(()=>{
  try{return sheetReview(props.preview,props.recipe,tool.value,rotation.value);}
  catch(e){return {error:e.message};}
});
const current=computed(()=>stock.value.sheets?.[sheet.value]??stock.value.sheets?.[0]);
const shapes=computed(()=>new Map(props.preview.profiles.map(p=>[p.panel,p.path])));
const part=computed(()=>props.preview.panels.find(p=>p.id===props.profile?.panel));
const route=computed(()=>contour(part.value,props.profile,tool.value/2));
const cursor=computed(()=>trace(route.value,progress.value/100));
const box=computed(()=>[-20,-20,part.value.length+40,part.value.width+40].join(' '));
const projection=computed(()=>{
  const a=angle.value*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const p=part.value,depth=p.thickness*s;
  // Orthographic turn about the vertical axis. Each edge strip spans
  // the full board thickness between the two projected boundary points.
  const sides=[];
  for(const seg of contour(p,props.profile)){
    const steps=seg.turn?16:1;
    let [x,y]=seg.from;
    for(let i=1;i<=steps;i++){
      const [u,v]=trace([seg],i/steps);
      if(v>y)sides.push([[x*c,y],[x*c+depth,y],[u*c+depth,v],[u*c,v]].join(' '));
      x=u;y=v;
    }
  }
  return {c,sides,width:c*p.length+depth};
});
function save(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([frontDxf(part.value,props.profile)],{type:'application/dxf'}));
  link.download=part.value.name+'.dxf';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
  <section class="review" aria-label="Profile and stock review">
    <label>Cutter diameter (mm)<input type="number" step="0.5" min="1" max="10" v-model.number="tool"></label>
    <label><input type="checkbox" v-model="rotation"> Allow 90° stock rotation</label>
    <p v-if="stock.error" role="alert">{{stock.error}}</p>
    <template v-else>
      <b>Stock with cutter clearance</b>
      <small>{{tool}} mm trim · {{2*tool}} mm between blanks · independent of quote</small>
      <p v-if="stock.unplaced.length" role="alert">Cannot fit {{stock.unplaced.map(p=>p.name).join(', ')}}</p>
      <span v-else>{{stock.sheets.length}} sheets · {{(100*stock.utilisation).toFixed(1)}}% net use</span>
      <template v-if="current">
        <label>Stock sheet<select :value="current.number-1" @change="sheet=+$event.target.value">
          <option v-for="s in stock.sheets" :key="s.number" :value="s.number-1">Sheet {{s.number}} · {{s.panels.length}} panels</option>
        </select></label>
        <svg role="img" aria-label="Blank layout" :viewBox="'0 0 '+recipe.stockLengthMm+' '+recipe.stockWidthMm">
          <rect width="100%" height="100%" fill="#dfe8e6"/>
          <g v-for="p in current.panels" :key="p.id">
            <title>{{p.name}} · {{p.rotated?'rotated':'direct'}}</title>
            <g :fill="p.id===profile?.panel?'#339582':color" stroke="#283d46" stroke-width="2">
              <path v-if="shapes.has(p.id)" :d="shapes.get(p.id)" :transform="p.rotated?'matrix(0 1 1 0 '+p.x+' '+p.y+')':'matrix(1 0 0 -1 '+p.x+' '+(p.y+p.height)+')'"/>
              <rect v-else :x="p.x" :y="p.y" :width="p.width" :height="p.height"/>
            </g>
          </g>
        </svg>
      </template>
      <span>Core area {{(stock.net/1e6).toFixed(4)}} m² · corners remove {{((stock.blank-stock.net)/100).toFixed(2)}} cm²</span>
      <small>{{(stock.outline/1000).toFixed(2)}} m outside contours · before drilling</small>
      <div v-for="r in preview.rails" :key="r.bay">Bay {{r.bay}} rail · clear span {{+r.span.toFixed(2)}} mm · centre {{+r.centre.toFixed(2)}} mm above base · {{r.depth}} mm from rear. Allow for sockets. Hardware excluded.</div>
      <template v-if="part">
        <b>{{part.name}} · material preview</b>
        <svg role="img" aria-label="Projected front core" :viewBox="'0 0 '+projection.width+' '+part.width">
          <g :fill="color"><polygon v-for="(points,i) in projection.sides" :key="i" :points="points" style="filter:brightness(.62)"/>
            <g :transform="'scale('+projection.c+' 1)'">
              <path :d="profile.path"/>
              <circle v-for="f in part.features.filter(f=>f.face==='A')" :key="f.id" :cx="f.u" :cy="part.width-f.v" :r="f.diameter/2" fill="#243545"/>
            </g>
          </g>
        </svg>
        <label>Turn front · {{angle}}°<input type="range" min="0" max="85" v-model.number="angle"></label>
        <b>Outside pass · {{route.reduce((n,s)=>n+s.length,0).toFixed(1)}} mm</b>
        <svg role="img" aria-label="Cutter centre path" :viewBox="box">
          <g :transform="'translate(0 '+part.width+') scale(1 -1)'">
            <path :d="profile.path" :fill="color"/>
            <path :d="pathData(route)" stroke="#078378" stroke-width="2" fill="none"/>
            <circle :cx="cursor[0]" :cy="cursor[1]" :r="tool/2" fill="#ed633e"/>
            <circle :cx="cursor[0]" :cy="cursor[1]" r="15" stroke="#ed633e" fill="none" stroke-width="2"/>
          </g>
        </svg>
        <label>Path position · {{progress}}%<input type="range" min="0" max="100" step="0.1" v-model.number="progress"></label>
        <small>Plan view only. No depth, tabs or fixture checks. DXF contains the nominal core outline and separate drill layers in original U/V coordinates. No cutter offset or NC commands.</small>
        <button type="button" @click="save">Export front DXF</button>
      </template>
      <button type="button" :aria-expanded="opened" @click="opened=!opened">Production planning</button>
      <Run v-if="opened" :preview="preview" :recipe="recipe" :stock="stock" :diameter="tool" :profile="profile" @diameter="tool=$event" @position="progress=$event"/>
    </template>
  </section>
</template>
<style scoped>
.review{display:grid;min-width:0;gap:8px}.review svg{width:100%;height:auto;max-height:230px;background:#f5f7f8}
.review input[type=checkbox]{width:auto}.review p{overflow-wrap:anywhere}
</style>
