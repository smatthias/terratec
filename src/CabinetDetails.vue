<script setup>
import {computed,ref,watch} from 'vue';
import {frontCores,baySections,sectionSvg,sectionDocument,cornerTemplate} from '../shared/cabinet-details.mjs';
const props=defineProps(['design']);
const bay=ref(0),front=ref(0),kind=ref('fillet'),size=ref(12);
const sections=computed(()=>baySections(props.design));
const cores=computed(()=>frontCores(props.design));
const section=computed(()=>sections.value[bay.value]??sections.value[0]);
const core=computed(()=>cores.value[front.value]??cores.value[0]);
watch(()=>props.design,()=>{bay.value=front.value=0;});
const outline=computed(()=>{
  try{return {svg:cornerTemplate(core.value.p,kind.value,size.value)};}
  catch(e){return {error:e.message};}
});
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
    <template v-if="core">
      <label>Front core<select v-model="front"><option v-for="(c,i) in cores" :key="c.n" :value="i">#{{c.n}} · {{c.p.name}}</option></select></label>
      <label>Corner template<select v-model="kind"><option value="fillet">Fillet</option><option value="chamfer">45° chamfer</option></select></label>
      <label>{{kind==='fillet'?'Radius':'Setback'}} (mm)<input type="number" step="any" min="0" v-model.number="size"></label>
      <small>Drawing only. The saved plan, panel, costs and CNC outline stay rectangular. Orange marks face B.</small>
      <p v-if="outline.error" role="alert">{{outline.error}}</p>
      <template v-else>
        <div class="diagram" v-html="outline.svg"></div>
        <button type="button" @click="save(outline.svg,'panel-'+core.n+'-'+kind+'-'+size+'mm.svg','image/svg+xml')">Export corner SVG</button>
      </template>
    </template>
  </section>
</template>
<style scoped>
.details{display:grid;gap:8px;min-width:0}
.diagram{background:white;overflow:auto;padding:6px}
.diagram :deep(svg){display:block;width:100%;height:auto;max-height:420px}
ol{margin:0;padding-left:18px}
</style>
