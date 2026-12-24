<script setup>
import {computed,ref,watch} from 'vue';
import {checks,severities,qualityReport,qualityCsv} from '../shared/workshop-quality.mjs';
const props=defineProps({job:Object,revision:Object,parts:Array,disabled:Boolean});
const emit=defineEmits(['save']);
const report=computed(()=>{
  try{return qualityReport(props.job,props.revision,props.parts);}
  catch(e){return {error:e.message};}
});
const writable=computed(()=>props.job.revisions.length===props.revision.number&&props.revision.status==='reviewed'&&
  props.revision.manifest.validation.status!=='blocked'&&!['cancelled','completed'].includes(props.revision.fulfilment?.status));
const index=ref(0),actor=ref(''),lot=ref(''),note=ref(''),checked=ref([]),owner=ref(''),category=ref(''),severity=ref(''),query=ref('');
const part=computed(()=>report.value.components?.[index.value]);
const matches=computed(()=>report.value.lots.filter(row=>row.lot.toLowerCase().includes(query.value.trim().toLowerCase())));
const required=computed(()=>!actor.value.trim()||!lot.value.trim()||!note.value.trim());
watch([index,()=>report.value.events?.length],()=>{
  note.value='';lot.value=part.value?.lot??'';owner.value='';category.value='';severity.value='';checked.value=[];
},{immediate:true});
function save(action){
  const reject=action==='reject';
  emit('save',{action,expectedCount:report.value.events.length,manifestSha256:report.value.manifestSha256,
    index:index.value,actor:actor.value.trim(),lot:lot.value.trim(),note:note.value.trim(),checked:[...checked.value],
    owner:reject?owner.value.trim():'',category:reject?category.value:'',severity:reject?severity.value:''});
}
function download(csv){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([csv?qualityCsv(report.value):JSON.stringify(report.value,null,2)],
    {type:csv?'text/csv;charset=utf-8':'application/json'}));
  link.download='quality-r'+props.revision.number+(csv?'.csv':'.json');
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
<details class="quality">
  <summary>Quality checks and rework · {{ report.passed??0 }}/{{ parts.length }} passed</summary>
  <p v-if="report.error" role="alert">{{ report.error }}</p>
  <template v-else>
    <p>Saving the first check requires all components to pass before workshop completion. This record is included in job backups. Quick inspections below remain separate.</p>
    <progress :max="parts.length||1" :value="report.passed" aria-label="Quality completion"></progress>
    <p role="status">{{ report.complete?'All components passed':report.events.length?'Completion on hold':'Checklist not started' }} · {{ report.defects }} defects logged · {{ report.open }} open · {{ report.critical }} critical open</p>
    <button v-for="p in report.components.filter(c=>c.defect)" :key="p.index" type="button" class="issue" @click="index=p.index">
      #{{ p.index+1 }} · {{ p.status }} · {{ p.defect.severity }} · {{ p.defect.category }} · {{ p.defect.owner }}
    </button>
    <label>Quality component<select v-model="index">
      <option v-for="p in report.components" :key="p.index" :value="p.index">#{{ p.index+1 }} · {{ p.name }} · {{ p.status }}</option>
    </select></label>
    <template v-if="part">
      <p>{{ part.stock }} · {{ part.material }} · {{ part.size }}</p>
      <p v-if="part.defect">Assigned to {{ part.defect.owner }} · {{ part.defect.note }}</p>
      <fieldset v-if="writable&&part.placed" :disabled="disabled">
        <legend>{{ part.status }}</legend>
        <label>Quality operator<input v-model="actor" maxlength="80"></label>
        <label>Material lot<input v-model="lot" :readonly="part.status==='Reinspect'" maxlength="80"></label>
        <label>Quality notes<textarea v-model="note" maxlength="500"></textarea></label>
        <template v-if="part.status==='Rework'">
          <p>Describe the repair or replacement and record the resulting material lot.</p>
          <button type="button" :disabled="required" @click="save('repair')">Send for reinspection</button>
        </template>
        <template v-else>
          <label v-for="c in checks" :key="c"><input type="checkbox" v-model="checked" :value="c">{{ c }}</label>
          <button type="button" :disabled="required||checked.length!==checks.length||!!category" @click="save('pass')">Pass quality checklist</button>
          <label>Defect category<select v-model="category"><option value="">None</option><option v-for="c in checks" :key="c" :disabled="checked.includes(c)">{{ c }}</option></select></label>
          <label>Defect severity<select v-model="severity"><option value="">Choose severity</option><option v-for="s in severities" :key="s">{{ s }}</option></select></label>
          <label>Rework owner<input v-model="owner" maxlength="80"></label>
          <button type="button" :disabled="required||!category||checked.includes(category)||!severity||!owner.trim()" @click="save('reject')">Open rework</button>
        </template>
      </fieldset>
      <p v-else>Read only. Use the latest open, reviewed job revision for quality checks.</p>
    </template>
    <template v-if="report.events.length">
      <label>Find material lot<input v-model="query" type="search"></label>
      <p v-for="row in matches" :key="row.lot">{{ row.lot }} · components {{ row.parts.join(', ') }}</p>
      <details><summary>Quality history · {{ report.events.length }}</summary>
        <p v-for="e in report.events" :key="e.number">{{ e.at }} · #{{ e.index+1 }} · {{ e.actor }} · {{ e.action }} · {{ e.lot }} · {{ e.checked.join(', ') }} {{ e.severity }} {{ e.category }} {{ e.owner }} · {{ e.note }}</p>
      </details>
      <button type="button" @click="download(false)">Export quality JSON</button>
      <button type="button" @click="download(true)">Export quality history CSV</button>
    </template>
  </template>
</details>
</template>
<style scoped>
.quality{margin:10px 0;padding:10px;border:1px solid #72869966;border-radius:8px;overflow-wrap:anywhere}
progress{width:100%;accent-color:#248477}.issue{border-inline-start:4px solid #db7841;white-space:normal;height:auto}
label{display:block;margin:6px 0}input:not([type=checkbox]),textarea,select{width:100%;box-sizing:border-box}
fieldset{min-width:0}summary{cursor:pointer}
</style>
