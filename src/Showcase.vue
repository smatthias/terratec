<script setup>
import {onMounted,onBeforeUnmount,ref} from 'vue'
import {bounds} from '../shared/geometry.mjs'
import {decorate} from './showcase-finish.js'
const props=defineProps({state:Function,demo:Boolean,hasItems:Boolean})
const shot=ref(''),playing=ref(false),paused=ref(false),moving=ref(false)
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
let frame,previous,elapsed=0,next=0,flight,restore,controls
const route=props.hasItems?['Overview','Interior','Detail','Overview']:['Overview','Interior','Overview']
function pose(mode){
 const {camera,controls,room,item}=props.state()
 if(!camera?.isPerspectiveCamera||!controls)return
 const b=bounds(room.outline),h=room.height
 const eye=camera.position.clone(),target=controls.target.clone(),aspect=camera.aspect
 if(mode==='Detail'){
  const f=item??room.furniture[0]
  if(!f)return
  const angle=f.rotation*Math.PI/180,d=Math.max(f.width/aspect,f.height,.35)*1.6+f.depth/2
  target.set(f.x,f.height*.5,f.z)
  eye.set(f.x+d*Math.sin(angle+.39),f.height*.5+d*.43,f.z+d*Math.cos(angle+.39))
 }else if(mode==='Interior'){
  target.set(b.x,h*.39,b.minZ)
  eye.set(b.x+b.width*.13,Math.min(1.6,h*.8),b.maxZ-b.depth*.04)
 }else{
  const d=Math.max(Math.hypot(b.width,b.depth)/aspect,h+.58*Math.max(b.width,b.depth))*1.65
  target.set(b.x,h*.36,b.z)
  eye.copy(target).addScaledVector(camera.up,d*.49)
  eye.x+=d*.52;eye.z+=d*.78
 }
 return {eye,target}
}
function stop(){
 playing.value=paused.value=moving.value=false
 cancelAnimationFrame(frame);flight=null
}
function move(name,duration){
 shot.value=name
 const to=pose(name)
 if(!to)return
 const {camera}=props.state()
 controls.enableDamping=false;controls.update();controls.enableDamping=true
 flight={eye:camera.position.clone(),target:controls.target.clone(),to,duration:reduce.matches?0:duration}
 moving.value=true;elapsed=0;previous=performance.now()
 frame=requestAnimationFrame(tick)
}
function tick(time){
 if(paused.value)return
 const {camera}=props.state()
 elapsed+=Math.max(0,time-previous);previous=time
 const {eye,target,to,duration}=flight
 const t=duration?Math.min(1,elapsed/duration):1
 const ease=t*t*(3-2*t)
 camera.position.lerpVectors(eye,to.eye,ease)
 controls.target.lerpVectors(target,to.target,ease)
 controls.update()
 if(t===1){
  moving.value=false
  if(!playing.value)return
  if(elapsed>=duration+2400){
   if(next===route.length)return stop()
   move(route[next++],3200)
   return
  }
 }
 frame=requestAnimationFrame(tick)
}
function select(name){stop();move(name,850)}
function tour(){
 stop()
 if(!controls)return
 playing.value=true;next=1
 move(route[0],1100)
}
function pause(){
 paused.value=!paused.value
 cancelAnimationFrame(frame)
 if(!paused.value){previous=performance.now();frame=requestAnimationFrame(tick)}
}
function visibility(){if(document.hidden&&playing.value&&!paused.value)pause()}
function applyFinish(){
 restore?.()
 const state=props.state()
 restore=state.group?decorate(state):null
}
defineExpose({applyFinish})
onMounted(()=>{
 controls=props.state().controls
 if(!controls)return
 applyFinish()
 controls.addEventListener('start',stop)
 document.addEventListener('visibilitychange',visibility)
 if(props.demo&&!reduce.matches)tour()
})
onBeforeUnmount(()=>{
 stop();restore?.()
 controls?.removeEventListener('start',stop)
 document.removeEventListener('visibilitychange',visibility)
})
</script>
<template>
<div class="angles" role="group" aria-label="Room camera" :data-moving="moving" :data-shot="shot">
<button v-for="name in route.slice(0,hasItems?3:2)" :key="name" @click="select(name)">{{name}}</button>
<button v-if="!playing" @click="tour">Start tour</button>
<template v-else>
<button @click="pause">{{paused?'Resume':'Pause'}}</button>
<button @click="stop">Stop</button>
</template>
</div>
</template>
<style scoped>
.angles{display:none;position:fixed;bottom:18px;max-width:96vw;flex-wrap:wrap;justify-content:center;left:50%;transform:translateX(-50%);background:#102d2bef;padding:5px;border-radius:10px;z-index:10001}
:global(.presenting .angles){display:flex;gap:4px}
.angles button{color:white;padding:7px 12px;border:0}
.angles button:hover,.angles button:focus{background:#386b60}
</style>
