<script setup>
import {computed,ref} from 'vue';
import {cabinetRecipe,generateCabinet,parseCabinetPlan,rateLabels} from '../shared/cabinet-generator.mjs';
import {WOOD_IDS,MATERIALS} from '../shared/materials.mjs';

const emit=defineEmits(['create']);
const r=ref(cabinetRecipe()),error=ref('');
const dimensions={width:'Width',height:'Height',depth:'Depth',thickness:'Board thickness',edge:'Front edging',
  clearance:'Slide space per side',stockLengthMm:'Sheet length',stockWidthMm:'Sheet width'};
const preview=computed(()=>{
  try{return generateCabinet(r.value);}
  catch(e){return {error:e.message};}
});
function create(){
  if(!preview.value.error)emit('create',{...preview.value.design,id:crypto.randomUUID()});
}
function download(){
  const {costs,totalCents,edges,holes}=preview.value;
  const text=JSON.stringify({format:'terratec-cabinet-plan',version:1,recipe:r.value,
    estimate:{currency:'EUR',costs,totalCents,edges,holes}},null,2);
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
  <label>Panel material<select v-model="r.material"><option v-for="id in WOOD_IDS" :key="id" :value="id">{{ MATERIALS[id].label }}</option></select></label>
  <div class="dimensions">
    <label v-for="(label,key) in dimensions" :key="key">{{ label }} (mm)<input type="number" step="any" v-model.number="r[key]"></label>
  </div>
  <label>Pull spacing<select v-model="r.pitch"><option :value="0">Single knob</option><option v-for="p in [96,128,160]" :key="p" :value="p">{{ p }} mm</option></select></label>
  <fieldset v-for="(bay,i) in r.bays" :key="i">
    <legend>Bay {{ i+1 }}</legend>
    <label>Front<select v-model="bay.kind" @change="bay.kind==='drawers' && (bay.count=Math.max(1,Math.min(6,bay.count)))">
      <option value="open">Open</option><option value="single">Single door</option>
      <option value="double">Double doors</option><option value="drawers">Drawer stack</option>
    </select></label>
    <div class="dimensions">
      <label>Width weight<input type="number" min="1" max="10" step="any" v-model.number="bay.weight"></label>
      <label>{{ bay.kind==='drawers'?'Drawers':'Shelves' }}<input type="number" v-model.number="bay.count"></label>
    </div>
    <button type="button" :disabled="r.bays.length===1" @click="r.bays.splice(i,1)">Remove bay {{ i+1 }}</button>
  </fieldset>
  <button type="button" :disabled="r.bays.length>=6" @click="r.bays.push({kind:'open',weight:1,count:1})">Add bay</button>
  <details><summary>Planning rates · EUR</summary>
    <label v-for="(label,key) in rateLabels" :key="key">{{ label }}<input type="number" min="0" step="0.01" v-model.number="r.rates[key]"></label>
  </details>
  <p v-if="preview.error" role="alert">{{ preview.error }}</p>
  <template v-else>
    <svg :viewBox="'0 0 '+r.width+' '+r.height" role="img" aria-label="Front elevation">
      <rect width="100%" height="100%" fill="#89664b"/>
      <g :transform="'translate(0 '+r.height+') scale(1 -1)'">
        <rect v-for="(b,i) in preview.layout" :key="i" :x="b.x" :y="r.thickness" :width="b.width" :height="r.height-2*r.thickness" fill="#263e4d"/>
        <template v-for="p in preview.design.parts" :key="p.id">
          <rect v-if="p.orientation==='horizontal'" :x="p.x" :y="p.y" :width="p.length" :height="p.thickness" fill="#c59f78"/>
        </template>
        <rect v-for="(f,i) in preview.fronts" :key="'f'+i" v-bind="f" :fill="'#'+MATERIALS[r.material].color.toString(16).padStart(6,'0')" stroke="#243545" stroke-width="2"/>
        <template v-for="p in preview.design.parts" :key="'pull'+p.id">
          <template v-if="p.orientation==='front'"><circle v-for="hole in p.features" :key="hole.id" :cx="p.x+hole.u" :cy="p.y+hole.v" r="6" fill="#142632"/></template>
        </template>
      </g>
    </svg>
    <p data-testid="cabinet-preview">{{ preview.design.parts.length }} panels · {{ preview.holes }} holes · €{{ (preview.totalCents/100).toFixed(2) }}</p>
    <div v-for="c in preview.costs" :key="c.key" class="line"><span>{{ rateLabels[c.key] }} × {{ +c.quantity.toFixed(3) }}</span><b>€{{ (c.cents/100).toFixed(2) }}</b></div>
    <p v-for="(warning,i) in preview.warnings" :key="i">{{ warning }}</p>
    <p class="hint">Sample rates exclude labour and tax. Front panels use core sizes. Check 5 mm pull and shelf holes against actual fittings. Hinges and slide pairs are counted only. Verify machining before use.</p>
    <button type="button" @click="download">Export cabinet plan</button>
    <button type="button" @click="create">Create editable cabinet</button>
  </template>
  <label>Load cabinet plan<input type="file" accept=".json" @change="load"></label>
  <p v-if="error" role="alert">{{ error }}</p>
  <p class="hint">Export the plan to reuse dimensions and rates. The new design stores independent panels and holes.</p>
</section>
</template>
<style scoped>
.generator{display:grid;gap:8px;min-width:0}.generator fieldset{min-width:0;border:1px solid #71889477;border-radius:8px}
.dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.generator label{display:grid;min-width:0;font-size:12px}.generator input,.generator select{width:100%;min-width:0;box-sizing:border-box}
.generator svg{width:100%;max-height:210px;background:#2337490d}.line{display:flex;justify-content:space-between;font-size:12px}
</style>
