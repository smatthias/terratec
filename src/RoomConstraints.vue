<script setup>
import {computed,ref,shallowRef,watch} from 'vue';
import {repairDrawing as drawRepair} from '../shared/repair-drawing.mjs';
import {previewConstraintRepair,constraintRepairRoom} from '../shared/constraint-repair.mjs';
import {constraintRows,removeConstraint} from '../shared/constraint-display.mjs';
import {transformCorners} from "../shared/corner-tools.mjs";
import {cornerIds,wallIds,wallCorners,wallSegment,cornerLabel,wallLabel} from '../shared/room-topology.mjs';
import {togglePointConstraint,setLengthConstraint,setAngleConstraint} from '../shared/room-constraints.mjs';
const props=defineProps({room:{type:Object,required:true},wall:String,disabled:Boolean,failure:Object,project:{type:Object,required:true}});
const emit=defineEmits(['change','select','diagnostic']);
const rows=computed(()=>constraintRows(props.room)),error=ref('');
const diagnosticRows=computed(()=>{if(!props.failure)return [];const labels=constraintRows({...props.room,constraints:props.failure.rows.map(row=>row.constraint)});return props.failure.rows.map((row,i)=>({...row,label:labels[i].label}));});
watch(()=>props.room,()=>{error.value='';},{deep:true});
const localDiagnostic=shallowRef(null),attempted=shallowRef(null),repair=shallowRef(null),relaxed=ref([]),repairError=ref('');
function clearRepair(){localDiagnostic.value=null;attempted.value=null;repair.value=null;relaxed.value=[];repairError.value='';}
watch(()=>props.project,()=>{clearRepair();error.value='';},{deep:true});watch(()=>props.failure,value=>{if(!value||value!==localDiagnostic.value){clearRepair();error.value='';if(['endpoints','wall-move','wall-replace','wall-split','wall-remove'].includes(value?.request?.type)){localDiagnostic.value=value;attempted.value={...value.request,...(value.request.type==='endpoints'?{points:value.request.points.map(p=>({...p}))}:value.request.type==='wall-split'?{segments:value.request.segments.map(s=>({a:{...s.a},b:{...s.b}}))}:value.request.type==='wall-replace'?{segment:{a:{...value.request.segment.a},b:{...value.request.segment.b}}}:{})};}}});watch(relaxed,()=>{repair.value=null;repairError.value='';},{deep:true});
const repairChoices=rows;
const repairDrawing=computed(()=>repair.value?drawRepair(props.room,repair.value):null);
function previewRepair(){repair.value=null;repairError.value='';try{repair.value=previewConstraintRepair(props.project,attempted.value,relaxed.value);}catch(e){repairError.value=e.message;}}
function applyRepair(){if(!repair.value)return;edit(()=>constraintRepairRoom(props.project,repair.value));}
function setFixed(){const request={type:'length',wall:props.wall,length:Number(length.value)};edit(()=>setLengthConstraint(props.room,request.wall,request.length),request);}
function setRelationship(relationship){const request={type:'angle',wall:props.wall,other:reference.value,relationship,...(relationship==='angle'?{degrees:degrees.value}:{})};edit(()=>setAngleConstraint(props.room,request.wall,request.other,relationship,request.degrees),request);}
const length=ref(1),reference=ref('');
const corners=computed(()=>props.wall?Object.values(wallCorners(props.room,props.wall)):[]);
const references=computed(()=>wallIds(props.room).filter(id=>id!==props.wall));
watch(()=>[props.room,props.wall],()=>{
  if(props.wall) length.value=(props.room.constraints??[]).find(c=>c.type==='length'&&c.wall===props.wall)?.length??wallSegment(props.room,props.wall).length;
  if(!references.value.includes(reference.value)) reference.value=references.value[0]??'';
},{deep:true,immediate:true});
const pair=computed(()=>(props.room.constraints??[]).filter(c=>c.other&&[c.wall,c.other].includes(props.wall)&&[c.wall,c.other].includes(reference.value)));
const angleRule=computed(()=>pair.value.find(c=>c.type!=='equal'));
const relationship=computed(()=>angleRule.value?.type??'none');
const equal=computed(()=>pair.value.some(c=>c.type==='equal'));
const degrees=ref(90),selected=ref([]),operation=ref('move'),x=ref(0),z=ref(0),grid=ref(0);
watch([angleRule,reference,()=>props.wall],()=>{degrees.value=angleRule.value?.degrees??90;},{immediate:true});
watch(()=>props.room,()=>{selected.value=[];});
function transform(){
  edit(()=>transformCorners(props.room,selected.value,operation.value,{x:x.value,z:z.value,grid:grid.value}));
}
const fixed=corner=>(props.room.constraints??[]).some(c=>c.type==='point'&&c.corner===corner);
function edit(change,request=null) {
  if(props.disabled||props.room.locked) return;
  try {emit('change',change());error.value='';clearRepair();}
  catch(e) {clearRepair();localDiagnostic.value=e.constraintDiagnostic??null;attempted.value=request;error.value=e.message;emit('diagnostic',e.constraintDiagnostic??null);}
}
function remove(key) {edit(()=>removeConstraint(props.room,key));}
</script>
<template>
  <section class="constraint-list" aria-label="Saved room constraints">
    <h3>Saved constraints · {{ rows.length }}</h3>
    <p class="hint">Plan markers use these C numbers. Removing a rule keeps the current shape.</p>
    <p v-if="room.locked" class="hint">Unlock walls to remove rules.</p>
    <fieldset v-if="wall && !room.locked" :disabled="disabled"><legend>{{ wallLabel(wall) }} rules</legend>
      <button v-for="corner in corners" :key="corner" :aria-pressed="fixed(corner)" @click="edit(()=>togglePointConstraint(room,corner))">{{ fixed(corner)?'Unlock':'Lock' }} {{ cornerLabel(corner) }}</button>
      <label>Fixed wall length (m)<input v-model.number="length" type="number" min="0.1" step="0.01"></label>
      <div class="opening-actions"><button @click="setFixed">Set fixed length</button><button @click="edit(()=>setLengthConstraint(room,wall,null))">Remove fixed length</button></div>
      <label>Reference wall<select v-model="reference"><option v-for="id in references" :key="id" :value="id">{{ wallLabel(id) }}</option></select></label>
      <p role="status">Saved relationship: {{ relationship }}</p>
      <div class="opening-actions"><button @click="setRelationship('parallel')">Make parallel</button><button @click="setRelationship('perpendicular')">Make perpendicular</button><button @click="edit(()=>setAngleConstraint(room,wall,reference,null))">Remove relationship</button></div>
      <label>Angle between wall directions (°)<input v-model.number="degrees" type="number" min="0.01" max="179.99" step="0.01"></label>
      <button @click="setRelationship('angle')">Set angle</button>
      <button :aria-pressed="equal" @click="setRelationship(equal?'remove-equal':'equal')">{{ equal?'Remove equal length':'Make equal length' }}</button>
      <details><summary>Group corner edits</summary>
        <p>Choose the anchor first. Alignment and symmetry apply once.</p>
        <label v-for="id in cornerIds(room)" :key="id"><input type="checkbox" v-model="selected" :value="id">{{ cornerLabel(id) }}</label>
        <p v-if="selected.length">Anchor · {{ cornerLabel(selected[0]) }}</p>
        <label>Operation<select v-model="operation">
          <option value="move">Translate together</option>
          <option v-for="axis in ['x','z']" :key="axis" :value="'align-'+axis">Match anchor {{ axis }}</option>
          <option v-for="axis in ['x','z']" :key="'mirror'+axis" :value="'mirror-'+axis">Reflect anchor onto second corner across {{ axis }} = constant</option>
        </select></label>
        <label v-if="operation==='move'||operation==='mirror-x'">{{ operation==='move'?'Offset':'Axis' }} x (m)<input v-model.number="x" type="number" step="any"></label>
        <label v-if="operation==='move'||operation==='mirror-z'">{{ operation==='move'?'Offset':'Axis' }} z (m)<input v-model.number="z" type="number" step="any"></label>
        <label v-if="operation==='move'">Snap offset (m, 0 disables)<input v-model.number="grid" type="number" min="0" step="any"></label>
        <button :disabled="selected.length<2" @click="transform">Apply to {{ selected.length }} corners</button>
      </details>
    </fieldset>
    <p v-if="!rows.length" class="hint">No saved constraints.</p>
    <ul><li v-for="row in rows" :key="row.key">
      <button :aria-label="'Select '+row.id+': '+row.label" @click="emit('select',row.wall)"><strong>{{ row.id }}</strong> · {{ row.label }}</button>
      <button :disabled="disabled || room.locked" :aria-label="'Remove '+row.id+': '+row.label" @click="remove(row.key)">Remove</button>
    </li></ul>
    <section v-if="failure" aria-label="Constraint conflict diagnostics" data-testid="constraint-diagnostics"><h4>Failed attempt · room unchanged</h4><p>Rules involved in the failed attempt and saved point locks; this is not a minimal conflict proof. Residuals describe the attempted shape, not the saved room.</p><p>Solver iterations: {{ failure.iterations }} · tolerance {{ failure.tolerance }} (metres for lengths and points, radians for numeric angles, normalized for parallel and perpendicular walls)</p><p v-if="failure.pinnedCorners.length">Edited points: {{ failure.pinnedCorners.map(cornerLabel).join(', ') }}</p><ul><li v-for="row in diagnosticRows" :key="row.key"><button @click="emit('select',row.walls[0])">{{ row.label }} · {{ Number.isFinite(row.residual)?row.residual.toExponential(3):'unbounded' }} {{ row.unit }} · {{ row.satisfied?'satisfied / locked':'unsatisfied' }}</button></li></ul><fieldset v-if="attempted" :disabled="disabled||room.locked" aria-label="Constraint repair preview"><legend>Preview relaxing saved rules and retry</legend><p v-if="attempted.type==='wall-remove'" data-testid="constraint-repair-removal-request">Removal request · {{ wallLabel(attempted.wall) }} · neighbouring walls extend to meet. The wall and its adjacent corner identities retire; openings on this wall are removed.</p><p v-if="attempted.type==='wall-split'" data-testid="constraint-repair-split-request">Replacement request · {{ wallLabel(attempted.wall) }} · {{ attempted.segments.length }} captured lines. The replaced wall and its adjacent corner identities retire; their saved rules must be explicitly relaxed.</p><p v-if="attempted.type==='wall-replace'" data-testid="constraint-repair-replacement-request">Replacement request · {{ wallLabel(attempted.wall) }} · captured line A {{ attempted.segment.a.x.toFixed(3) }}, {{ attempted.segment.a.z.toFixed(3) }} → B {{ attempted.segment.b.x.toFixed(3) }}, {{ attempted.segment.b.z.toFixed(3) }} m</p><p v-if="attempted.type==='wall-move'" data-testid="constraint-repair-wall-request">Wall move request · {{ wallLabel(attempted.wall) }} · {{ Math.abs(attempted.distance).toFixed(3) }} m {{ attempted.distance<0?'inward':'outward' }}</p><p v-if="attempted.type==='endpoints'" data-testid="constraint-repair-endpoint-request">Endpoint request · {{ wallLabel(attempted.wall) }} · captured coordinates: {{ attempted.points.map(p=>cornerLabel(p.corner)+' '+p.x.toFixed(3)+', '+p.z.toFixed(3)+' m').join(' / ') }}</p><p>Only the chosen saved rules are removed. The original failed edit is retried and the whole room is validated. Nothing changes until Apply. Choose from all saved rules, including currently satisfied ones.</p><label v-for="row in repairChoices" :key="row.key"><input v-model="relaxed" :value="row.key" type="checkbox" :aria-label="'Relax '+row.id+': '+row.label">{{ row.id }} · {{ row.label }}</label><button :disabled="!relaxed.length" @click="previewRepair">Preview constraint repair</button><p v-if="repairError" role="alert">Repair blocked: {{ repairError }}</p><div v-if="repair" data-testid="constraint-repair-preview"><p>Repair preview ready · not applied · {{ repair.relaxedKeys.length }} saved rules relaxed</p><p>Width {{ room.width.toFixed(3) }} → {{ repair.room.width.toFixed(3) }} m · Depth {{ room.depth.toFixed(3) }} → {{ repair.room.depth.toFixed(3) }} m</p><svg v-if="repairDrawing" viewBox="0 0 240 140" aria-label="Constraint repair geometry preview" class="repair-shape"><polygon :points="repairDrawing.before" fill="none" stroke="#94aca3" stroke-width="2" stroke-dasharray="4 3"/><polygon :points="repairDrawing.after" fill="none" stroke="#ffd176" stroke-width="2"/><g v-for="opening in repairDrawing.openings" :key="opening.state+':'+opening.id" role="img" :aria-label="opening.state+' '+opening.type+' '+opening.id"><title>{{ opening.state }} {{ opening.type }} {{ opening.id }}</title><line :x1="opening.a.x" :y1="opening.a.y" :x2="opening.b.x" :y2="opening.b.y" :stroke="opening.state==='removed'?'#ff8989':opening.state==='saved'?'#94c8ff':'#64efcf'" stroke-width="5" :stroke-dasharray="opening.state==='saved'?'2 2':null" :data-opening-state="opening.state" :data-opening-id="opening.id"/><path v-if="opening.state==='removed'" :d="'M'+(opening.centre.x-4)+','+(opening.centre.y-4)+'l8,8m-8,0l8,-8'" stroke="#ff8989" stroke-width="2" fill="none" data-testid="repair-opening-removed-cross"/></g></svg><section v-if="repair.openingChanges.length" aria-label="Opening position changes"><h4>Opening position changes · {{ repair.openingChanges.length }}</h4><p>Offsets run from wall end A. World coordinates show both opening ends in the floor plan.</p><div v-for="opening in repair.openingChanges" :key="opening.id" data-testid="constraint-repair-opening-change"><strong>{{ opening.id }} · {{ opening.type }}</strong><p v-for="state in ['before','after']" :key="state">{{ state==='before'?'Saved':'Proposed' }}: {{ wallLabel(opening[state].wall) }} · offset {{ opening[state].offset.toFixed(3) }} m · A {{ opening[state].a.x.toFixed(3) }}, {{ opening[state].a.z.toFixed(3) }} → B {{ opening[state].b.x.toFixed(3) }}, {{ opening[state].b.z.toFixed(3) }} m</p></div></section><p v-if="repair.removedOpenings.length" data-testid="constraint-repair-removed-openings">Openings removed with their wall: {{ repair.removedOpenings.map(o=>o.id+' ('+o.type+')').join(', ') }}</p><p>Dashed: saved outline · Gold: proposed outline · schematic. Openings: blue dotted = saved; mint solid = proposed; red crossed = removed. Coincident markers can overlap; exact positions are listed in the opening details.</p><p v-for="change in repair.changes" :key="change.corner">{{ cornerLabel(change.corner) }}: {{ change.before?change.before.x.toFixed(3)+', '+change.before.z.toFixed(3)+' m':'new corner' }} → {{ change.after?change.after.x.toFixed(3)+', '+change.after.z.toFixed(3)+' m':'retired corner' }}</p><button @click="applyRepair">Apply constraint repair</button><button @click="repair=null">Discard repair preview</button></div></fieldset><div class="opening-actions"><button v-for="wallId in failure.affectedWalls" :key="wallId" @click="emit('select',wallId)">Inspect {{ wallLabel(wallId) }}</button><button @click="emit('diagnostic',null);error=''">Dismiss constraint diagnostics</button></div></section><p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
<style>
.constraint-list{border-top:1px solid #45665d;padding-top:10px}.constraint-list h3{font-size:13px}.constraint-list ul{list-style:none;padding:0}.constraint-list li{display:flex;gap:6px;align-items:start;margin:8px 0}.constraint-list li button:first-child{flex:1;text-align:left;white-space:normal}.repair-shape{display:block;width:100%;max-width:280px;height:140px}.constraint-list fieldset[aria-label="Constraint repair preview"] label{display:flex;gap:6px;align-items:start;font-size:12px}.constraint-list strong{color:#f0cd7b}
</style>
