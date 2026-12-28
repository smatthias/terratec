<script setup>
import {computed,ref,watch} from 'vue';
import {baySections,sectionSvg,sectionDocument} from '../shared/cabinet-details.mjs';
const props=defineProps(['design']);
const bay=ref(0);
const sections=computed(()=>baySections(props.design));
const section=computed(()=>sections.value[bay.value]??sections.value[0]);
watch(()=>props.design,()=>{bay.value=0;});
function save(text,name,type){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
  <section class="details">
    <label>Section through bay<select v-model="bay">
      <option v-for="s in sections" :key="s.bay" :value="s.bay-1">Bay {{s.bay}} · {{+s.width.toFixed(3)}} mm clear</option>
    </select></label>
    <div class="diagram" v-html="sectionSvg(section)"></div>
    <small>Quarter-width section · X from cabinet left · panel numbers match the assembly schedule.</small>
    <ol><li v-for="step in section.steps" :key="step">{{step}}</li></ol>
    <button type="button" @click="save(sectionDocument(design),'cabinet-sections.html','text/html')">Export all bay sections</button>
  </section>
</template>
<style scoped>
.details{display:grid;gap:8px;min-width:0}
.diagram{background:white;overflow:auto;padding:6px}
.diagram :deep(svg){display:block;width:100%;height:auto;max-height:420px}
ol{margin:0;padding-left:18px}
</style>
