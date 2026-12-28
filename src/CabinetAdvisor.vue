<script setup>
import {computed,ref,shallowRef,watch} from 'vue';
import {compareCabinets,approveCabinet,priorities,readAdvice} from '../shared/cabinet-advisor.mjs';
const props=defineProps(['recipe','generate']),emit=defineEmits(['apply']);
const goal=ref('balanced'),report=shallowRef(null),selected=ref(null),advice=ref(null),error=ref(''),undo=ref(null);
const key=computed(()=>JSON.stringify(props.recipe));
const current=computed(()=>report.value?.rows.find(r=>!r.id));
const money=c=>'€'+(c/100).toFixed(2);
const sign=n=>n>0?'+'+n:String(n);
watch([key,goal],()=>{
  report.value=advice.value=selected.value=null;error.value='';
  if(undo.value?.after!==key.value)undo.value=null;
});
function compare(){
  selected.value=report.value=advice.value=null;error.value='';
  try{report.value=compareCabinets(props.recipe,goal.value,props.generate);}
  catch(e){error.value=e.message;}
}
function apply(){
  try{
    const next=approveCabinet(props.recipe,report.value,selected.value,props.generate);
    undo.value={before:key.value,after:JSON.stringify(next)};
    emit('apply',next);
  }catch(e){error.value=e.message;}
}
async function load(event){
  const file=event.target.files[0],snapshot=report.value;event.target.value='';
  if(!file)return;
  advice.value=null;error.value='';
  try{
    if(file.size>65536)throw Error('Use a review under 64 KiB');
    const text=await file.text();
    if(snapshot!==report.value)throw Error('Compare again before loading');
    advice.value=readAdvice(snapshot,text);
  }catch(e){error.value=e.message;}
}
function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'terratec-cabinet-comparison',version:1,
    ...report.value,weights:priorities[goal.value],advice:advice.value},null,2)],{type:'application/json'}));
  link.download='cabinet-comparison.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
 <section class="advisor" aria-label="Cabinet advisor">
  <label>Priority<select v-model="goal"><option v-for="(_,k) in priorities" :key="k">{{k}}</option></select></label>
  <button type="button" @click="compare">Compare layouts locally</button>
  <button v-if="undo" type="button" @click="emit('apply',JSON.parse(undo.before))">Undo approved change</button>
  <span v-if="error" role="alert">{{error}}</span>
  <template v-if="report">
   <b>Highest score · {{report.rows[0].label}}</b>
   <small>Relative score out of 100. Weights for cost, sheets, blank area and operations are {{priorities[goal].join(' / ')}}%. Each metric scores best divided by actual. Operations count panels plus holes. Estimates exclude labour and tax.</small>
   <p>Current · {{money(current.cents)}} · {{current.sheets}} sheets · {{current.area.toFixed(3)}} m² · {{current.operations}} operations</p>
   <label>Optional AI review file<input type="file" accept=".json" @change="load"></label>
   <p v-if="advice">Imported opinion · option {{advice.id}} · {{advice.reason}}</p>
   <article v-for="r in report.rows" :key="r.id" :class="{chosen:selected===r.id}">
    <b>{{r.id}} · {{r.label}} · {{r.score.toFixed(2)}}</b>
    <div class="bays" aria-label="Relative widths">
      <span v-for="(w,i) in r.widths" :key="i" :style="{flex:w}" :title="r.recipe.bays[i].kind+' · '+w+' mm'">{{i+1}}</span>
    </div>
    <div>Clear mm · {{r.widths.join(' / ')}}</div>
    <div>{{money(r.cents)}} · {{r.sheets}} sheets · {{r.area.toFixed(3)}} m²</div>
    <div>{{r.panels}} panels · {{r.holes}} holes</div>
    <div v-if="r.id">Change · {{money(r.delta.cents)}} · {{sign(r.delta.sheets)}} sheets · {{sign(r.delta.area)}} m² · {{sign(r.delta.operations)}} operations</div>
    <small>{{r.cam?'Generator CAM checks passed':'Shaped fronts · drawing only, CAM unavailable'}}</small>
    <div v-for="(warning,i) in r.warnings" :key="i">{{warning}}</div>
    <button v-if="r.id" type="button" @click="selected=r.id">Review option {{r.id}}</button>
    <template v-if="selected===r.id">
      <p>Check bay widths, door swing and fittings. Approval replaces the generator draft only.</p>
      <button type="button" @click="apply">Approve and apply option {{r.id}}</button>
      <button type="button" @click="selected=null">Cancel</button>
    </template>
   </article>
   <details v-if="report.rejected.length"><summary>Excluded alternatives · {{report.rejected.length}}</summary>
    <p v-for="r in report.rejected" :key="r.label">{{r.label}} · {{r.reason}}</p>
   </details>
   <button type="button" @click="download">Export comparison JSON</button>
  </template>
 </section>
</template>
<style scoped>
.advisor{display:grid;min-width:0;gap:8px;font-size:12px;overflow-wrap:anywhere}
article{border:1px solid #879ba2;border-radius:8px;padding:8px;display:grid;gap:5px}
.chosen{border:2px solid #239582}.bays{display:flex;gap:2px}.bays span{min-width:0;background:#23645e;color:white;text-align:center;padding:4px 0}
input{max-width:100%}
</style>
