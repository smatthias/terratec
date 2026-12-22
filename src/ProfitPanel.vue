<script setup>
import {computed,ref,watch} from 'vue';

import {profitability,costing,orderCsv} from '../shared/order-costs.mjs';
const props=defineProps({rows:Array,selected:Object,money:Function,parse:Function,orderKey:String});
const emit=defineEmits(['save']);
const order=computed(()=>props.selected?.order);
const fields={materials:'Materials and edging',hardware:'Hardware',other:'Other costs',labourMinutes:'Labour minutes',
  labourRate:'Labour per hour',machineMinutes:'Machine minutes',machineRate:'Machine per hour',targetBps:'Target profit margin %'};
const draft=ref({}),note=ref('');
const entries=computed(()=>order.value?.costHistory??[]);
watch([()=>order.value?.id,()=>entries.value.length],()=>{
  const values=entries.value.at(-1)?.values;
  draft.value=Object.fromEntries(Object.keys(fields).map(k=>[k,values?
    (k.endsWith('Minutes')?String(values[k]):(values[k]/100).toFixed(2)):k==='targetBps'?'20':'']));
  note.value='';
},{immediate:true});
const preview=computed(()=>{
  if(!order.value||Object.values(draft.value).some(v=>v===''))return null;
  try{
    const values=Object.fromEntries(Object.entries(draft.value).map(([k,v])=>{
      if(!k.endsWith('Minutes'))return [k,props.parse(v)];
      if(!/^\d+$/.test(v))throw Error('Use whole minutes');
      return [k,Number(v)];
    }));
    if(values.targetBps>=10000)throw Error('Target margin must be below 100%');
    return {values,...costing(values,order.value.net,order.value.costCents)};
  }catch(error){return {error:error.message};}
});
function save(){
  if(!preview.value?.values||!note.value.trim())return;
  emit('save',{action:'costs',key:props.orderKey,orderId:order.value.id,
    expectedCount:entries.value.length,values:preview.value.values,note:note.value.trim()});
}
const report=computed(()=>{
  try{return profitability(props.rows);}catch(e){return {error:e.message};}
});
const cash=n=>props.money(n,order.value.currency);
const percent=n=>n===null?'—':n.toFixed(1)+'%';
function download(csv){
  const payload=csv?orderCsv(report.value):JSON.stringify({format:'terratec-profitability',version:1,
    generatedAt:new Date().toISOString(),moneyUnit:'cents',...report.value},null,2);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([payload],{type:csv?'text/csv;charset=utf-8':'application/json'}));
  a.download=csv?'order-costs.csv':'profitability.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
</script>
<template>
<details>
  <summary>Profitability and actual costs</summary>
  <p>Current customer filter · original quotes only. Conversion uses all quotes including drafts. Net orders exclude tax. Payments and balances include tax.</p>
  <p v-if="report.error" role="alert">{{ report.error }}</p>
  <template v-else>
    <article v-for="g in report.currencies" :key="g.currency">
      <strong>{{ g.currency }} · {{ g.orders }}/{{ g.quotes }} converted · {{ percent(g.conversion) }}</strong>
      <progress :value="g.orders" :max="g.quotes" aria-label="Quote conversion"></progress>
      <p>Net orders {{ money(g.net,g.currency) }} · tax {{ money(g.tax,g.currency) }}</p>
      <p>Received {{ money(g.paid,g.currency) }} · due {{ money(g.balance,g.currency) }}</p>
      <progress v-if="g.gross" :value="g.paid" :max="g.gross" aria-label="Payment coverage"></progress>
      <p>Estimated profit {{ money(g.estimatedProfit,g.currency) }} across all orders</p>
      <p>Profit on costed orders ({{ g.recorded }}/{{ g.orders }}) · {{ g.actualProfit===null?'—':money(g.actualProfit,g.currency) }}</p>
      <p v-if="g.recorded">Recorded time · {{ (g.labourMinutes/60).toFixed(2) }} labour h · {{ (g.machineMinutes/60).toFixed(2) }} machine h</p>
    </article>
    <div v-for="p in report.projects" :key="p.jobId+p.currency">
      <strong>{{ p.name }} · {{ p.currency }}</strong>
      <p>Estimated profit {{ money(p.estimatedProfit,p.currency) }} · actual {{ p.actualProfit===null?'Costs incomplete':money(p.actualProfit,p.currency) }}</p>
    </div>
    <button type="button" @click="download(false)">Export profitability JSON</button>
    <button type="button" :disabled="!report.orders.length" @click="download(true)">Export order costs CSV</button>
  </template>
  <p v-if="!order">Select a converted quote in Quote history to record costs.</p>
  <template v-else>
    <h5>{{ selected.jobName }} · r{{ selected.revision }} · {{ order.currency }}</h5>
    <p>Enter full order totals, including zero where applicable. Use separate labour and machine rates to avoid counting labour twice. The initial 20% target is editable.</p>
    <div class="cost-grid">
      <label v-for="(label,k) in fields" :key="k">{{ label }}<input v-model="draft[k]" inputmode="decimal" maxlength="16"></label>
    </div>
    <p v-if="preview?.error" role="alert">{{ preview.error }}</p>
    <template v-else-if="preview">
      <p>Labour {{ cash(preview.labour) }} · machine {{ cash(preview.machine) }}</p>
      <p>Estimate {{ cash(order.costCents) }} · actual {{ cash(preview.cost) }} · variance {{ cash(preview.variance) }}</p>
      <strong :class="{loss:preview.profit<0}">Profit {{ cash(preview.profit) }} · margin {{ percent(preview.margin) }}</strong>
      <p>Target net price {{ cash(preview.target) }} · shortfall {{ cash(preview.shortfall) }}</p>
    </template>
    <label>Cost reference<input v-model="note" maxlength="100"></label>
    <button type="button" :disabled="!preview?.values||!note.trim()" @click="save">Save actual costs</button>
    <p>Each save replaces the totals used in reports and keeps previous records. Order terms stay unchanged.</p>
    <details v-for="e in entries" :key="e.at">
      <summary>{{ e.at.slice(0,10) }} · {{ e.note }} · {{ cash(costing(e.values,order.net,order.costCents).cost) }}</summary>
      <p v-for="(label,k) in fields" :key="k">{{ label }} · {{ k.endsWith('Minutes')?e.values[k]:k==='targetBps'?e.values[k]/100:cash(e.values[k]) }}</p>
    </details>
  </template>
</details>
</template>
<style scoped>
summary{cursor:pointer}progress{width:100%;accent-color:#248477}
article{border:1px solid #72869966;padding:8px;margin:6px 0}
.cost-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
label{display:grid;min-width:0}input{width:100%;box-sizing:border-box}.loss{color:#bf4935}
</style>
