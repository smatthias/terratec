<script setup>
import {computed,ref,onMounted,onUnmounted,watch,nextTick} from 'vue'
const props=defineProps({perspective:String,view:String,items:Number,manufacturing:Boolean,session:Number,demo:Boolean})
const checklist=ref(props.demo), presenting=ref(false)
const visited=ref(new Set())
watch(()=>props.session,()=>{visited.value.clear();checklist.value=false})
watch(()=>props.view,v=>{if(v==='Plan')visited.value.add('plan')},{immediate:true})
watch(()=>props.perspective,v=>{if(v==='designer')visited.value.add('design')},{immediate:true})
watch(()=>props.manufacturing,v=>{if(v)visited.value.add('batches')},{immediate:true})
const tasks=computed(()=>[
 ['plan','Switch to Plan'],
 ['design','Open Furniture designer'],
 ['cabinet','Place furniture'],
 ['batches','Open Project manufacturing'],
 ['present','Try presentation mode']
].map(([id,title])=>({id,title,done:id==='cabinet'?props.items>0:visited.value.has(id)})))
const completed=computed(()=>tasks.value.filter(t=>t.done).length)
const emit=defineEmits(['show'])
function present(active){
 emit('show',active)
 presenting.value=active
 if(active){stop();hide();visited.value.add('present')}
}
onUnmounted(()=>document.querySelector('.workspace')?.classList.remove('presenting'))
watch(presenting,v=>document.querySelector('.workspace')?.classList.toggle('presenting',v))
import guideUrl from './studio-guide.txt?url'
const topics=ref([]), section=ref(''), current=ref(''), notice=ref('')
const sections=computed(()=>[...new Set(topics.value.map(t=>t.group))])
const article=computed(()=>topics.value.find(t=>t.id===current.value))
const tips=new Map()
Object.entries({'Fit room':'Centre the room','Place cabinet':'Click the floor to choose a position','New box carcass':'Start with a basic cabinet shell','Fit design':'Centre the design','Room':'Return to the building and furniture layout','Plan':'Look straight down to place furniture and edit walls','3D':'Inspect heights and spacing from different angles','Furniture designer':'Build and edit individual furniture parts','Save project':'Store the current project on the server','History':'Browse earlier project versions','Open saved':'Load the selected project'}).forEach(([key,value])=>tips.set(key,value))
const dialog=ref(),search=ref(),query=ref(''),step=ref(-1),box=ref(),tip=ref(null)
const tour=computed(()=>(props.perspective==='room'
 ? ['room','plan','openings','cabinet','clearance','design','save']
 : ['carcass','parts','layers','cnc','save']).map(id=>topics.value.find(t=>t.id===id)))
const results=computed(()=>topics.value.filter(t=>(!section.value||t.group===section.value)&&
 query.value.toLowerCase().trim().split(/\s+/).every(w=>t.words.includes(w))))
