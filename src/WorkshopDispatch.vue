<script setup>
import {computed,ref,watch} from 'vue';
import {demand,dispatch} from '../shared/workshop-dispatch.mjs';
const props=defineProps({jobs:Array,input:Object,revision:Number});
const details=ref([]),stock=ref({}),result=ref(null),busy=ref(false),error=ref(''),mode=ref('priority');
const materials=computed(()=>[...new Map(details.value.flatMap(j=>j.sheets.map(s=>[s.key,s.label])))]);
const plan=computed(()=>result.value?.[mode.value]);
const time=m=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':');
let version=0;
watch(()=>[props.jobs,props.revision,props.input],()=>{
  version++;details.value=[];stock.value={};error.value='';result.value=null;
},{deep:true});
watch([details,stock],()=>{result.value=null;error.value='';},{deep:true});
async function read(path){
  const res=await fetch('/api/'+path,{cache:'no-store'});
  if(!res.ok)throw Error('Could not load planning records. Reload jobs and preview again.');
  return res.json();
}
async function run(load){
  const token=version;
  busy.value=true;result.value=null;error.value='';
  try{
    if(load){
      const rows=[];
      for(const row of props.input.jobs){
        const job=props.jobs.find(j=>j.id===row.jobId);
        if(!job)throw Error('Reload the job register');
        const record=await read('jobs/'+encodeURIComponent(job.id));
        if(token!==version)return;
        rows.push(demand(job,record));
      }
      details.value=rows;stock.value={};
    }else{
      const [source,jobs]=await Promise.all([read('workshops/schedule'),read('jobs')]);
      if(token!==version)return;
      if(source.revision!==props.revision||details.value.some(j=>!jobs.some(current=>current.id===j.id&&current.updatedAt===j.updatedAt&&current.revision===j.revision&&current.workflowState===j.workflowState)))
        throw Error('Jobs or reservations changed. Reload the register and preview again.');
      result.value=dispatch(source,props.input,details.value,stock.value);
    }
  }catch(e){if(token===version)error.value=e.message;}
  finally{busy.value=false;}
}
function download(){
  const link=document.createElement('a');
  const data={format:'terratec-dispatch',version:1,input:props.input,details:details.value,stock:stock.value,...result.value};
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  link.download='workshop-dispatch.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
<details>
  <summary>Workshop priorities and delivery</summary>
  <p>Compare the listed order with priority first, then earliest due date and shortest work. Both respect prerequisites. This preview leaves reservations unchanged.</p>
  <fieldset :disabled="busy">
    <button type="button" @click="run(true)">Load job material requirements</button>
    <template v-if="details.length">
      <p>Enter available full sheets for this queue. Job demand includes the full revision, even for ongoing work. Count sheets already set aside for these jobs. Profiles and hardware require separate checks.</p>
      <label v-for="[key,label] in materials" :key="key">{{ label }} · available sheets
        <input type="number" min="0" step="1" v-model.number="stock[key]">
      </label>
      <fieldset v-for="job in details" :key="job.id">
        <legend>{{ job.name }} · r{{ job.revision }} · {{ job.dueDate||'Undated' }}</legend>
        <p v-for="s in job.sheets" :key="s.key">{{ s.count }} × {{ s.label }}</p>
        <label>Priority (9 highest)<input v-model.number="job.priority" type="number" min="0" max="9"></label>
        <label>Delivery days after production<input v-model.number="job.transit" type="number" min="0" max="365"></label>
        <label v-for="other in details.filter(j=>j.id!==job.id)" :key="other.id">
          <input type="checkbox" v-model="job.after" :value="other.id">After {{ other.name }}
        </label>
      </fieldset>
      <button type="button" @click="run(false)">Compare dispatch plans</button>
    </template>
  </fieldset>
  <p v-if="error" role="alert">{{ error }}</p>
  <template v-if="plan">
    <p>Schedule r{{ result.revision }} · calendar days · UTC. Incomplete jobs have no delivery date. Partial work holds its full sheet requirement.</p>
    <button v-for="key in ['queue','priority']" :key="key" type="button" :aria-pressed="key===mode" @click="mode=key">
      {{ key==='queue'?'Listed order':'Priority order' }} · {{ result[key].late }} late · {{ result[key].incomplete }} incomplete
    </button>
    <h5>Machine and operator load</h5>
    <figure v-for="r in plan.load" :key="r.id">
      <figcaption>{{ r.name }} · {{ r.kind }} · {{ r.load===null?'Closed':r.free===0?'Full':Math.round(r.load*100)+'% used' }}</figcaption>
      <div v-if="r.capacity" class="load"><span :style="{width:100*r.reserved/r.capacity+'%'}"></span><span :style="{width:100*r.planned/r.capacity+'%'}"></span></div>
      <small>{{ r.reserved }} reserved · {{ r.planned }} proposed · {{ r.free }} free min</small>
    </figure>
    <article v-for="row in plan.rows" :key="row.jobId">
      <strong>{{ row.name }} · {{ row.status }}</strong>
      <p v-if="row.delivery">Delivery {{ row.delivery }} · due {{ row.dueDate||'—' }}</p>
      <p v-else>{{ row.remainingMinutes }} min outstanding</p>
      <p v-if="row.bottleneck">{{ row.bottleneck }}</p>
      <p v-for="s in row.shortages" :key="s.label">Missing {{ s.missing }} × {{ s.label }}</p>
      <div v-for="s in row.segments" :key="s.date+s.startMinute">{{ s.date }} · {{ time(s.startMinute) }}–{{ time(s.endMinute) }}</div>
    </article>
    <button type="button" @click="download">Export both dispatch plans</button>
  </template>
</details>
</template>
<style scoped>
summary{cursor:pointer}figure,article{margin:10px 0;padding:8px;border:1px solid #6c849266;border-radius:6px}
.load{display:flex;height:10px;background:#8195a433;margin:6px 0}
.load span{background:#e2a04b}.load span+span{background:#29b699}
input[type=number]{width:100%;box-sizing:border-box}
</style>
