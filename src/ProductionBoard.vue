<script setup>
import {ref,computed,watch,onMounted,defineAsyncComponent} from 'vue';
import {productionBoard,productionParts,quoteBreakdown,inspectionKey,readInspections,saveInspection,productionSheet} from '../shared/production-board.mjs';

const props=defineProps({jobs:Array,record:Object,revision:Object,busy:Boolean});
const Management=defineAsyncComponent(()=>import('./ManagementDashboard.vue'));
const managing=ref(false);
const Quality=defineAsyncComponent(()=>import('./QualityPanel.vue'));
defineEmits(['open','schedule','capacity','refresh','quality']);
const now=new Date();
const day=ref(now.toISOString().slice(0,10));
const reservations=ref(null),scheduleError=ref(''),loading=ref(false),attention=ref(false),search=ref('');
async function loadSchedule(){
  if(loading.value)return;
  loading.value=true;
  reservations.value=null;
  scheduleError.value='';
  try{
    const response=await fetch('/api/workshops/schedule');
    if(!response.ok)throw Error();
    const data=await response.json();
    if(!Array.isArray(data.reservations))throw Error();
    reservations.value=data.reservations;
  }catch{scheduleError.value='Schedule unavailable. Reserved time is unknown.';}
  finally{loading.value=false;}
}
onMounted(loadSchedule);
const board=computed(()=>productionBoard(props.jobs,day.value,reservations.value));
const visible=computed(()=>board.value.lanes.map(lane=>({...lane,jobs:lane.jobs.filter(j=>
  (!attention.value||j.workflowState==='blocked'||['Overdue','Due on date'].includes(j.deadline))&&
  (j.name+' '+j.workshop+' '+j.id).toLowerCase().includes(search.value.trim().toLowerCase()))})).filter(l=>l.jobs.length));
