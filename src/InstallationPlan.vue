<script setup>
import {computed,ref,watch} from 'vue';
import {systems,colours,removeService,installation} from '../shared/installation.mjs';
import {installationSvg,installationSheets} from '../shared/installation-drawing.mjs';
const props=defineProps(['study','report','at']);
const level=computed(()=>props.study.levels[props.at]),data=computed(()=>props.report.services);
const draft=ref({type:'outlet',x:0,z:0,h:0}),source=ref(''),target=ref(''),error=ref('');
const local=computed(()=>data.value.nodes.filter(n=>n.level===props.at));
const start=computed(()=>local.value.find(n=>n.id===source.value));
const targets=computed(()=>data.value.nodes.filter(n=>n.system===start.value?.system&&n.id!==source.value));
const num=n=>+n.toFixed(3);
watch(level,()=>{source.value=target.value=error.value='';});
function pick(e){
  const svg=e.currentTarget.querySelector('svg');
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  draft.value.x=num(p.x-level.value.x);draft.value.z=num(p.y-level.value.z);
}
function change(action){
  const entries=JSON.parse(JSON.stringify(level.value.services??[]));
  try{
    const id=source.value,point=entries.find(p=>p.id===id);
    let next=id;
    if(action==='add'){
      next=crypto.randomUUID();entries.push({...draft.value,id:next});
    }else if(action==='move'){
      Object.assign(point,{x:draft.value.x,z:draft.value.z,h:draft.value.h});
    }else (point.links??=[]).push(target.value);
    const levels=props.study.levels.map((l,i)=>i===props.at?{...l,services:entries}:l);
    installation({...props.study,levels},props.report.levels);
    level.value.services=entries;source.value=next;error.value=target.value='';
  }catch(e){error.value=e.message;}
}
function select(){
  target.value='';
  const p=level.value.services?.find(n=>n.id===source.value);
  if(p)draft.value={x:p.x,z:p.z,h:p.h,type:p.type};
}
function unlink(r){
  const a=data.value.nodes[r.from-1],b=data.value.nodes[r.to-1];
  const p=props.study.levels[a.level].services.find(p=>p.id===a.id);
  p.links=p.links.filter(id=>id!==b.id);
}
function save(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([installationSheets(props.report)],{type:'text/html;charset=utf-8'}));
  a.download='installation-study.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
</script>
<template>
 <section class="services" aria-label="Installation planning">
  <h3>Installation planning · {{level.name}}</h3>
  <p>Click the plan to set local X/Z or enter metres. Height is above this floor. A route runs X then Z on the source floor and rises or drops at its destination.</p>
  <div class="drawing" @click="pick" v-html="installationSvg(report,at)"></div>
  <div class="grid">
    <label>Point type<select v-model="draft.type"><option v-for="(s,k) in systems" :key="k" :value="k">{{k}} · {{s}}</option></select></label>
    <label v-for="(label,k) in {x:'X',z:'Z',h:'Height'}" :key="k">{{label}} (m)<input type="number" step=".01" v-model.number="draft[k]"></label>
    <button @click="change('add')">Add point</button>
  </div>
  <label>Source on this storey<select v-model="source" @change="select"><option value="">Choose point</option><option v-for="p in local" :key="p.id" :value="p.id">#{{p.no}} {{p.type}} · {{num(p.y-report.levels[at].base)}} m</option></select></label>
  <template v-if="start">
    <button @click="change('move')">Move selected point to coordinates</button>
    <button @click="removeService(study,source);source=target=''">Remove point and links</button>
    <label>Destination · {{start.system}}<select v-model="target"><option value="">Choose point</option><option v-for="p in targets" :key="p.id" :value="p.id">#{{p.no}} {{p.type}} · {{p.level+1}} {{report.levels[p.level].name}}</option></select></label>
    <button :disabled="!target" @click="change('link')">Connect points</button>
  </template>
  <p v-if="error" role="alert">{{error}}</p>
  <details><summary>All connections · {{data.routes.length}}</summary>
    <div v-for="r in data.routes" :key="r.from+'-'+r.to">{{r.system}} #{{r.from}} → #{{r.to}} · {{num(r.length)}} m ({{num(r.vertical)}} m vertical) <button @click="unlink(r)">Disconnect</button></div>
  </details>
  <h3>All storeys · material lengths</h3>
  <table><thead><tr><th>System</th><th>Metres</th><th>+{{study.waste}}%</th></tr></thead>
  <tbody><tr v-for="(m,k) in data.lengths" :key="k"><th :style="{color:colours[k]}">{{k}}</th><td>{{num(m)}}</td><td>{{num(data.order[k])}}</td></tr></tbody></table>
  <span v-for="(v,k) in data.counts" :key="k">{{k}} × {{v}} · </span>
  <p>Dashed rings mark risers. Concept estimates exclude fittings, obstacle checks, drainage slope and electrical sizing.</p>
  <button @click="save">Export printable installation plans</button>
 </section>
</template>
<style scoped>
.services{padding:12px;border:1px solid #adbfbc;background:white}
.drawing{cursor:crosshair}.drawing :deep(svg){display:block;width:100%;height:310px}
</style>
