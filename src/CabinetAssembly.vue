<script setup>
import {computed,ref,watch,defineAsyncComponent} from 'vue';
import {assemblyRows,assemblySvg,assemblyDocument,panelDiagram} from '../shared/cabinet-assembly.mjs';
const Details=defineAsyncComponent(()=>import('./CabinetDetails.vue'));
const opened=ref(false);
const props=defineProps(['design','edges']);
const spread=ref(60),selected=ref(0);
const rows=computed(()=>assemblyRows(props.design,props.edges));
const current=computed(()=>rows.value[selected.value-1]);
watch(()=>props.design,()=>{selected.value=0;});
function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([assemblyDocument(props.design,props.edges,spread.value)],{type:'text/html;charset=utf-8'}));
  link.download='cabinet-assembly.html';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
  <section aria-label="Assembly drawings" class="assembly">
    <label>Exploded view · {{spread}}%
      <input type="range" min="0" max="150" step="5" v-model.number="spread">
    </label>
    <label>Highlight panel
      <select v-model="selected">
        <option :value="0">All {{rows.length}} panels</option>
        <option v-for="row in rows" :key="row.number" :value="row.number">{{row.number}} · {{row.name}}</option>
      </select>
    </label>
    <div class="drawing" v-html="assemblySvg(design,spread,selected)"></div>
    <div v-if="current" aria-live="polite">
      <b>{{current.name}}</b>
      <p>Core {{current.core}} mm</p>
      <p v-if="current.finished!=='—'">Finished {{current.finished}} mm</p>
      <div class="drawing" v-html="panelDiagram(design.parts[selected-1])"></div>
      <small>Face A solid · Face B dashed · U right, V up</small>
      <details v-if="current.holes.length"><summary>{{current.holes.length}} holes · face / U / V / Ø / depth (mm)</summary>
        <div v-for="(hole,i) in current.holes" :key="i">{{hole}}</div>
      </details>
    </div>
    <button type="button" @click="download">Export printable assembly</button>
    <small>All panels and drilling dimensions · A4 landscape HTML. Use written sizes, not the diagram scale.</small>
    <button type="button" :aria-expanded="opened" @click="opened=!opened">Sections and corner templates</button>
    <Details v-if="opened" :design="design"/>
  </section>
</template>
<style scoped>
.assembly{display:grid;gap:8px;min-width:0;font-size:12px}
.drawing{background:white;border-radius:6px;overflow:auto}
.drawing :deep(svg){display:block;width:100%;min-width:420px}
</style>
