<script setup>
import {ref,computed,watch,defineAsyncComponent} from 'vue';
import {inventory,inventoryKey,storeInventory,stockKey,optimizeCuts,printableCuts} from '../shared/cutting-optimizer.mjs';

const Forecast=defineAsyncComponent(()=>import('./ProductionForecast.vue'));
const options=ref(null),revision=ref(0);
function run(rank){return optimizeCuts(props.batches,{...options.value,rank});}
const props=defineProps({batches:{type:Array,required:true}});
const items=ref([]),raw=ref(null),storageOK=ref(false),message=ref(''),plan=ref(null);
const batchNo=ref(0),label=ref(''),width=ref(600),height=ref(400),locked=ref(true);
const grain=ref(false),kerf=ref(''),trim=ref(''),rates=ref({});
const stocks=computed(()=>[...new Map(props.batches.map(b=>[stockKey(b),b])).values()]);
const selected=computed(()=>props.batches[batchNo.value]);
const money=c=>c===null?'—':'€'+(c/100).toFixed(2);
const area=n=>(n/1e6).toFixed(3);
function reload(){
  plan.value=null;
  try{
    raw.value=localStorage.getItem(inventoryKey);
    items.value=inventory(raw.value===null?[]:JSON.parse(raw.value));
    storageOK.value=true;message.value='';
  }catch{items.value=[];storageOK.value=false;message.value='Inventory unavailable. Compare with full sheets only.';}
}
reload();
function save(next){
  try{
    raw.value=storeInventory(localStorage,raw.value,next);
    items.value=next;label.value='';message.value='Offcut inventory saved locally.';
  }catch(e){message.value=e.message;}
}
function add(){
  const {material,thickness}=selected.value;
  save([...items.value,{id:label.value.trim(),width:width.value,height:height.value,grain:locked.value,material,thickness}]);
}
watch(()=>props.batches,()=>{batchNo.value=0;label.value='';});
watch([()=>props.batches,items,grain,kerf,trim,rates],()=>{plan.value=null;},{deep:true});
function compare(){
  plan.value=null;
  try{
    if(storageOK.value&&localStorage.getItem(inventoryKey)!==raw.value)throw Error('Reload inventory before comparing.');
    const prices={};
    for(const b of stocks.value){
      const key=stockKey(b),value=rates.value[key];
      if(value!==undefined&&value!==''){
        if(!Number.isFinite(value)||value<0)throw Error('Enter a nonnegative price');
        prices[key]=Math.round(value*100);
      }
    }
    options.value={prices,offcuts:items.value,grain:grain.value,
      kerf:kerf.value===''?undefined:kerf.value,trim:trim.value===''?undefined:trim.value};
    plan.value=run();revision.value++;
    message.value='';
  }catch(e){message.value=e.message;}
}
function download(print,data){
  if(storageOK.value&&localStorage.getItem(inventoryKey)!==raw.value){
    message.value='Inventory changed. Reload and compare again.';plan.value=null;return;
  }
  const text=print?printableCuts(plan.value):JSON.stringify(data??plan.value,null,2);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:print?'text/html;charset=utf-8':'application/json'}));
  a.download=data?'production-forecast.json':print?'cutting-labels.html':'cut-comparison.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
