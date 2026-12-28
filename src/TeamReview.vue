<script setup>
import {ref} from 'vue';
const panel=ref(null);
import {useTeamFeed} from './team-feed.js';
const props=defineProps(['project','pair','from','to','busy']);
const {token,team,pending,error,note,key,action,opened,auto,notice,conflict,sync}=useTeamFeed(props,()=>!document.hidden&&panel.value?.getClientRects().length);
</script>
<template>
 <details ref="panel" @toggle="opened=$event.target.open">
  <summary>Shared project review <span v-if="notice">· {{notice}}</span></summary>
  <p>Server feedback for saved versions {{from}} → {{to}}. Refresh once to connect. Local feedback stays separate.</p>
  <p role="status">{{notice}}</p>
  <button v-if="notice" type="button" @click="notice=''">Mark updates read</button>
  <label v-if="team"><input v-model="auto" type="checkbox">Auto-refresh every 15 seconds while visible</label>
  <button v-if="token" type="button" @click="token=''">Disconnect</button>
  <fieldset :disabled="busy||pending">
   <label>Project review token<input type="password" autocomplete="off" v-model.trim="token"></label>
   <button type="button" :disabled="!token" @click="sync(false)">Refresh team review</button>

   <template v-if="team">
    <strong>{{team.author}} · {{team.role}} · {{team.status}}</strong>
    <details>
     <summary>Recent project activity · latest saved version {{team.activity[0].seq}}</summary>
     <p v-for="v in team.activity" :key="v.seq">#{{v.seq}} · {{v.at}} · {{v.label}} · {{v.count}} changes</p>
    </details>
    <p v-for="(row,i) in team.rows.slice().reverse()" :key="team.rows.length-i">{{row.at}} · {{row.author}} · {{row.action}} · {{row.key||'Entire revision'}} — {{row.note}}</p>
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
     <button type="button" :disabled="!!notice||!!conflict" @click="sync(true)">Post to team</button>
    </template>
   </template>
  </fieldset>
  <p v-if="conflict" role="alert">Refresh and check the latest feedback before posting.</p>
  <p role="alert" v-if="error">{{error}}</p>
 </details>
</template>
<style scoped>
fieldset{min-width:0;display:grid;gap:6px}input,textarea,select{min-width:0;max-width:100%}
</style>
