<script setup>
defineProps(['r']);
</script>
<template>
  <fieldset v-for="(bay,i) in r.bays" :key="i">
    <legend>Bay {{ i+1 }}</legend>
    <label>Front<select v-model="bay.kind" @change="if(bay.kind==='drawers'){bay.count=Math.max(1,Math.min(6,bay.count));bay.opening=bay.vents=0}">
      <option value="open">Open</option><option value="single">Single door</option>
      <option value="double">Double doors</option><option value="drawers">Drawer stack</option>
    </select></label>
    <div class="dimensions">
      <label>Width weight<input type="number" min="1" max="10" step="any" v-model.number="bay.weight"></label>
      <label>{{ bay.kind==='drawers'?'Drawers':'Shelves' }}<input type="number" v-model.number="bay.count" @change="!bay.count && (bay.opening=0)"></label>
      <template v-if="bay.kind!=='drawers'">
        <label v-if="bay.count">Lower opening (mm, 0 auto)<input type="number" min="0" step="any" placeholder="Auto" v-model.number="bay.opening"></label>
        <label>Back vents · Ø5 mm<select :value="bay.vents??0" @change="bay.vents=+$event.target.value"><option v-for="n in [0,4,8]" :key="n" :value="n">{{n}}</option></select></label>
      </template>
    </div>
    <button type="button" :disabled="r.bays.length===1" @click="r.bays.splice(i,1)">Remove bay {{ i+1 }}</button>
  </fieldset>
  <button type="button" :disabled="r.bays.length>=6" @click="r.bays.push({kind:'open',weight:1,count:1})">Add bay</button>
</template>
<style scoped>
fieldset{min-width:0;border:1px solid #71889477;border-radius:8px}
.dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
label{display:grid;min-width:0;font-size:12px}
input,select{width:100%;min-width:0;box-sizing:border-box}
</style>
