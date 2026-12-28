<script setup>
import {ref,watch,computed,defineAsyncComponent} from 'vue';
import {reviewPair,actions,localStatus,reviewText,mergeReview} from '../shared/revision-review.mjs';
import {ELEMENT_KINDS} from '../shared/timeline.mjs';
const TeamReview=defineAsyncComponent(()=>import('./TeamReview.vue'));
const props=defineProps(['project','timeline','from','busy']);
const pair=ref(null),rows=ref([]),author=ref(''),note=ref(''),key=ref(''),action=ref(actions[0]),error=ref('');
const target=ref(null);
const end=computed(()=>target.value??props.timeline.entries.at(-1).seq);
watch(()=>[props.timeline,props.from],()=>target.value=null);
const storage=computed(()=>'terratec:review:'+pair.value.id);
watch(()=>[props.timeline,props.from,end.value],async(_,old,invalidate)=>{
  let active=true;
  invalidate(()=>active=false);
  pair.value=null;rows.value=[];error.value=note.value=key.value='';action.value=actions[0];
  try{
    const p=await reviewPair(props.timeline,props.from,end.value);
    if(!active)return;
    pair.value=p;
    const saved=sessionStorage.getItem(storage.value);
    if(saved!==null)rows.value=mergeReview(p,[],saved,false);
  }catch(e){if(active){pair.value=null;error.value=e.message;}}
},{immediate:true});
function save(text,external){
  const next=mergeReview(pair.value,rows.value,text,external);
  sessionStorage.setItem(storage.value,reviewText(pair.value,next));
  rows.value=next;error.value='';
}
function record(){
  try{
    save(reviewText(pair.value,[{author:author.value,note:note.value,key:key.value,action:action.value,at:new Date().toISOString()}]),false);
    note.value=key.value='';action.value=actions[0];
  }catch(e){error.value=e.message;}
}
async function load(e){
  const file=e.target.files[0],p=pair.value;e.target.value='';
  if(!file)return;
  try{
    if(file.size>524288)throw Error('Review exceeds 512 KiB');
    const text=await file.text();
    if(pair.value===p)save(text,true);
  }catch(e){if(pair.value===p)error.value=e.message;}
}
function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([reviewText(pair.value,rows.value)],{type:'application/json'}));
  link.download='review-'+props.from+'-'+end.value+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
const label=c=>ELEMENT_KINDS[c.kind]+' · '+c.name+' · '+c.action;
</script>
<template>
 <section aria-label="Revision review" class="review">
  <p v-if="error" role="alert">{{error}}</p>
  <template v-if="pair">
   <label>Compare {{from}} with<select v-model="target">
    <option :value="null">Current</option>
    <option v-for="e in timeline.entries.slice(0,-1).filter(e=>e.seq>from)" :value="e.seq" :key="e.seq">{{e.seq}} · {{e.label}}</option>
   </select></label>
   <strong>Version {{from}} → {{end}} · {{localStatus(rows)}}</strong>
   <p>Export before closing this tab. Local names are unverified.</p>
   <ul><li v-for="c in pair.changes" :key="c.key">{{label(c)}}</li></ul>
   <p v-if="!pair.changes.length">No changes</p>
   <TeamReview v-if="project" :key="project" :project="project" :pair="pair" :from="from" :to="end" :busy="busy"/>
   <p v-else>Save for team review.</p>
   <strong>Local feedback</strong>
   <fieldset :disabled="busy">
    <label>Reviewer<input v-model="author" maxlength="60"></label>
    <label>Action<select v-model="action" @change="key=''"><option v-for="a in actions" :key="a">{{a}}</option></select></label>
    <label>Target<select v-model="key" :disabled="action==='Approve'"><option value="">Entire revision</option>
     <option v-for="c in pair.changes" :key="c.key" :value="c.key">{{label(c)}}</option>
    </select></label>
    <label>Feedback<textarea v-model="note" maxlength="600"/></label>
    <button type="button" @click="record">Record review</button>
    <button type="button" @click="download">Export feedback</button>
    <label>Import feedback<input type="file" accept=".json" @change="load"></label>
   </fieldset>
   <p v-for="(r,i) in rows" :key="i">{{r.external?'Imported · ':''}}{{r.author}} · {{r.action}} · {{r.key||'Entire revision'}} · {{r.at}} — {{r.note}}</p>
  </template>
 </section>
</template>
<style scoped>
.review{background:white;padding:10px;overflow-wrap:anywhere}
fieldset{display:flex;flex-wrap:wrap;gap:8px;align-items:center;min-width:0}
label,select,input,textarea{min-width:0;max-width:100%}
</style>
