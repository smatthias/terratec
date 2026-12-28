<script setup>
import {computed,ref,watch,defineAsyncComponent} from 'vue';
import {inventoryKey,inventory} from '../shared/cutting-optimizer.mjs';
import {libraryKey,toolLibrary,writeTools,validateTool,productionPlan} from '../shared/cabinet-run.mjs';
const Twin=defineAsyncComponent(()=>import('./WorkshopTwin.vue'));
const Procurement=defineAsyncComponent(()=>import('./Procurement.vue'));
const opened=ref(false),buying=ref(false);
const props=defineProps(['preview','recipe','stock','diameter','profile']);
const emit=defineEmits(['diameter','position']);
const tools=ref([]),raw=ref(null),selected=ref(''),name=ref('Planning example'),step=ref(3),feed=ref(1000);
const info=ref(''),available=ref(false),items=ref([]),inventoryRaw=ref(null),inventoryOK=ref(false);
const reuse=ref(false),plan=ref(null),error=ref(''),panel=ref(''),progress=ref(0);
const tool=computed(()=>({name:name.value,diameter:props.diameter,step:step.value,feed:feed.value}));
const profiles=computed(()=>plan.value?.sequence?.filter(s=>s.stage==='Profile')??[]);
const active=computed(()=>profiles.value.find(s=>s.id===panel.value)??profiles.value[0]);
const pass=computed(()=>Math.min(active.value.depths.length-1,Math.floor(progress.value*active.value.depths.length/100)));
const money=c=>c===null?'Unavailable':'€'+(c/100).toFixed(2);
function reload(){
  plan.value=null;
  try{
    raw.value=localStorage.getItem(libraryKey);
    tools.value=toolLibrary(raw.value);selected.value='';available.value=true;info.value='';
  }catch{available.value=false;info.value='Local cutter library unavailable. Existing data kept.';}
  try{
    inventoryRaw.value=localStorage.getItem(inventoryKey);
    items.value=inventory(inventoryRaw.value===null?[]:JSON.parse(inventoryRaw.value));
    inventoryOK.value=true;
  }catch{inventoryOK.value=false;reuse.value=false;items.value=[];}
}
reload();
function load(){
  const t=tools.value.find(t=>t.name===selected.value);
  if(t){name.value=t.name;feed.value=t.feed;step.value=t.step;emit('diameter',t.diameter);}
}
function edit(remove){
  try{
    const next=tools.value.filter(t=>t.name!==selected.value);
    if(!remove)next.push(validateTool(tool.value));
    raw.value=writeTools(localStorage,raw.value,next);
    tools.value=next;selected.value=remove?'':next.at(-1).name;info.value=remove?'Preset deleted.':'Preset saved locally.';
  }catch(e){info.value=e.message;}
}
function compare(){
  plan.value=null;error.value='';
  try{
    if(reuse.value&&localStorage.getItem(inventoryKey)!==inventoryRaw.value)throw Error('Inventory changed. Reload before comparison.');
    plan.value=productionPlan(props.preview,props.recipe,props.stock,tool.value,reuse.value?items.value:[]);
    panel.value=props.profile?.panel??profiles.value[0]?.id??'';progress.value=0;
  }catch(e){error.value=e.message;}
}
watch([tool,()=>props.stock,reuse],()=>{plan.value=null;error.value='';});
watch(panel,()=>{progress.value=0;});
watch([progress,active,()=>props.profile],()=>{
  if(active.value&&props.profile?.panel===active.value.id)
    emit('position',Math.max(0,Math.min(100,progress.value*active.value.depths.length-pass.value*100)));
});
function save(){
  if(reuse.value){
    try{
      if(localStorage.getItem(inventoryKey)!==inventoryRaw.value)throw Error();
    }catch{plan.value=null;error.value='Reload inventory before exporting.';return;}
  }
  const link=document.createElement('a');
  const report={format:'terratec-cabinet-scenario',version:1,recipe:props.recipe,stock:props.stock.stock,
    scope:'Profile feed time only. Planning sequence, no NC commands or inventory reservations.',...plan.value};
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.download='cabinet-run.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
  <section class="run" aria-label="Production planning">
    <b>Local cutter library · {{diameter}} mm</b>
    <label>Preset<select v-model="selected" @change="load"><option value="">New preset</option>
      <option v-for="t in tools" :key="t.name" :value="t.name">{{t.name}} · {{t.diameter}} mm</option>
    </select></label>
    <label>Tool name<input v-model="name" maxlength="60"></label>
    <label>Depth per pass (mm)<input type="number" step="0.1" v-model.number="step"></label>
    <label>Profile feed (mm/min)<input type="number" v-model.number="feed"></label>
    <small>Example values for estimates only. Diameter follows the cutter field above.</small>
    <button type="button" :disabled="!available" @click="edit(false)">{{selected?'Update preset':'Save preset'}}</button>
    <button v-if="selected" type="button" :disabled="!available" @click="edit(true)">Delete selected preset</button>
    <span role="status">{{info}}</span>
    <button type="button" @click="reload">Reload tools and inventory</button>
    <label v-if="inventoryOK"><input type="checkbox" v-model="reuse"> Compare with local offcuts ({{items.length}} on file)</label>
    <span v-else>Inventory unavailable. Full sheets only.</span>
    <button type="button" @click="compare">Plan production</button>
    <span v-if="error" role="alert">{{error}}</span>
    <p v-if="plan?.blocked" role="alert">Unplaced panels · {{plan.missing.join(', ')}}</p>
    <template v-else-if="plan">
      <b>{{plan.purchased}} new sheets · {{money(plan.cost)}}</b>
      <span>Original layout {{money(plan.baselineCost)}} · optimised fresh stock {{money(plan.freshCost)}}</span>
      <span v-if="plan.freshCost!==null">Offcut savings {{money(plan.freshCost-plan.cost)}}</span>
      <span>Offcuts proposed · {{plan.offcuts.join(', ')||'none'}}</span>
      <b>{{plan.minutes.toFixed(2)}} min profile feed · {{(plan.travel/1000).toFixed(2)}} m</b>
      <small>Excludes drilling, entry, retracts, acceleration, workholding and setup. Stock costs exclude labour and hardware. No inventory changes.</small>
      <label>Panel passes<select v-model="panel"><option v-for="s in profiles" :key="s.id" :value="s.id">{{s.name}}</option></select></label>
      <label>Pass {{pass+1}} / {{active.depths.length}} · target {{active.depths[pass].toFixed(2)}} mm deep
        <input type="range" min="0" max="100" step="0.1" v-model.number="progress"></label>
      <svg viewBox="0 0 300 60" role="img" aria-label="Pass depth progression">
        <rect v-for="(d,i) in active.depths" :key="i" :x="300*i/active.depths.length" y="0" :width="300/active.depths.length"
          :height="60*d/recipe.thickness" :fill="i===pass?'#e96121':i<pass?'#16796c':'#a9bacc'"/>
      </svg>
      <span>{{active.mm.toFixed(1)}} mm per pass · {{active.minutes.toFixed(2)}} min</span>
      <details><summary>Planning sequence · {{plan.sequence.length}} steps</summary>
        <ol><li v-for="(s,i) in plan.sequence" :key="i">{{s.source}} · {{s.stage}} ·
          {{s.drills?s.drills.map(d=>d.name+' × '+d.count).join(', '):s.name+' · '+s.depths.length+' passes'}}</li></ol>
      </details>
      <button type="button" @click="save">Export production scenario</button>
      <button type="button" :aria-expanded="opened" @click="opened=!opened">Digital workshop</button>
      <button type="button" :aria-expanded="buying" @click="buying=!buying">Inventory and procurement</button>
      <Procurement v-if="buying" :plan="plan" :preview="preview" :recipe="recipe" :reuse="reuse" :inventory-raw="inventoryRaw"/>
      <Twin v-if="opened" :plan="plan"/>
    </template>
  </section>
</template>
<style scoped>
.run{display:grid;min-width:0;gap:8px;overflow-wrap:anywhere}
.run select{max-width:100%}.run svg{width:100%}.run input[type=checkbox]{width:auto}
.run ol{padding-left:20px;max-height:250px;overflow:auto}
</style>
