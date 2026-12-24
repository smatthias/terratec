<script setup>
import {computed,ref,defineAsyncComponent} from 'vue';
const CuttingOptimizer=defineAsyncComponent(()=>import('./CuttingOptimizer.vue'));
const comparing=ref(false);
import {manufacturingBatches,manufacturingCsv,designProfiles} from '../shared/manufacturing.mjs';
import {handoffValidation} from '../shared/job-manifest.mjs';
import CabinetLayout from './CabinetLayout.vue';
const props=defineProps({furniture:{type:Array,required:true},designs:{type:Array,default:()=>[]},manifestResult:{type:String,default:''}});
const emit=defineEmits(['export','handoff','job','verify']);
const batches=computed(()=>manufacturingBatches(props.furniture,props.designs));
const profiles=computed(()=>designProfiles(props.furniture,props.designs));
const empty=computed(()=>!batches.value.length&&!profiles.value.length);
const validation=computed(()=>handoffValidation(batches.value,{profiles:profiles.value,designs:props.furniture.some(item=>item.type==='design')}));
function verifyFile(event){emit('verify',event.target.files?.[0]);event.target.value='';}
const count=key=>batches.value.reduce((n,b)=>n+b.layout[key].length,0);
</script>
<template>
  <section class="project-manufacturing" aria-label="Project manufacturing">
    <h2>Project manufacturing</h2>
    <button type="button" :disabled="!batches.length" :aria-expanded="comparing" @click="comparing=!comparing">Material optimizer</button>
    <CuttingOptimizer v-if="comparing&&batches.length" :batches="batches"/>
    <p data-testid="batch-summary">{{ batches.length }} batches · {{ count('sheets') }} sheets · {{ count('unplaced') }} unplaced</p>
    <p class="hint">Flat blanks share sheets by material, thickness, size, trim, rotation and kerf. Each batch numbers its own sheets. Layouts are estimates.</p>
    <button :disabled="empty" @click="emit('export',manufacturingCsv(furniture,designs))">Export project manufacturing CSV</button>
    <p data-testid="job-validation">Handoff: {{ validation.status }}</p>
    <ul><li v-for="issue in validation.issues" :key="issue.code+':'+issue.batch">{{ issue.severity }}: {{ issue.message }}{{ issue.count ? ' ('+issue.count+')' : '' }}</li></ul>
    <button :disabled="empty" @click="emit('job')">Export workshop job manifest</button>
    <label>Verify job manifest<input type="file" accept=".json,application/json" aria-label="Verify job manifest file" @change="verifyFile"></label>
    <p v-if="manifestResult" role="status" data-testid="manifest-result">{{ manifestResult }}</p>
    <button :disabled="empty" @click="emit('handoff')">Export printable workshop handoff</button><article v-for="batch in batches" :key="batch.number" :aria-label="`Manufacturing batch ${batch.number}`">
      <h3>Batch {{ batch.number }} · {{ batch.materialLabel }} · {{ (batch.thickness*1000).toFixed(1) }} mm</h3>
      <p>{{ batch.panelCount }} panels · {{ batch.cabinets.length }} {{ batch.cabinets.some(c=>c.kind==='design') ? 'items' : 'cabinets' }}</p>
      <ul><li v-for="cabinet in batch.cabinets" :key="cabinet.id">{{ cabinet.code }} · {{ cabinet.name }}</li></ul>
      <CabinetLayout :layout="batch.layout" scope="Batch"/>
    </article>
    <article v-if="profiles.length" aria-label="Profile cut list"><h3>Profile cut list</h3>
      <ul data-testid="profile-cut-list"><li v-for="profile in profiles" :key="profile.key">{{ profile.label }} · {{ profile.count }} pieces · {{ (profile.totalLengthMm/1000).toFixed(3) }} m</li></ul></article>
    <p v-if="empty" class="hint">Add a cabinet or place a design to create manufacturing batches.</p>
  </section>
</template>
