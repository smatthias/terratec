<script setup>
import {computed,ref} from 'vue';
import {defaultWorkshop,simulateWorkshop,alternatives,positionAt,stations,columns,rows} from '../shared/workshop-twin.mjs';
const props=defineProps(['plan']);
const layout=ref(defaultWorkshop()),mode=ref(0),selected=ref(0),clock=ref(0);
const previous=ref(null),message=ref(''),key='terratec.workshop-layout.v1';
const fields={metres:'Cell size (m)',speed:'Transport (m/min)',setup:'Setup per drill or router visit (min)',
  seconds:'Seconds per hole',finish:'Finish per panel (min)',shift:'Shift length (min)'};
const result=computed(()=>{
  try{return simulateWorkshop(props.plan,layout.value);}
  catch(e){return {error:e.message};}
});
const options=computed(()=>alternatives(props.plan,layout.value));
const batch=computed(()=>result.value.batches[selected.value]);
const time=computed(()=>clock.value/100*result.value.minutes);
const marker=computed(()=>positionAt(batch.value,time.value));
const num=n=>+n.toFixed(2);
const index=c=>layout.value.positions.indexOf(c);
const label=c=>stations[index(c)]??(layout.value.blocked.includes(c)?'Blocked':'Aisle');
function replace(s){
  previous.value=JSON.parse(JSON.stringify(layout.value));
  layout.value=JSON.parse(JSON.stringify(s));clock.value=0;message.value='';
}
function place(c){
  const next=JSON.parse(JSON.stringify(layout.value));
  const other=index(c),at=next.blocked.indexOf(c);
  if(mode.value===5){
    if(other>=0)return;
    if(at>=0)next.blocked.splice(at,1);else next.blocked.push(c);
  }else{
    if(at>=0||other===mode.value)return;
    if(other>=0)next.positions[other]=next.positions[mode.value];
    next.positions[mode.value]=c;
  }
  replace(next);
}
function store(load){
  try{
    if(load){
      const value=localStorage.getItem(key);
      if(!value)throw Error('No layout saved in this browser.');
      const s=JSON.parse(value);
      simulateWorkshop(props.plan,s);replace(s);
    }else{
      simulateWorkshop(props.plan,layout.value);
      localStorage.setItem(key,JSON.stringify(layout.value));
    }
    message.value=load?'Layout loaded.':'Layout saved in this browser.';
  }catch(e){message.value=e.message;}
}
function download(){
  const data={format:'terratec-workshop-simulation',version:1,units:'metres and minutes',
    assumptions:'Independent transfers, continuous shifts, no shared workers or machine commands',
    layout:layout.value,tool:props.plan.tool,result:result.value,alternatives:options.value};
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  link.download='workshop-simulation.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
 <section class="twin" aria-label="Digital workshop">
  <b>Workshop layout · 12 × 8 cells</b>
  <label>Place or swap<select v-model="mode">
    <option v-for="(s,i) in [...stations,'Toggle obstacle']" :key="s" :value="i">{{s}}</option>
  </select></label>
  <div class="map">
    <button v-for="c in columns*rows" :key="c" type="button" :title="label(c-1)"
      :aria-label="label(c-1)+' cell '+c" :class="{machine:index(c-1)>=0,wall:layout.blocked.includes(c-1)}"
      @click="place(c-1)">{{index(c-1)>=0?index(c-1)+1:''}}</button>
    <svg v-if="!result.error" viewBox="0 0 12 8" aria-label="Selected batch route">
      <polyline v-for="e in batch.events.filter(e=>e.path)" :key="e.to" :points="e.path.map(c=>[c%12+.5,Math.floor(c/12)+.5]).join(' ')" fill="none" stroke="#1b8778" opacity=".65" stroke-width=".12"/>
      <circle :cx="marker.xy[0]" :cy="marker.xy[1]" r=".25" fill="#ec6b25" stroke="white" stroke-width=".08"/>
    </svg>
  </div>
  <small>{{stations.map((s,i)=>(i+1)+' '+s).join(' · ')}}</small>
  <div><button type="button" :disabled="!previous" @click="replace(previous)">Undo / redo layout</button>
    <button type="button" @click="replace(defaultWorkshop())">Reset</button></div>
  <details><summary>Transport and station assumptions</summary>
    <label v-for="(text,k) in fields" :key="k">{{text}}<input type="number" step="any" v-model.number="layout[k]"></label>
    <label v-for="i in 3" :key="i">{{stations[i]}} units<input type="number" min="1" max="4" v-model.number="layout.capacity[i-1]"></label>
  </details>
  <div><button type="button" @click="store(false)">Save layout</button>
    <button type="button" @click="store(true)">Load layout</button></div>
  <span role="status">{{message}}</span>
  <p v-if="result.error" role="alert">{{result.error}}</p>
  <template v-else>
    <b>{{num(result.minutes)}} min · {{num(result.distance)}} m · {{result.shifts}} shifts</b>
    <label>Trace a stock batch<select v-model="selected" @change="clock=0">
      <option v-for="(b,i) in result.batches" :key="i" :value="i">{{b.source}}</option>
    </select></label>
    <label>{{num(time)}} min · {{marker.kind}}<input type="range" min="0" max="100" step="any" v-model.number="clock"></label>
    <details><summary>Batch timeline · {{batch.panels}} panels</summary>
      <button v-for="(e,i) in batch.events" :key="i" type="button" @click="clock=50*(e.start+e.end)/result.minutes">
        {{num(e.start)}}–{{num(e.end)}} · {{e.kind}} {{e.path?stations[e.to]:e.kind==='Queue'?stations[e.station]:'#'+e.lane}}
      </button>
    </details>
    <b>Highest utilisation · {{result.busiest}}</b>
    <div v-for="s in result.stats" :key="s.name">
      {{s.name}} × {{s.capacity}} · {{num(s.utilisation)}}% · {{num(s.wait)}} min queued
      <progress :value="s.utilisation" max="100" :aria-label="s.name"/>
    </div>
    <details><summary>Compare layout and capacity</summary>
      <div v-for="o in options" :key="o.label">
        <button type="button" @click="replace(o.settings)">{{o.label}}</button>
        {{num(o.minutes)}} min · {{num(o.distance)}} m
      </div>
      <small>Ranked by elapsed time, then distance. Select to apply a scenario.</small>
    </details>
    <small>Illustrative rates. One batch per sheet or offcut, independent transport, continuous shifts and parallel units at each station. No operator, aisle traffic or machine clearance checks. No live schedule changes.</small>
    <button type="button" @click="download">Export simulation JSON</button>
  </template>
 </section>
</template>
<style scoped>
.twin{display:grid;min-width:0;gap:8px}.map{position:relative;display:grid;grid-template-columns:repeat(12,1fr);grid-template-rows:repeat(8,1fr);aspect-ratio:1.5}
.map button{margin:0;min-width:0;min-height:0;padding:0;border:1px solid #fff;background:#dfeaea;color:#fff;border-radius:2px;font:11px system-ui}
.map button.machine{background:#18465b}.map button.wall{background:#858589}
.map svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.twin progress{width:100%;accent-color:#147d73}.twin select{max-width:100%}
</style>
