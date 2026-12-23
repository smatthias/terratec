<script setup>
import {useOverview} from './overview-refresh.js';
import {computed,ref,inject} from 'vue';
const props=defineProps({day:String,jobs:Array,busy:Boolean});
defineEmits(['open']);
const {report,error,loading,refresh}=useOverview(props,inject('overviewRevision',ref(0)));
const filter=ref('All jobs'),query=ref('');
const rows=computed(()=>report.value.rows.filter(r=>{
  if(![r.name,r.workshop,r.id].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))return false;
  switch(filter.value){
    case 'Needs attention':return r.issues.length;
    case 'Approvals':return r.sent||r.state==='planned';
    case 'Overdue':return r.overdue;
    default:return true;
  }
}));
const formats=new Map();
function money(n,c){
  if(n===null)return 'Unavailable';
  if(!formats.has(c))formats.set(c,new Intl.NumberFormat('en',{style:'currency',currency:c}));
  return formats.get(c).format(n/100);
}
function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report.value,null,2)],{type:'application/json'}));
  link.download='management-'+props.day+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
 <section aria-label="Management dashboard" class="overview">
  <h4>Management dashboard</h4>
  <button type="button" :disabled="loading" @click="refresh">Refresh overview</button>
  <p v-if="error" role="alert">{{error}}</p>
  <p v-if="loading" role="status">Loading management data…</p>
  <template v-if="report">
   <button type="button" :disabled="loading||!!error" @click="download">Export overview JSON</button>
   <p>{{report.at}} · {{report.rows.length}} original jobs · {{report.excluded}} restored copies excluded</p>
   <div class="cards">
    <article v-for="(n,k) in {'Need attention':report.attention,'Overdue':report.overdue,'Workshop reviews':report.reviews,'Sent quotes awaiting reply':report.sent}" :key="k">
     <strong>{{n}}</strong>{{k}}
    </article>
   </div>
   <h5>Project health by latest job revision</h5>
   <label>Search overview<input type="search" v-model="query" placeholder="Job, ID or workshop"></label>
   <label>Job focus<select aria-label="Job focus" v-model="filter"><option>All jobs</option><option>Needs attention</option><option>Approvals</option><option>Overdue</option></select></label>
   <button type="button" @click="query='';filter='All jobs'">Clear overview filters</button>
   <p role="status">{{rows.length}} of {{report.rows.length}} jobs · totals and export cover all jobs</p>
   <button type="button" class="job" v-for="j in rows" :key="j.id" :disabled="busy||loading||!!error" @click="$emit('open',j.id)">
    <b>{{j.name}} · r{{j.revision}} · {{j.state}}</b>
    <span>{{j.workshop}} {{j.dueDate}}</span>
    <span v-for="p in j.profits" :key="p.currency">All revisions · estimated profit {{money(p.estimatedProfit,p.currency)}} · fully costed profit {{money(p.actualProfit,p.currency)}}</span>
    <span v-if="j.issues.length" class="risk">{{j.issues.join(' · ')}}</span>
   </button>
   <h5>Workshop load by due date</h5>
   <p v-if="!report.loads" role="alert">Capacity unavailable. Check workshop settings.</p>
   <p v-else-if="!report.loads.length">No active workshop loads</p>
   <div v-for="d in report.loads" :key="JSON.stringify([d.name,d.date])" :class="{risk:d.overbooked}">
    {{d.name}} · {{d.date||'Undated'}} · {{d.sheets}} sheets {{d.date?' / '+(d.limit??'unknown')+' capacity':''}}
    <template v-if="d.utilization!==null">
     <progress :value="d.sheets" :max="d.limit" :aria-label="d.name+' '+d.date"/>{{d.utilization}}%
    </template>
    {{!d.date?'':d.limit===0?'Closed':d.overbooked?'Over capacity':''}}
   </div>
   <h5>Order profitability · all dates</h5>
   <p v-if="!report.finance" role="alert">Sales unavailable. Check order records.</p>
   <p v-else-if="!report.finance.length">No sales data</p>
   <div class="cards">
    <article v-for="g in report.finance" :key="g.currency">
     <b>{{g.currency}} · {{g.orders}} orders</b>
     <span>Net {{money(g.net,g.currency)}}</span>
     <span>Estimated profit {{money(g.estimatedProfit,g.currency)}}</span>
     <span>Recorded profit {{money(g.actualProfit,g.currency)}} · {{g.recorded}}/{{g.orders}} costed</span>
     <span>Outstanding incl. tax {{money(g.balance,g.currency)}}</span>
    </article>
   </div>
  </template>
 </section>
</template>
<style scoped>
.overview{padding:10px;background:#edf5f3;color:#173c41;border-radius:10px;overflow-wrap:anywhere}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:6px}
article,.job{display:grid;gap:4px;padding:9px;background:white;border-radius:6px;text-align:left}
.job{width:100%;margin:5px 0;color:inherit}
strong{font-size:21px;color:#0b6863}
.risk{color:#993d18;font-weight:600}
progress{width:100%;accent-color:#14766c}.risk progress{accent-color:#bd5120}
h5{font-size:13px;margin:14px 0 6px}
</style>
