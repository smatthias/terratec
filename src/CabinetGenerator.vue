<script setup>
import {computed,ref,defineAsyncComponent} from 'vue';
import {cabinetRecipe,generateCabinet,cabinetPlanText,parseCabinetPlan,rateLabels} from '../shared/cabinet-generator.mjs';
import {MATERIALS,WOOD_IDS} from '../shared/materials.mjs';


const Advisor=defineAsyncComponent(()=>import('./CabinetAdvisor.vue'));
const advise=ref(false);
const Studio=defineAsyncComponent(()=>import('./CabinetStudio.vue'));
const Bays=defineAsyncComponent(()=>import('./CabinetBays.vue'));
const Assembly=defineAsyncComponent(()=>import('./CabinetAssembly.vue'));
const show=ref(false);
const emit=defineEmits(['create']);
const r=ref(cabinetRecipe()),error=ref('');
const dimensions={width:'Width',height:'Height',depth:'Depth',thickness:'Board thickness',edge:'Front edging',
  clearance:'Slide space per side',stockLengthMm:'Sheet length',stockWidthMm:'Sheet width'};
const preview=computed(()=>{
  try{return generateCabinet(r.value);}
  catch(e){return {error:e.message};}
});
function create(){
  if(!preview.value.error&&!preview.value.profiles.length)emit('create',{...preview.value.design,id:crypto.randomUUID()});
}
function download(){
  const text=cabinetPlanText(r.value,preview.value);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  a.download='cabinet-plan.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function load(event){
  const file=event.target.files[0];event.target.value='';
  if(!file)return;
  try{
    if(file.size>32768)throw Error('Cabinet plan exceeds 32 KiB');
    r.value=parseCabinetPlan(await file.text());error.value='';
  }catch(e){error.value=e.message;}
}
</script>
<template>
<section aria-label="Parametric cabinet" class="generator">
  <label>Cabinet design name<input v-model="r.name" maxlength="60"></label>
  <div class="dimensions">
    <label v-for="(label,key) in dimensions" :key="key">{{ label }} (mm)<input type="number" step="any" v-model.number="r[key]"></label>
  </div>
  <label>Pull spacing<select v-model="r.pitch"><option :value="0">Single knob</option><option v-for="p in [96,128,160]" :key="p" :value="p">{{ p }} mm</option></select></label>
  <Bays :r="r"/>
  <button type="button" :aria-expanded="advise" @click="advise=!advise">Cabinet advisor</button>
  <Advisor v-if="advise" :recipe="r" :generate="generateCabinet" @apply="r=$event"/>
  <Studio :materials="MATERIALS" :woods="WOOD_IDS" :recipe="r" :rate-labels="rateLabels" :preview="preview" @replace="r=$event"/>
  <p v-if="preview.error" role="alert">{{ preview.error }}</p>
  <template v-else>
    <p data-testid="cabinet-preview">{{ preview.panels.length }} panels · {{ preview.holes }} holes · €{{ (preview.totalCents/100).toFixed(2) }}</p>
    <div v-for="c in preview.costs" :key="c.key" class="line"><span>{{ rateLabels[c.key] }} × {{ +c.quantity.toFixed(3) }}</span><b>€{{ (c.cents/100).toFixed(2) }}</b></div>
    <p v-for="(warning,i) in preview.warnings" :key="i">{{ warning }}</p>
    <p class="hint">Sample rates exclude labour and tax. Front panels use core sizes. Check 5 mm pull, vent and shelf holes against actual fittings. Hinge pilots optional. Cup recesses and slide drilling excluded. Verify machining before use.</p>
    <template v-if="!preview.profiles.length">
    <button type="button" :aria-expanded="show" @click="show=!show">Assembly drawings</button>
    <Assembly v-if="show" :design="preview.design" :edges="preview.edges"/>
    <button type="button" @click="create">Create editable cabinet</button>
    </template>
    <button type="button" @click="download">Export cabinet plan</button>
  </template>
  <label>Load cabinet plan<input type="file" accept=".json" @change="load"></label>
  <p v-if="error" role="alert">{{ error }}</p>
  <p class="hint">Export the plan to reuse dimensions and rates. The new design stores independent panels and holes.</p>
</section>
</template>
<style scoped>
.line{display:flex;justify-content:space-between;font-size:12px}
.generator{display:grid;gap:8px;min-width:0}
.dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.generator label{display:grid;min-width:0;font-size:12px}.generator input,.generator select{width:100%;min-width:0;box-sizing:border-box}
</style>