const hash=id=>'#help/'+id
function readLink(){
 if(location.hash.startsWith('#help/'))help(location.hash.slice(6))
 else if(dialog.value.open)dialog.value.close()
}
function removeLink(){
 if(location.hash.startsWith('#help/'))history.replaceState(history.state,'',location.pathname+location.search)
}
async function load(){
 try{
  const response=await fetch(guideUrl)
  if(!response.ok)throw Error()
  let group
  const rows=[]
  for(const line of (await response.text()).trim().split(/\r?\n/)){
   if(line.startsWith('# ')){group=line.slice(2);continue}
   const [id,title,key,body,example]=line.split('|')
   if(!example)throw Error()
   rows.push({id,title,key,body,example,group,words:(group+' '+line).toLowerCase()})
   if(!tips.has(key))tips.set(key,body.split('. ')[0]+'.')
  }
  topics.value=rows
  notice.value=''
  if(location.hash.startsWith('#help/'))readLink()
 }catch{notice.value='Guide unavailable. Check your connection and retry.'}
}
async function copyLink(id){
 const url=location.origin+location.pathname+hash(id)
 try{await navigator.clipboard.writeText(url);notice.value='Link copied'}
 catch{notice.value=url;dialog.value.scrollTop=0}
}
function browse(group=''){
 current.value=''
 notice.value=''
 section.value=group
 query.value=''
 removeLink()
 search.value.focus()
 dialog.value.scrollTop=0
}
function locate(){
 const key=article.value.key
 const button=find(key)
 if(!button){notice.value='Switch to '+(article.value.group==='Furniture designer'&&key!=='Furniture designer'?'Furniture designer':'Room')+' and try again.';return}
 dialog.value.close()
 clear()
 target=button
 button.scrollIntoView({block:'nearest',inline:'nearest'})
 button.focus()
 button.classList.add('guided-control')
 spotlight=setTimeout(clear,4500)
}
const find=key=>[...document.querySelectorAll('.workspace button')].find(b=>b.offsetWidth&&label(b)===key)
let spotlight
const label=b=>b.getAttribute('aria-label')||b.textContent.trim()
let target,timer
function clear(){
 clearTimeout(spotlight)
 target?.classList.remove('guided-control')
 target=null
}
function stop(){step.value=-1;clear()}
function help(id=''){
 current.value=id
 section.value=''
 if(topics.value.length)notice.value=id&&!article.value?'Topic not found. Browse the guide below.':''
 stop()
 query.value=''
 dialog.value.showModal()
 nextTick(()=>{(article.value?dialog.value.querySelector('.topic-title'):search.value)?.focus();dialog.value.scrollTop=0})
}
async function go(index){
 dialog.value.close()
 clear()
 if(index>=tour.value.length)return stop()
 step.value=index
 await nextTick()
 const key=tour.value[index]?.key
 target=find(key)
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
 if(presenting.value){
  if(e.key==='Escape'||e.key==='F1'){
   present(false)
   if(e.key==='F1')help()
   e.preventDefault()
  }
  e.stopImmediatePropagation()
  return
 }
 if(e.key==='F1'||(e.key==='Escape'&&(step.value>=0||tip.value))){
 e.preventDefault();e.stopPropagation();hide()
 if(e.key==='F1'){removeLink();help()}
 else stop()
 }else if(dialog.value.open && e.key!=='Tab')e.stopPropagation()
}
onMounted(()=>{
 load()
 if(props.demo&&new URLSearchParams(location.search).get('tour')==='1')present(true)
})
const events={hashchange:readLink,keydown:keys,pointerover:explain,focusin:explain,focusout:hide,pointerout:hide,pointerdown:hide,scroll:hide}
onMounted(()=>Object.entries(events).forEach(([k,f])=>window.addEventListener(k,f,true)))
onUnmounted(()=>{clear();hide();Object.entries(events).forEach(([k,f])=>window.removeEventListener(k,f,true))})
</script>
<template>
<button class="guide-launch" title="Tutorial and search (F1)" @click="help()">? Help</button>
<a class="demo-link" href="/?demo=studio" target="_blank" rel="noopener" title="Open a furnished sample in a new tab">Demo ↗</a>
<button @click="checklist=!checklist" :aria-expanded="checklist">Checklist {{completed}}/5</button>
<button @click="present(true)">Present</button>
<Teleport to=".workspace">
<button v-if="presenting" class="exit-show" @click="present(false)">Exit presentation · Esc</button>
<aside v-else-if="checklist" class="guide checklist" aria-label="Getting started">
<button style="float:right" @click="checklist=false" aria-label="Hide checklist">×</button>
<small>{{demo?'SHOWROOM':'GETTING STARTED'}}</small>
<h3 aria-live="polite">{{completed===5?'All steps complete':completed+' of 5 complete'}}</h3>
<progress :value="completed" max="5" aria-label="Onboarding progress"/>
<a v-for="t in tasks" :key="t.id" :href="hash(t.id)" :class="{done:t.done}">{{t.done?'✓':'○'}} {{t.title}}</a>
</aside>
<dialog ref="dialog" @close="removeLink" class="guide" aria-label="TerraTec help">
<div class="tools"><button style="float:right" @click="dialog.close()">Close</button>
<small>TERRATEC / STUDIO GUIDE</small>
<h2>Studio help</h2>
<a href="/guide/index.html" target="_blank" rel="noopener">Illustrated project · Room to quote ↗</a>
<button class="start" :disabled="!topics.length" @click="go(0)">Start {{ perspective==='room'?'room':'designer' }} tour →</button>
<input ref="search" v-model="query" type="search" aria-label="Search help" placeholder="Search all topics, tools and examples…" @input="current='';section='';notice='';removeLink();dialog.scrollTop=0" />
</div>
<p role="status" v-if="notice">{{notice}} <button v-if="!topics.length" @click="load">Retry</button></p>
<template v-if="article">
<button @click="browse()">All topics</button><button @click="browse(article.group)">{{article.group}}</button>
<h2 class="topic-title" tabindex="-1">{{article.title}}</h2>
<p>{{article.body}}</p>
<a v-if="['room','carcass','placement','batches','jobs','costs','quotes'].includes(article.id)" :href="'/guide/index.html#'+article.id" target="_blank" rel="noopener">See this step in pictures ↗</a>
<div class="example"><small>WORKED EXAMPLE</small><br>{{article.example}}</div>
<button class="start" @click="locate">Highlight {{article.key.replace('Window ','')}}</button>
<button @click="copyLink(article.id)">Copy link</button>
<h3>Related topics</h3>
<a v-for="t in topics.filter(t=>t.group===article.group&&t!==article)" :key="t.id" :href="hash(t.id)">{{t.title}}</a>
</template>
<template v-else>
<button :aria-pressed="!section" @click="browse()">All topics</button>
<button v-for="g in sections" :key="g" :aria-pressed="section===g" @click="browse(g)">{{g}}</button>
<p aria-live="polite">{{results.length}} topics {{results.length?'':'· Try a shorter search'}}</p>
<a v-for="t in results" :key="t.id" :href="hash(t.id)" class="lesson"><small>{{t.group}}</small><br>{{t.title}} →</a>
</template>
</dialog>
<div v-if="step>=0" ref="box" class="guide coach" role="region" aria-label="Guided tour" tabindex="-1" aria-live="polite">
<button style="float:right" @click="stop">Exit</button>
<small>STEP {{step+1}} / {{tour.length}}</small>
<h3>{{tour[step].title}}</h3>
<p>{{tour[step].body}}</p>
<button @click="help()">Guide</button>
<button :disabled="!step" @click="go(step-1)">Back</button>
<button class="start" @click="go(step+1)">{{step===tour.length-1?'Finish':'Next →'}}</button>
</div>
<div v-if="tip" class="hint" role="tooltip" :style="{left:tip.left,top:tip.top}">{{tip.body}}</div>
</Teleport>
</template>
<style scoped>
.demo-link{color:#fff;font-size:12px;padding:5px;text-decoration:none}
.checklist,.exit-show{position:fixed;right:16px;z-index:10000}
.checklist{right:50%;transform:translateX(50%);bottom:52px;width:min(280px,92vw);max-height:70dvh;overflow:auto}
.checklist progress{width:100%;accent-color:#287458}
.checklist a.done{color:#527264;font-weight:400}
.exit-show{top:12px;background:#193936;color:white;padding:8px 14px}
:global(.workspace.presenting){grid-template-rows:0 minmax(0,1fr) 0}
:global(.presenting :is(.app-bar,.taskbar,.timeline-panel,.desk-window,.desk-taskbar,.room-stage nav,.furniture-toolbar,.canvas-note,.designer-views,.selection-hud,.designer-summary,.dimension-layer,.corner-layer)){display:none!important}
:global(.presenting :is(.room-stage,.designer-stage)){inset:0!important}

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
.guide a{display:block;color:#175642;font-weight:600;padding:7px 0;text-decoration:none}.guide a:hover{text-decoration:underline}.guide button{margin-bottom:5px}.guide button[aria-pressed=true],.example{background:#deefe6}.example{padding:16px;border-radius:10px;margin:12px 0}.guide p{overflow-wrap:anywhere}
.lesson{border-top:1px solid #ccd9cf;padding:16px 0}
.coach,.hint{position:fixed;z-index:100000}
.coach{top:64px;left:50%;transform:translateX(-50%);width:min(350px,94vw);max-height:55dvh;overflow:auto;border-top:5px solid #42936d}
.hint{width:260px;pointer-events:none;background:#203d37;color:white;padding:9px;font-size:13px}
:global(.workspace button.guided-control){box-shadow:inset 0 0 0 3px #ffc44b!important;background:#fff0bd!important;color:#223a31!important}
</style>
