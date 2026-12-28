<script setup>
import {computed,ref,shallowRef,watch} from 'vue';
import {defaults,settings,compareProduction,remnants,reconcile} from '../shared/production-forecast.mjs';
const props=defineProps({run:Function,plan:Object,items:Array,enabled:Boolean});
const emit=defineEmits(['select','save','export']);
const labels={minimum:'Minimum reusable side (mm)',setup:'Setup per batch (min)',handling:'Handling per sheet or offcut (min)',seconds:'Handling per cut (s)',speed:'Cut speed (m/min)',hourly:'Shop rate (EUR/h)'};
const rates=ref({...defaults}),variants=shallowRef([]),error=ref(''),chosen=ref('Purchases');
const inputs=ref({}),confirmed=ref(false);
const pieces=computed(()=>props.plan.blocked?[]:remnants(props.plan,rates.value.minimum));
const money=c=>c===null?'Unpriced':'€'+(c/100).toFixed(2);
const area=n=>(n/1e6).toFixed(3);
function reset(){inputs.value={};confirmed.value=false;error.value='';}
watch(()=>props.plan,reset);
watch(rates,()=>{
  if(variants.value.length)select(variants.value[0]);
  variants.value=[];reset();
},{deep:true});
function select(row){
  chosen.value=row.label;
  emit('select',row.plan);
}
function compare(){
  reset();
  try{
    variants.value=compareProduction(props.run,rates.value);
    select(variants.value[0]);
  }catch(e){error.value=e.message;}
}
function toggle(piece,checked){
  confirmed.value=false;
  if(checked)inputs.value[piece.key]={key:piece.key,id:'',width:'',height:''};
  else delete inputs.value[piece.key];
}
function save(){
  try{
    settings(rates.value);
    emit('save',reconcile(props.items,props.plan,rates.value.minimum,Object.values(inputs.value),confirmed.value));
  }catch(e){error.value=e.message;}
}
function download(){
  const data={format:'terratec-production-forecast',version:1,rates:rates.value,selected:chosen.value,
    units:{time:'minutes',distance:'mm',area:'mm²',money:'EUR cents'},variants:variants.value};
  emit('export',data);
}
</script>
<template>
  <details>
    <summary>Production time, scrap and cost</summary>
    <p>Replace the sample rates with your shop values. Estimates include panel splits, handling and setup. Trim passes, tooling, finishing and tax are excluded.</p>
    <div class="fields">
      <label v-for="(label,key) in labels" :key="key">{{ label }}<input type="number" step="any" v-model.number="rates[key]"></label>
    </div>
    <button type="button" @click="compare">Compare production priorities</button>
    <template v-if="variants.length">
      <p>Each priority chooses a layout per batch. Scrap includes kerf, trim and pieces below the reusable size. Changing rates resets the selection.</p>
      <article v-for="row in variants" :key="row.label">
        <strong>{{ row.label }} · {{ row.plan.purchased }} new sheets · {{ row.plan.usedOffcuts.length }} offcuts</strong>
        <template v-if="row.estimate">
          <p>{{ row.estimate.minutes.toFixed(1) }} min · {{ row.estimate.cuts }} cuts · {{ (row.estimate.mm/1000).toFixed(2) }} m</p>
          <p>{{ area(row.estimate.scrap) }} m² scrap · {{ area(row.estimate.usable) }} m² recoverable</p>
          <p>Stock {{ money(row.estimate.material) }} · Shop {{ money(row.estimate.labour) }} · Total {{ money(row.estimate.total) }}</p>
          <button type="button" :aria-pressed="chosen===row.label" @click="select(row)">{{ chosen===row.label?'Selected':'View layout' }} · {{ row.label }}</button>
        </template>
        <p v-else>Incomplete layout</p>
      </article>
      <button type="button" @click="download">Export production forecasts</button>
      <details v-if="enabled&&!plan.blocked&&(pieces.length||plan.usedOffcuts.length)">
        <summary>After cutting · {{ chosen }} · return measured pieces</summary>
        <p>Remove used offcuts {{ plan.usedOffcuts.join(', ')||'—' }}. Select only retained rectangles. Measure in the layout orientation.</p>
        <div v-for="p in pieces" :key="p.key">
          <label><input type="checkbox" :checked="!!inputs[p.key]" @change="toggle(p,$event.target.checked)">B{{ p.batch }} · {{ p.source }} · X{{ p.x.toFixed(1) }} Y{{ p.y.toFixed(1) }} · {{ p.width.toFixed(1) }} × {{ p.height.toFixed(1) }} mm</label>
          <template v-if="inputs[p.key]">
            <label>New label<input v-model="inputs[p.key].id" maxlength="60"></label>
            <label v-for="axis in ['width','height']" :key="axis">Measured {{ axis }} (mm)<input type="number" step="any" v-model.number="inputs[p.key][axis]"></label>
          </template>
        </div>
        <label><input type="checkbox" v-model="confirmed">I used this layout and verified the pieces.</label>
        <button type="button" :disabled="!confirmed||(!plan.usedOffcuts.length&&!Object.keys(inputs).length)" @click="save">Update local inventory</button>
      </details>
    </template>
    <p role="alert" v-if="error">{{ error }}</p>
  </details>
</template>
<style scoped>
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
input:not([type=checkbox]){width:100%;box-sizing:border-box}
article{border-left:3px solid #649ba6;margin:10px 0;padding-left:8px}
article:has([aria-pressed=true]){border-color:#33c998}
summary{cursor:pointer}
</style>