</script>
<template>
<section class="optimizer" aria-label="Cutting comparison">
  <h3>Cutting comparison</h3>
  <p class="hint">Compare the same blanks and settings. Existing job files and quotes stay unchanged. Sheet prices are optional. Offcuts have zero purchase cost here.</p>
  <div class="pair">
    <label>Trial kerf (mm)<input type="number" placeholder="Batch default" min="0" max="20" step="any" v-model.number="kerf"></label>
    <label>Trial trim (mm)<input type="number" placeholder="Batch default" min="0" max="100" step="any" v-model.number="trim"></label>
  </div>
  <label><input type="checkbox" v-model="grain"> Lock grain along sheet length for all blanks</label>
  <label v-for="b in stocks" :key="stockKey(b)">{{ b.materialLabel }} · {{ b.thickness*1000 }} mm · {{ b.layout.stock.stockLengthMm }} × {{ b.layout.stock.stockWidthMm }} mm · EUR per sheet
    <input type="number" step="0.01" min="0" v-model.number="rates[stockKey(b)]">
  </label>
  <details>
    <summary>Local offcuts · {{ items.length }}</summary>
    <p class="hint">Enter measured stock in mm. Grain runs along X. Plans never consume stock automatically. Remove a piece after actual use.</p>
    <button type="button" @click="reload">Reload inventory</button>
    <template v-if="storageOK">
      <label>Match material and thickness<select v-model="batchNo">
        <option v-for="(b,i) in batches" :key="i" :value="i">B{{ b.number }} · {{ b.materialLabel }} · {{ b.thickness*1000 }} mm</option>
      </select></label>
      <label>Offcut label<input v-model="label" maxlength="60"></label>
      <div class="pair">
        <label>X (mm)<input v-model.number="width" type="number"></label>
        <label>Y (mm)<input v-model.number="height" type="number"></label>
      </div>
      <label><input type="checkbox" v-model="locked"> Lock this offcut’s grain</label>
      <button type="button" :disabled="!label.trim()||!selected" @click="add">Add offcut</button>
      <p v-for="r in items" :key="r.id">{{ r.id }} · {{ r.material }} {{ r.thickness*1000 }} mm · {{ r.width }} × {{ r.height }} {{ r.grain?'· locked':'' }}
        <button type="button" @click="save(items.filter(row=>row.id!==r.id))">Remove {{ r.id }}</button></p>
    </template>
  </details>
  <button type="button" @click="compare">Compare cutting plans</button>
  <p role="status">{{ message }}</p>
  <template v-if="plan">
    <Forecast :key="revision" :run="run" :plan="plan" :items="items" :enabled="storageOK" @export="download(false,$event)" @select="plan=$event" @save="save"/>
    <strong data-testid="cut-totals">{{ plan.purchased }} new sheets · {{ plan.usedOffcuts.length }} offcuts</strong>
    <p v-if="plan.blocked" role="alert">Unplaced panels remain. Printing is blocked.</p>
    <p v-else-if="plan.saved===null">The baseline could not fit every blank. Savings are unavailable.</p>
    <p v-else>{{ plan.saved }} sheets saved · {{ plan.savingsCents===null?'Enter every sheet price for total savings':money(plan.savingsCents)+' purchase savings' }}</p>
    <button type="button" @click="download(false)">Export comparison JSON</button>
    <button type="button" :disabled="plan.blocked" @click="download(true)">Export printable cutting labels</button>
    <article v-for="b in plan.results" :key="b.number">
      <h4>B{{ b.number }} · {{ b.material }} · {{ b.thicknessMm }} mm</h4>
      <p>{{ b.baseline }} → {{ b.purchased }} new sheets · {{ money(b.savingsCents) }} saved</p>
      <p v-if="b.saved!==null">Unused area including trim and kerf {{ area(b.baselineUnused) }} → {{ area(b.unused) }} m² · {{ (b.utilisation*100).toFixed(1) }}% used</p>
      <p v-for="p in b.unplaced" :key="p.id">Unplaced · {{ p.cabinetName }} / {{ p.part }}</p>
      <figure v-for="(s,i) in b.sheets" :key="i">
        <figcaption>{{ s.offcut?'Offcut '+s.offcut:'Sheet '+(i+1) }} · {{ s.width }} × {{ s.height }} mm</figcaption>
        <svg :viewBox="'0 0 '+s.width+' '+s.height" role="img" :aria-label="'Cutting layout '+(i+1)">
          <rect width="100%" height="100%" fill="#dce4ec"/>
          <rect v-for="(r,j) in s.free" :key="'r'+j" v-bind="r" fill="#ffdfaa"><title>Remainder {{ r.width }} × {{ r.height }} mm</title></rect>
          <g v-for="(p,j) in s.panels" :key="j">
            <rect :x="p.x" :y="p.y" :width="p.width" :height="p.height" fill="#9dd9ca" stroke="#173d45" stroke-width="2">
              <title>{{ p.cabinetName }} · {{ p.part }} · {{ p.width }} × {{ p.height }} mm {{ p.rotated?'rotated':'' }}</title>
            </rect>
            <text :x="p.x+p.width/2" :y="p.y+p.height/2" text-anchor="middle" :font-size="Math.min(38,p.height*.6,p.width/3)" fill="#153444">{{ j+1 }}</text>
          </g>
        </svg>
        <small>Amber shows remaining rectangles. Measure before adding to inventory.</small>
      </figure>
    </article>
  </template>
</section>
</template>
<style scoped>
.optimizer{display:grid;gap:8px;min-width:0;padding:10px;border:1px solid #72869966;border-radius:10px;overflow-wrap:anywhere}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.optimizer input:not([type=checkbox]),.optimizer select{min-width:0;max-width:100%;width:100%;box-sizing:border-box}
.optimizer figure{margin:12px 0}.optimizer svg{width:100%;max-height:300px}.optimizer summary{cursor:pointer}
</style>
