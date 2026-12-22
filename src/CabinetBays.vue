<script setup>
defineProps(['r']);
function reset(bay){
  if(bay.kind==='open')delete bay.corner;
  if(bay.kind==='drawers'){
    bay.count=Math.max(1,Math.min(6,bay.count));
    bay.opening=bay.vents=0;delete bay.rail;
  }else bay.run=bay.lower=0;
  if(!['single','double'].includes(bay.kind))bay.hinge=0;
}
</script>
<template>
  <fieldset v-for="(bay,i) in r.bays" :key="i">
    <legend>Bay {{ i+1 }}</legend>
    <label>Front<select v-model="bay.kind" @change="reset(bay)">
      <option value="open">Open</option><option value="single">Single door</option>
      <option value="double">Double doors</option><option value="drawers">Drawer stack</option>
    </select></label>
    <div class="dimensions">
      <label>Width weight<input type="number" min="1" max="10" step="any" v-model.number="bay.weight"></label>
      <label>{{ bay.kind==='drawers'?'Drawers':'Shelves' }}<input type="number" v-model.number="bay.count" @change="if(!bay.count)bay.opening=0;if(bay.count<2)bay.lower=0"></label>
      <template v-if="bay.kind!=='drawers'">
        <label>Rail estimate<input type="checkbox" v-model="bay.rail"></label>
        <label v-if="bay.count">Lower opening (mm, 0 auto)<input type="number" min="0" step="any" placeholder="Auto" v-model.number="bay.opening"></label>
        <label>Back vents · Ø5 mm<select :value="bay.vents??0" @change="bay.vents=+$event.target.value"><option v-for="n in [0,4,8]" :key="n" :value="n">{{n}}</option></select></label>
        <label v-if="bay.kind!=='open'">Hinge inset (mm, 0 off)<input type="number" min="0" placeholder="Off" v-model.number="bay.hinge"></label>
      </template>
      <template v-else>
        <label v-if="bay.count>1">Bottom front (mm, 0 auto)<input type="number" min="0" placeholder="Equal" v-model.number="bay.lower"></label>
        <label>Box depth (mm, 0 auto)<input type="number" min="0" placeholder="Full" v-model.number="bay.run"></label>
      </template>
    </div>
    <small v-if="bay.hinge">Face B · two pairs of Ø5 × 10 mm pilots at 32 mm spacing, 28 mm from the outer core edge. Inset measures to pair centre from top and bottom. Check against your fitting.</small>
    <button type="button" :disabled="r.bays.length===1"  @click="r.bays.splice(i,1)">Remove bay {{ i+1 }}</button>
  </fieldset>
  <button type="button" :disabled="r.bays.length>=6" @click="r.bays.push({kind:'open',weight:1,count:1})">Add bay</button>
</template>
<style scoped>
fieldset{min-width:0;border:1px solid #71889477;border-radius:8px}
.dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
label{display:grid;min-width:0;font-size:12px}
input,select{width:100%;min-width:0;box-sizing:border-box}
</style>
