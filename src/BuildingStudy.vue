<script setup>
import {computed,ref,watch,defineAsyncComponent} from 'vue';
import {newStudy,storey,alignLevel,duplicateLevel,buildingStudy,studyText,studyLimit,parseStudy,editOpening} from '../shared/building-study.mjs';
import {roomEntries} from '../shared/project-rooms.mjs';
import {wallIds} from '../shared/room-topology.mjs';
import {parseProjectJson,serializeProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {removeService} from '../shared/installation.mjs';
const Services=defineAsyncComponent(()=>import('./InstallationPlan.vue'));
const servicesOpen=ref(false);
const props=defineProps(['project']);
const study=ref(newStudy(props.project)),at=ref(0),message=ref(''),undo=ref(null);
const level=computed(()=>study.value.levels[at.value]);
const report=computed(()=>{
  try{return buildingStudy(study.value);}catch(e){return {error:e.message};}
});
const view=computed(()=>report.value.levels?.[at.value]);
const rooms=computed(()=>roomEntries(level.value.project));
const roomIndex=ref(0),room=computed(()=>rooms.value[roomIndex.value]??rooms.value[0]);
const draft=ref(null),old=ref('');
watch(level,()=>{roomIndex.value=0;draft.value=null;});
watch(roomIndex,()=>{draft.value=null;});
function opening(o){
  old.value=o?.id??'';
  draft.value=o?{...o}:{id:crypto.randomUUID(),type:'door',hinge:'A',swing:'in',
    wall:wallIds(room.value.room)[0],offset:0.3,width:0.9,height:2.1,sill:0};
}
function apply(remove){
  try{
    level.value.project=editOpening(level.value.project,room.value.id,old.value,remove?null:draft.value);
    draft.value=null;message.value='';
  }catch(e){message.value=e.message;}
}
function backup(){undo.value={data:JSON.stringify(study.value),at:at.value};}
function restore(){study.value=JSON.parse(undo.value.data);at.value=undo.value.at;undo.value=null;message.value='';}
function copy(){backup();duplicateLevel(study.value,at.value);at.value++;}
function align(){
  try{backup();alignLevel(study.value,at.value);message.value='';}catch(e){message.value=e.message;}
}
function drop(){backup();for(const p of level.value.services??[])removeService(study.value,p.id);study.value.levels.splice(at.value,1);at.value=Math.max(0,at.value-1);}
async function load(event,add){
  const file=event.target.files[0];event.target.value='';
  if(!file)return;
  try{
    if(file.size>(add?MAX_PROJECT_BYTES:studyLimit))throw Error('File exceeds size limit');
    const text=await file.text();
    if(add){
      if(study.value.levels.length>=12)throw Error('Up to 12 levels');
      const p=parseProjectJson(text);
      backup();study.value.levels.push(storey(p,p.name.slice(0,60)));at.value=study.value.levels.length-1;
    }else{
      const data=parseStudy(text);
      backup();study.value=data;at.value=0;
    }
    message.value='';
  }catch(e){message.value=e.message;}
}
function download(single){
  try{
    const text=single?serializeProjectJson(level.value.project):studyText(study.value);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    link.download=single?'level-'+(at.value+1)+'.json':'building-study.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);message.value='';
  }catch(e){message.value=e.message;}
}
const n=v=>v===null?'Withheld':+v.toFixed(3);
const frame=computed(()=>{
  const {bounds:b,roof:r}=report.value;
  const x=Math.min(b.x,r.x),span=Math.max(b.x+b.width,r.x+r.width)-x;
  const margin=Math.max(span,r.peak)*.07;
  return [x-margin,-r.peak-margin,span+2*margin,r.peak+2*margin].join(' ');
});
const roofLine=computed(()=>{
  const {x,width,rise,peak,kind}=report.value.roof,y=rise-peak;
  return [[x,y],[x+(kind==='gable'?width/2:width),-peak],[x+width,y]].join(' ');
});
const planBox=computed(()=>{
  const {x,z,width,depth}=report.value.bounds;
  const m=Math.max(width,depth)*.08;
  return [x-m,z-m,width+2*m,depth+2*m].join(' ');
});
</script>
<template>
 <section class="study" aria-label="Multi-storey study">
  <h3>Multi-storey study · metres</h3>
  <p>Separate snapshot of the floor plan. Export before closing the floor plan. Loading a study replaces this snapshot.</p>
  <div class="grid">
    <label>Storey<select v-model="at"><option v-for="(l,i) in study.levels" :key="i" :value="i">{{i+1}} · {{l.name}}</option></select></label>
    <label>Storey name<input v-model="level.name" maxlength="60"></label>
    <label>X offset<input type="number" step=".1" v-model.number="level.x"></label>
    <label>Z offset<input type="number" step=".1" v-model.number="level.z"></label>
    <button @click="copy" :disabled="study.levels.length>=12">Duplicate above</button>
    <button :disabled="!at||report.error" @click="align">Align minimum X/Z below</button>
    <button @click="drop" :disabled="study.levels.length===1">Remove storey</button>
    <button @click="restore" :disabled="!undo">Undo last level operation</button>
  </div>
  <div v-if="at<study.levels.length-1||report.error" class="grid">
    <label>Slab above (m)<input type="number" step=".01" v-model.number="level.slab"></label>
    <label>Risers to next level<input type="number" v-model.number="level.risers"></label>
    <label>Tread going (m)<input type="number" step=".01" v-model.number="level.going"></label>
    <label>Stair width (m)<input type="number" step=".01" v-model.number="level.width"></label>
  </div>
  <details>
    <summary>Doors and windows · {{level.name}}</summary>
    <label>Room<select v-model="roomIndex"><option v-for="(e,i) in rooms" :key="e.id" :value="i">{{e.name}}</option></select></label>
    <button v-for="o in room.room.openings" :key="o.id" @click="opening(o)">{{o.type}} · {{o.wall}} · {{o.offset}} m</button>
    <button @click="opening(null)">New opening</button>
    <div v-if="draft" class="grid">
      <label>Type<select v-model="draft.type" @change="draft.sill=draft.type==='door'?0:.8;draft.hinge??='A';draft.swing??='in';draft.height=draft.type==='door'?2.1:1.2"><option>door</option><option>window</option></select></label>
      <label>Wall<select v-model="draft.wall"><option v-for="id in wallIds(room.room)" :key="id">{{id}}</option></select></label>
      <label v-for="k in ['offset','width','height']" :key="k">{{k}} (m)<input type="number" step=".01" v-model.number="draft[k]"></label>
      <label v-if="draft.type==='window'">Sill (m)<input type="number" step=".01" v-model.number="draft.sill"></label>
      <template v-else>
        <label>Hinge<select v-model="draft.hinge"><option>A</option><option>B</option></select></label>
        <label>Swing<select v-model="draft.swing"><option>in</option><option>out</option></select></label>
      </template>
      <button @click="apply(false)">Apply opening</button><button v-if="old" @click="apply(true)">Remove opening</button>
    </div>
  </details>
  <div class="grid">
    <label>Top roof<select v-model="study.roof.kind"><option>gable</option><option>mono</option><option>flat</option></select></label>
    <label>Pitch (°)<input type="number" :disabled="study.roof.kind==='flat'" v-model.number="study.roof.pitch"></label>
    <label>Overhang (m)<input type="number" step=".05" v-model.number="study.roof.overhang"></label>
    <label>Finish allowance (%)<input type="number" v-model.number="study.waste"></label>
  </div>
  <p v-if="report.error" role="alert">{{report.error}}</p>
  <template v-else>
    <div class="grid">
      <figure><figcaption>Elevation · peak {{n(report.roof.peak)}} m</figcaption>
        <svg :viewBox="frame" role="img" aria-label="Storey elevation">
          <rect v-for="(l,i) in report.levels" :key="i" :x="l.box.x" :y="-l.base-l.height" :width="l.box.width" :height="l.height" :fill="i===at?'#249683':'#cadad7'" stroke="#254758"/>
          <polyline :points="roofLine" fill="#dcab73" stroke="#975020"/>
        </svg>
      </figure>
      <figure><figcaption>Footprints · active level in teal</figcaption>
        <svg :viewBox="planBox" role="img" aria-label="Storey alignment">
          <g v-for="(l,i) in report.levels" :key="i">
            <polygon v-for="(r,j) in l.rooms" :key="j" :points="r.outline.map(p=>[p.x,p.z]).join(' ')" :fill="i===at?'#24968355':'none'" :stroke="i===at?'#087568':'#abb9be'"/>
          </g>
          <g v-for="(r,i) in view.rooms" :key="i">
            <line v-for="(o,j) in r.openings" :key="j" :x1="o.a.x" :y1="o.a.z" :x2="o.b.x" :y2="o.b.z" :stroke="o.type==='door'?'#d66921':'#347ccd'" style="stroke-width:5"/>
          </g>
        </svg>
      </figure>
    </div>
    <p>Level base {{n(view.base)}} m · floor {{n(view.totals.combinedFloorArea)}} m² · doors orange, windows blue</p>
    <figure v-if="view.stair">
      <figcaption>Straight flight · rise {{n(view.stair.rise)}} m · run {{n(view.stair.run)}} m · {{n(view.stair.step*1000)}} mm per riser</figcaption>
      <svg :viewBox="[-.1,-.1,view.stair.run+.2,view.stair.rise+.2].join(' ')" role="img" aria-label="Stair section"><path :d="view.stair.path" fill="none" stroke="#13665c"/></svg>
    </figure>
    <button :aria-expanded="servicesOpen" @click="servicesOpen=!servicesOpen">Electrical and plumbing</button>
    <Services v-if="servicesOpen" :study="study" :report="report" :at="at"/>
    <h3>All storeys · {{study.levels.length}} levels</h3>
    <p v-if="report.blocked" role="alert">Room overlaps within a storey. Combined floor, slab and volume withheld.</p>
    <p>{{n(report.totals.volume)}} m³ interior · {{n(report.totals.slabVolume)}} m³ intermediate slabs · {{report.totals.doors}} doors · {{report.totals.windows}} windows</p>
    <table><thead><tr><th>Surfaces (m²)</th><th>Net</th><th>With allowance</th></tr></thead>
      <tbody><tr v-for="(value,k) in report.order" :key="k"><th>{{k}}</th><td>{{n(k==='roof'?report.roof.area:report.totals[k])}}</td><td>{{n(value)}}</td></tr></tbody>
    </table>
    <p>Planning estimates. Elevations use room bounds and maximum height. Roof covers the top bounding rectangle only. Slabs use the floor below. Room faces count both sides. No stair voids, fit, structural or code checks.</p>
    <button @click="download(false)">Export study and quantities</button>
    <button @click="download(true)">Export selected floor project</button>
  </template>
  <div class="grid">
    <label>Append floor project<input type="file" accept=".json" @change="load($event,true)"></label>
    <label>Load study<input type="file" accept=".json" @change="load($event,false)"></label>
  </div>
  <p v-if="message" role="alert">{{message}}</p>
 </section>
</template>
<style scoped>
.study{padding:12px;background:#f8faf8;border:1px solid #c2d3cc;border-radius:10px;overflow-wrap:anywhere}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px;margin:10px 0}
.study label{display:grid;gap:4px}.study input,.study select{min-width:0;width:100%;box-sizing:border-box}
.study figure{margin:0}.study svg{width:100%;height:165px;background:white;margin-top:6px}
.study svg *{vector-effect:non-scaling-stroke;stroke-width:2}
.study table{width:100%;text-align:right}.study th:first-child{text-align:left}
</style>