const stale=computed(()=>props.record&&props.jobs.find(job=>job.id===props.record.id)?.updatedAt!==props.record.updatedAt);
const key=computed(()=>props.revision?inspectionKey(props.record.id,props.revision):'');
const parts=computed(()=>props.revision?productionParts(props.revision.manifest):[]);
const costs=computed(()=>props.revision?quoteBreakdown(props.revision):[]);
const history=ref(null),raw=ref(null),message=ref(''),actor=ref(''),note=ref(''),index=ref(0);
function reload(){
  message.value='';history.value=null;
  if(!key.value)return;
  try{
    raw.value=localStorage.getItem(key.value);
    history.value=readInspections(raw.value,parts.value);
  }catch{message.value='Inspection history unavailable. Existing records have been left untouched.';}
}
watch(key,()=>{index.value=0;note.value='';actor.value='';reload();},{immediate:true});
function inspect(outcome){
  try{
    const event={index:index.value,actor:actor.value.trim(),outcome,note:note.value.trim(),at:new Date().toISOString()};
    raw.value=saveInspection(localStorage,key.value,raw.value,parts.value,event);
    history.value=readInspections(raw.value,parts.value);
    note.value='';message.value='Inspection saved in this browser.';
  }catch(error){message.value=error.message;}
}
function download(){
  try{
    if(localStorage.getItem(key.value)!==raw.value)throw Error('Reload inspections before export.');
    const text=productionSheet(props.record.name,props.revision,history.value);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'text/html;charset=utf-8'}));
    link.download='workshop-r'+props.revision.number+'.html';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }catch(error){message.value=error.message;}
}
</script>
<template>
<section class="production" aria-label="Production dashboard">
  <h4>Production dashboard</h4>
  <label>Planning date (UTC)<input type="date" v-model="day" required></label>
  <button type="button" :disabled="busy||loading" @click="$emit('refresh');loadSchedule()">Refresh production data</button>
  <button type="button" @click="$emit('schedule')">Show resource calendar</button>
  <button type="button" @click="$emit('capacity')">Show capacity plan</button>
  <button type="button" :aria-expanded="managing" @click="managing=!managing">Management dashboard</button>
  <Management v-if="managing" :day="day" :jobs="jobs" :busy="busy" @open="$emit('open',$event)"/>
  <p v-if="scheduleError" role="status">{{ scheduleError }}</p>
  <template v-if="day">
    <div class="metrics">
      <b>{{ board.active }} active</b><b>{{ board.sheets }} active sheets</b>
      <b>{{ board.overdue }} overdue</b><b>{{ board.due }} due on date</b>
      <b>{{ board.reserved??'—' }} min reserved</b>
    </div>
    <p class="hint">Totals cover all latest jobs. Deadlines and booked minutes use the planning date. Refresh after calendar edits.</p>
    <label>Find production cards<input type="search" v-model="search"></label>
    <label><input type="checkbox" v-model="attention"> Blocked, overdue or due on date</label>
    <div class="lanes">
      <div v-for="lane in visible" :key="lane.state">
        <strong>{{ lane.state }} · {{ lane.jobs.length }}</strong>
        <button type="button" v-for="job in lane.jobs" :key="job.id" :disabled="busy"
          :class="{urgent:job.deadline==='Overdue'||lane.state==='blocked'}" @click="$emit('open',job.id)">
          <b>{{ job.name }} · r{{ job.revision }}</b>
          <span>{{ job.workshop||'Unassigned' }} · {{ job.summary.panels }} panels</span>
          <span>{{ job.deadline }} {{ job.dueDate }} · {{ job.minutes??'—' }} min reserved</span>
          <span v-if="job.blockingIssues">{{ job.blockingIssues }} blocking issues</span>
        </button>
      </div>
    </div>
    <p v-if="!visible.length">No matching production cards.</p>
  </template>
  <p v-if="!revision">Open a card to view components and inspections.</p>
  <section v-else aria-label="Production job sheet">
    <h4>{{ record.name }} · r{{ revision.number }}</h4>
    <p v-if="stale">Job record changed. Reopen its card before inspecting.</p>
    <p v-else-if="revision.number!==record.revisions.length">Historical revision · read only</p>
    <p>{{ revision.manifest.validation.status }} · {{ parts.length }} components</p>
    <p v-for="(issue,i) in revision.manifest.validation.issues" :key="i">{{ issue.message }}</p>
    <details><summary>Materials and saved pricing</summary>
      <p v-for="batch in revision.manifest.batches" :key="batch.number">{{ batch.materialLabel }} · {{ batch.thickness*1000 }} mm · {{ batch.layout.sheets.length }} sheets · {{ batch.panelCount }} panels</p>
      <p v-for="group in revision.manifest.profiles" :key="group.key">{{ group.label }} · {{ group.count }} pieces · {{ group.totalLengthMm }} mm</p>
      <p v-if="!costs.length">No matching saved quote.</p>
      <p v-for="[label,value] in costs" :key="label">{{ label }} · {{ value }}</p>
    </details>
    <Quality :key="key" :job="record" :revision="revision" :parts="parts" :disabled="busy||stale" @save="$emit('quality',$event)"/>
    <p class="hint">Quick inspections stay in this browser, outside job backups. They do not change fulfilment or grant production approval.</p>
    <button type="button" @click="reload">Reload inspections</button>
    <template v-if="history">
      <b data-testid="inspection-count">{{ history.passed }}/{{ parts.length }} passed · {{ history.rejected }} rejected</b>
      <fieldset v-if="parts.length" :disabled="busy||stale||revision.status!=='reviewed'||revision.number!==record.revisions.length||revision.manifest.validation.status==='blocked'||['cancelled','completed'].includes(revision.fulfilment?.status)">
        <label>Inspect component<select v-model="index" @change="note=''">
          <option v-for="(p,i) in parts" :key="i" :value="i">{{ i+1 }} · {{ p.name }} · {{ history.latest.get(i)?.outcome||'Unchecked' }}</option>
        </select></label>
        <p>{{ parts[index]?.stock }} · {{ parts[index]?.material }} · {{ parts[index]?.size }}</p>
        <label>Inspector<input v-model="actor" maxlength="80"></label>
        <label>Inspection notes<textarea v-model="note" maxlength="500"></textarea></label>
        <button type="button" :disabled="!actor.trim()" @click="inspect('passed')">Record pass</button>
        <button type="button" :disabled="!actor.trim()||!note.trim()" @click="inspect('rejected')">Record rejection</button>
      </fieldset>
      <details><summary>Inspection history · {{ history.events.length }}</summary>
        <p v-for="(e,i) in history.events" :key="i">#{{ e.index+1 }} · {{ e.outcome }} · {{ e.actor }} · {{ e.at }} · {{ e.note }}</p>
      </details>
      <button type="button" @click="download">Export printable job sheet</button>
    </template>
    <p role="status">{{ message }}</p>
  </section>
</section>
</template>
<style scoped>
.production{padding:10px;border:1px solid #72869966;border-radius:10px;overflow-wrap:anywhere;min-width:0}
.metrics,.lanes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:8px;margin:10px 0}
.metrics b,.lanes>div{border-radius:8px;padding:8px;background:#599bb71a;min-width:0}
.lanes button{display:grid;text-align:left;width:100%;margin-top:6px;white-space:normal;gap:4px;height:auto}
.lanes span{font-size:.86em}.lanes .urgent{border-inline-start:4px solid #e5843a}
.production fieldset,.production select{min-width:0;max-width:100%}.production summary{cursor:pointer;font-weight:600}
</style>
