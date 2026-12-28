<script setup>
import {ref,shallowRef,watch} from 'vue';
import {cabinetFootprint} from '../shared/furniture.mjs';
import {bounds} from '../shared/geometry.mjs';
import {designOptions,sampleRates} from '../shared/design-options.mjs';
const props=defineProps({project:{type:Object,required:true},disabled:Boolean});
const emit=defineEmits(['choose']);
const prompt=ref('add 2 cabinets'),rates=ref({...sampleRates}),options=shallowRef([]),error=ref('');
watch([prompt,rates,()=>props.project],()=>{options.value=[];error.value='';},{deep:true,flush:'sync'});
function compare(){
  if(props.disabled)return;
  options.value=[];error.value='';
  try{options.value=designOptions(props.project,prompt.value,rates.value);}
  catch(e){error.value=e.message;}
}
function view(room){
  const b=bounds(room.outline);
  return [b.minX-.1,b.minZ-.1,b.width+.2,b.depth+.2].join(' ');
}
const points=outline=>outline.map(p=>p.x+','+p.z).join(' ');
</script>
<template>
  <section aria-label="Compare design options">
    <h3>Compare design options</h3>
    <p>Local instructions use these patterns. Combine wall edits with a semicolon.</p>
    <fieldset :disabled="disabled">
      <button v-for="example in ['add 2 cabinets','add 3 birch cabinets 800 x 500 x 900 mm','set north to 5 m','set north and east to 85 degrees','make north and east equal length']" :key="example" @click="prompt=example">{{ example }}</button>
      <label>Instruction<input v-model="prompt" maxlength="500" @keydown.enter.prevent="compare"></label>
      <details><summary>Sample panel rates · EUR/m²</summary>
        <label v-for="(_,key) in rates" :key="key">{{ key }}<input v-model.number="rates[key]" type="number" min="0" max="10000" step=".01"></label>
      </details>
      <p>Width × depth × height defaults to 800 × 500 × 900 mm. Estimates cover new panel blanks only. Lowest cost appears first.</p>
      <button @click="compare">Compare options</button>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="variants">
        <article v-for="option in options" :key="option.label">
          <strong>{{ option.label }}</strong>
          <svg :viewBox="view(option.room)" role="img" :aria-label="option.label+' floor plan'">
            <polygon :points="points(option.room.outline)" fill="#152936" stroke="#90abba" stroke-width=".035"/>
            <polygon v-for="(item,i) in option.room.furniture" :key="item.id" :points="points(cabinetFootprint(item))" :fill="i>=project.room.furniture.length?'#41d6ae':'#93a9b5'" stroke="#152936" stroke-width=".02"/>
          </svg>
          <p v-if="option.area">{{ option.area.toFixed(2) }} m² · €{{ (option.cents/100).toFixed(2) }}</p>
          <p v-else>{{ option.changed }} walls moved</p>
          <button @click="emit('choose',option.text)">Load for preview</button>
        </article>
      </div>
    </fieldset>
  </section>
</template>
<style scoped>
.variants{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:8px}
article{padding:8px;border:1px solid #587b85;border-radius:6px}
svg{display:block;width:100%;height:100px;margin-top:8px}
</style>
