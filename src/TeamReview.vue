<script setup>
import {ref,watch} from 'vue';
const props=defineProps(['project','pair','from','to','busy']);
const token=ref(''),team=ref(null),pending=ref(false),error=ref('');
const note=ref(''),key=ref(''),action=ref('Comment');
let generation=0;
watch(()=>[props.project,props.pair,token.value],()=>{
  generation++;team.value=null;pending.value=false;error.value=note.value=key.value='';action.value='Comment';
},{flush:'sync'});
watch(()=>props.project,()=>token.value='');
async function sync(post){
  const stamp=generation;
  pending.value=true;error.value='';
  try{
    const body={from:props.from,to:props.to,id:props.pair.id,action:'Read'};
    if(post)Object.assign(body,{action:action.value,note:note.value,key:key.value,expected:team.value.rows.length});
    const res=await fetch('/api/projects/'+encodeURIComponent(props.project)+'/reviews',{
      method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token.value,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    const data=await res.json();
    if(stamp!==generation)return;
    if(!res.ok)throw Error(data.error);
    team.value=data;
    if(post){note.value=key.value='';action.value='Comment';}
  }catch(e){if(stamp===generation)error.value=e.message;}
  finally{if(stamp===generation)pending.value=false;}
}
</script>
<template>
 <details>
  <summary>Shared project review</summary>
  <p>Server feedback for saved versions {{from}} → {{to}}. Refresh to see new entries. Local and imported feedback stay separate.</p>
  <fieldset :disabled="busy||pending">
   <label>Project review token<input type="password" autocomplete="off" v-model.trim="token"></label>
   <button type="button" :disabled="!token" @click="sync(false)">Refresh team review</button>
   <button type="button" @click="token=''">Disconnect</button>
   <template v-if="team">
    <strong>{{team.author}} · {{team.role}} · {{team.status}}</strong>
    <p v-for="(row,i) in team.rows" :key="i">{{row.at}} · {{row.author}} · {{row.action}} · {{row.key||'Entire revision'}} — {{row.note}}</p>
    <template v-if="team.role!=='viewer'">
     <label>Team action<select v-model="action" @change="key=''">
      <option>Comment</option>
      <template v-if="team.role==='reviewer'"><option>Request changes</option><option>Approve</option></template>
     </select></label>
     <label>Team target<select v-model="key" :disabled="action==='Approve'">
      <option value="">Entire revision</option>
      <option v-for="c in pair.changes" :key="c.key" :value="c.key">{{c.name}} · {{c.action}}</option>
     </select></label>
     <label>Team feedback<textarea maxlength="600" v-model="note"/></label>
     <button type="button" @click="sync(true)">Post to team</button>
    </template>
   </template>
  </fieldset>
  <p role="alert" v-if="error">{{error}}</p>
 </details>
</template>
<style scoped>
fieldset{min-width:0;display:grid;gap:6px}input,textarea,select{min-width:0;max-width:100%}
</style>
