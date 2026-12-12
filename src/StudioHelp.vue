<script setup>
import {computed,ref,onMounted,onUnmounted,watch,nextTick} from 'vue'
const props=defineProps({perspective:String})
const room=[
 ['Window Room & walls','Size your first room','Open Room & walls from the bottom bar if hidden. Try a width of 5 m and depth of 4 m. Choose Calculate geometry and check the floor area. A rectangular room should read 20 m².'],
 ['Plan','Read the floor plan','Choose Plan for a top view. Use Fit room to centre the drawing. Turn on Snap endpoints to grid in Room & walls for regular spacing.'],
 ['Window Surfaces','Add a door or window','Select a wall in Surfaces. In Room & walls, unlock walls if needed using the view toolbar. Choose Place door or Place window and click the selected wall. Adjust the offset from end A and choose Apply opening.'],
 ['Window Furniture','Place a cabinet','Open Furniture. Choose Place cabinet and click inside the room in Plan. Select the cabinet, adjust its dimensions and choose Apply cabinet.'],
 ['3D','Check the layout','Switch to 3D and drag empty space to orbit. Walls facing you disappear so you can see inside. Return to Plan to check the door swing and furniture clearance.'],
 ['Furniture designer','Build custom furniture','Select a cabinet first, then switch to Furniture designer. Start its tour from Help or follow the next chapter below.']
]
const design=[
 ['Window Designs and parts','Create a design','Open Designs and parts. Choose Design from selected cabinet if available, or New box carcass for a starting model. Choose a part to edit.'],
 ['Window Design properties','Adjust a piece','Open Design properties and check the dimensions and material of the selected part. Use Move or Rotate in the viewport toolbar to change its position or orientation.'],
 ['Window Machining layers','Review layers','Open Machining layers. Use Colour by layer to distinguish groups in the model. Select the piece you want to inspect and choose Fit design to reframe the model.'],
 ['Window CNC and CAM','Inspect manufacturing data','Open CNC and CAM to review operations for the design. Compare the preview with the intended part dimensions and check any warnings before exporting.']
]
const files=[
 ['Save project','Save and reopen','Give the project a name and choose Save project. To return later, select it in Choose project and click Open saved. If the server is unavailable, download a JSON copy.'],
 ['Export JSON','Back up or transfer','Choose Export JSON to download an editable project file. Save current edits before using Import JSON to load a different file.'],
 ['Export SVG','Print a scaled drawing','In Room, open Project and choose SVG print scale, paper size and orientation. Check that the plan fits. Choose Export SVG and print at 100% without fitting to the page.'],
 ['History','Recover earlier work','Use Undo and Redo for recent room edits. Open History to inspect versions. If a local recovery draft appears in Project, check its name and date before choosing Recover draft.'],
 ['Reset layout','Find a missing panel','Use the bottom bar to restore a minimised window. Drag its title bar to reposition it or choose Reset layout to restore the initial arrangement.']
]
const topics=[...room,...design,...files]
const tips=new Map(topics.map(([label,,body])=>[label,body.split('. ')[0]+'.']))
Object.entries({'Fit room':'Centre the entire room in the current view','Place cabinet':'Click the floor to choose a position','New box carcass':'Start with a basic cabinet shell','Fit design':'Bring the complete design back into view','Room':'Return to the building and furniture layout','Plan':'Look straight down to place furniture and edit walls','3D':'Inspect heights and spacing from different angles','Furniture designer':'Build and edit individual furniture parts','Save project':'Store the current project on the server','History':'Browse earlier project versions','Open saved':'Load the project selected in the list'}).forEach(([key,value])=>tips.set(key,value))
const dialog=ref(),search=ref(),query=ref(''),step=ref(-1),box=ref(),tip=ref(null)
const tour=computed(()=>[...(props.perspective==='room'?room:design),files[0]])
const results=computed(()=>topics.filter(row=>query.value.trim().toLowerCase().split(/\s+/).every(word=>row.join(' ').toLowerCase().includes(word))))
const label=b=>b.getAttribute('aria-label')||b.textContent.trim()
let target,timer
function clear(){
 target?.classList.remove('guided-control')
 target=null
}
function stop(){step.value=-1;clear()}
function help(){
 stop()
 query.value=''
 dialog.value.showModal()
 search.value.focus()
 dialog.value.scrollTop=0
}
async function go(index){
 dialog.value.close()
 clear()
 if(index>=tour.value.length)return stop()
 step.value=index
 await nextTick()
 const key=tour.value[index]?.[0]
 target=[...document.querySelectorAll('.workspace button')].find(b=>b.offsetWidth&&label(b)===key)
 target?.scrollIntoView({block:'nearest',inline:'nearest'})
 target?.classList.add('guided-control')
 box.value?.focus()
}
watch(()=>props.perspective,stop)
function hide(){clearTimeout(timer);tip.value=null}
function explain(e){
 hide()
 const b=e.target.closest?.('button')
 if(!b||b.title||step.value>=0||dialog.value.open)return
 const body=tips.get(label(b))
 if(!body)return
 timer=setTimeout(()=>{
 const r=b.getBoundingClientRect()
 tip.value={body,left:Math.max(6,Math.min(r.left,innerWidth-266))+'px',top:(r.bottom+90<innerHeight?r.bottom+6:r.top-78)+'px'}
 },350)
}
function keys(e){
 if(e.key==='F1'||(e.key==='Escape'&&(step.value>=0||tip.value))){
 e.preventDefault();e.stopPropagation();hide()
 if(e.key==='F1')help()
 else stop()
 }else if(dialog.value.open && e.key!=='Tab')e.stopPropagation()
}
const events={keydown:keys,pointerover:explain,focusin:explain,focusout:hide,pointerout:hide,pointerdown:hide,scroll:hide}
onMounted(()=>Object.entries(events).forEach(([k,f])=>window.addEventListener(k,f,true)))
onUnmounted(()=>{clear();hide();Object.entries(events).forEach(([k,f])=>window.removeEventListener(k,f,true))})
</script>
<template>
<button class="guide-launch" title="Tutorial and search (F1)" @click="help">? Help</button>
<Teleport to=".workspace">
<dialog ref="dialog" class="guide" aria-label="TerraTec help">
<div class="tools"><button style="float:right" @click="dialog.close()">Close</button>
<small>TERRATEC / STUDIO GUIDE</small>
<h2>From room to finished design</h2>
<button class="start" @click="go(0)">Start {{ perspective==='room'?'room':'designer' }} tour →</button>
<input ref="search" v-model="query" type="search" aria-label="Search help" placeholder="Search e.g. cabinet, walls, SVG…" />
</div>
<p v-if="!results.length">No matching topics. Try a shorter search. <button @click="query=''">Show all</button></p>
<div v-for="row in results" :key="row[0]" class="lesson">
<small>{{room.includes(row)?'ROOM':design.includes(row)?'FURNITURE DESIGNER':'PROJECT'}} / {{topics.indexOf(row)+1}}</small>
<h3>{{row[1]}}</h3>{{row[2]}}
</div>
</dialog>
<div v-if="step>=0" ref="box" class="guide coach" role="region" aria-label="Guided tour" tabindex="-1" aria-live="polite">
<button style="float:right" @click="stop">Exit</button>
<small>STEP {{step+1}} / {{tour.length}}</small>
<h3>{{tour[step][1]}}</h3>
<p>{{tour[step][2]}}</p>
<button @click="help">Guide</button>
<button :disabled="!step" @click="go(step-1)">Back</button>
<button class="start" @click="go(step+1)">{{step===tour.length-1?'Finish':'Next →'}}</button>
</div>
<div v-if="tip" class="hint" role="tooltip" :style="{left:tip.left,top:tip.top}">{{tip.body}}</div>
</Teleport>
</template>
<style scoped>
.guide-launch{position:sticky;left:0;background:#38765e!important;z-index:2}
.guide,.hint{color:#203d37;background:#fafbf6;border:0;border-radius:14px;box-shadow:0 12px 50px #122e3644;font:14px/1.5 'DM Sans Variable',sans-serif;white-space:normal;padding:20px}
dialog.guide{width:min(650px,95vw);max-height:86dvh;padding-top:0}
.guide::backdrop{background:#102e36a6}
.tools{position:sticky;top:0;background:#fafbf6;padding:20px 0 12px}
.guide small{color:#32755c;letter-spacing:1.5px;font-weight:700}
.guide h2,.guide h3{margin:6px 0}
.guide button{padding:7px 12px;margin-right:5px}
.guide .start{background:#215943;color:white}
.guide input{display:block;width:100%;margin-top:14px;padding:10px}
.lesson{border-top:1px solid #ccd9cf;padding:16px 0}
.coach,.hint{position:fixed;z-index:100000}
.coach{top:64px;left:50%;transform:translateX(-50%);width:min(350px,94vw);max-height:55dvh;overflow:auto;border-top:5px solid #42936d}
.hint{width:260px;pointer-events:none;background:#203d37;color:white;padding:9px;font-size:13px}
:global(.workspace button.guided-control){box-shadow:inset 0 0 0 3px #ffc44b!important;background:#fff0bd!important;color:#223a31!important}
</style>
