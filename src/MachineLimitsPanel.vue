<script setup>
import {defineAsyncComponent,ref} from 'vue';
const review=ref(false);
const RouterReview=defineAsyncComponent(()=>import('./RouterReview.vue'));
const MachineFixturePreview=defineAsyncComponent(()=>import('./MachineFixturePreview.vue'));
import {MACHINE_LIMIT_DEFAULTS} from '../shared/machine-limits.mjs';
const props=defineProps({settings:{type:Object,required:true},panels:{type:Array,default:()=>[]},programs:{type:Array,default:()=>[]},issues:{type:Array,default:()=>[]}});
const emit=defineEmits(['update']);
const set=(key,value)=>emit('update',{[key]:value});
const value=event=>event.target.value===''?null:Number(event.target.value);
function addFixture(){const fixtures=props.settings.machine.fixtures??[];let n=1;while(fixtures.some(f=>f.id==='fixture-'+n))n++;const m=props.settings.machine;set('machine',{...m,fixtures:[...fixtures,{id:'fixture-'+n,x:0,y:0,width:Math.min(20,m.travelX-m.offsetX),height:Math.min(20,m.travelY-m.offsetY),topZ:10}]});}
function editFixture(index,key,event){set('machine',{...props.settings.machine,fixtures:props.settings.machine.fixtures.map((f,i)=>{if(i!==index)return f;const next={...f,[key]:['face','partId'].includes(key)?event.target.value:value(event)};if(next.face==='both')delete next.face;if(next.partId==='')delete next.partId;return next;})});}
function removeFixture(index){set('machine',{...props.settings.machine,fixtures:props.settings.machine.fixtures.filter((f,i)=>i!==index)});}

</script>
<template>
      <details v-if="programs.length" class="cam-settings" @toggle="review=$event.target.open">
        <summary>Simulate Genmitsu 4040-PRO</summary>
        <RouterReview v-if="review" :programs="programs" :settings="settings" :issues="issues"/>
      </details>
      <details class="cam-settings"><summary>Machine limits</summary>
        <label><input type="checkbox" aria-label="Enforce machine limits" :checked="!!settings.machine" @change="set('machine',$event.target.checked?{...MACHINE_LIMIT_DEFAULTS}:null)">Enforce machine limits</label>
        <div v-if="settings.machine" class="mm-grid"><label v-for="[key,label] in [['travelX','X travel mm'],['travelY','Y travel mm'],['offsetX','Work offset X mm'],['offsetY','Work offset Y mm'],['maxDepth','Depth below work zero mm'],['maxSafeZ','Height above work zero mm'],['maxFeed','Maximum feed mm/min'],['maxRpm','Maximum spindle rpm'],['maxToolDiameter','Maximum tool diameter mm']]" :key="key">{{ label }}<input type="number" :aria-label="'Machine '+label" :value="settings.machine[key]" @change="set('machine',{...settings.machine,[key]:value($event)})"></label></div>
        <section v-if="settings.machine" aria-label="Machine fixtures"><h4>Fixture keep-out rectangles</h4><button type="button" :disabled="(settings.machine.fixtures?.length??0)>=32" @click="addFixture">Add machine fixture</button><div v-for="(fixture,index) in settings.machine.fixtures??[]" :key="fixture.id"><strong>{{ fixture.id }}</strong><label>Panel<select :aria-label="'Fixture '+fixture.id+' panel'" :value="fixture.partId??''" @change="editFixture(index,'partId',$event)"><option value="">All panels</option><option v-for="panel in panels" :key="panel.id" :value="panel.id">{{ panel.name }}</option></select></label><label>Panel face<select :aria-label="'Fixture '+fixture.id+' panel face'" :value="fixture.face??'both'" @change="editFixture(index,'face',$event)"><option value="both">Both faces</option><option value="A">Face A</option><option value="B">Face B</option></select></label><label v-for="[key,label] in [['x','X mm'],['y','Y mm'],['width','Width mm'],['height','Y span mm'],['topZ','Top above work zero mm']]" :key="key">{{ label }}<input type="number" :aria-label="'Fixture '+fixture.id+' '+label" :value="fixture[key]" @change="editFixture(index,key,$event)"></label><button type="button" :aria-label="'Remove machine fixture '+fixture.id" @click="removeFixture(index)">Remove fixture</button></div><p class="hint">Rectangles use panel-face coordinates in mm, with Z zero on the stock top. Enter the actual setup for each face. Touching a cutter envelope blocks NC export. Swept boxes and full-circle arc bounds are conservative; heights cover the fixture from below the work surface to its top. Fixtures are saved with this design.</p><MachineFixturePreview :machine="settings.machine" :programs="programs" :issues="issues"/></section>
        <p class="hint">User-entered limits are saved with this design and block NC export when exceeded. Work zero is the panel corner. Checks include cutter radius and conservative full-circle arc bounds; rectangular fixture checks cover planned tool-tip paths but exclude holders, unknown loading/tool-change motion and controller setup. The simulated machine uses its own fixed setup.</p>
      </details>

</template>
