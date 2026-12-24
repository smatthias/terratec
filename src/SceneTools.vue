<script setup>
import {ref,defineAsyncComponent,onMounted,onBeforeUnmount,watch} from 'vue'
import {CanvasTexture,SRGBColorSpace} from 'three'
import {bounds} from '../shared/geometry.mjs'
const Showcase=defineAsyncComponent(()=>import('./Showcase.vue'))
const props=defineProps({showing:Boolean,demo:Boolean,state:Function,view:String,active:Boolean,hasItems:Boolean})
const showcase=ref(null)
let map,timer,stamp
// Bake the floor finish and soft contact shading into a single bounded texture.
// Redraw after edits settle so a cabinet drag never allocates a canvas per frame.
function finish(){
 const {room,group}=props.state()
 const floor=group?.children.find(m=>m.userData.id==='floor')
 if(!floor)return
 const b=bounds(room.outline),span=Math.max(b.width,b.depth)
 const material=floor.material
 const enabled=props.view==='3D'&&span<=40
 if(enabled){
  const key=JSON.stringify([b,room.furniture.map(({x,z,width,depth,rotation})=>[x,z,width,depth,rotation])])
  if(key!==stamp){
   const el=document.createElement('canvas'),s=1024/span
   el.width=Math.ceil(b.width*s);el.height=Math.ceil(b.depth*s)
   const c=el.getContext('2d')
   if(!c)return
   c.fillStyle='#d2baa0';c.fillRect(0,0,el.width,el.height)
   let seed=431
   const rand=()=>((seed=seed*16807%2147483647)/2147483647)
   for(let y=0;y<el.height;y+=.2*s){
    for(let x=-rand()*1.55*s;x<el.width;x+=1.55*s){
     c.fillStyle='rgba(99,64,40,'+(rand()*.16)+')'
     c.fillRect(x,y,1.55*s,.2*s)
     c.strokeStyle='#65452e52';c.lineWidth=.8;c.strokeRect(x,y,1.55*s,.2*s)
     c.fillStyle='#86552e16'
     for(let i=0;i<18;i++)c.fillRect(x+rand()*s,y+rand()*.2*s,rand()*.55*s,.8)
    }
   }
   for(const f of room.furniture){
    c.save();c.translate((f.x-b.minX)*s,(f.z-b.minZ)*s);c.rotate(-f.rotation*Math.PI/180)
    c.fillStyle='#412e2040';c.shadowColor='#281708b0';c.shadowBlur=Math.min(48,.17*s)
    c.fillRect(-f.width*s/2,-f.depth*s/2,f.width*s,f.depth*s)
    c.shadowBlur=Math.min(16,.05*s)
    c.fillRect(-f.width*s/2,-f.depth*s/2,f.width*s,f.depth*s)
    c.restore()
   }
   map?.dispose()
   map=new CanvasTexture(el);map.colorSpace=SRGBColorSpace;map.anisotropy=4
   map.repeat.set(1/b.width,1/b.depth);map.offset.set(-b.minX/b.width,b.maxZ/b.depth)
   stamp=key
  }
  material.map=map
 }else material.map=null
 floor.userData.baseColor=enabled?0xffffff:0x9eb8ac
 material.color.setHex(floor.userData.baseColor)
 material.needsUpdate=true
 showcase.value?.applyFinish()
}
function refresh(){clearTimeout(timer);timer=setTimeout(finish,90)}
defineExpose({refresh})
watch(()=>props.view,finish)
onMounted(finish)
onBeforeUnmount(()=>{clearTimeout(timer);map?.dispose()})
</script>
<template>
<a class="gallery" href="/gallery/index.html" target="_blank" rel="noopener">Gallery ↗</a>
<Teleport to=".workspace">
<Showcase ref="showcase" v-if="showing&&active&&view==='3D'" :state="state" :demo="demo" :has-items="hasItems"/>
</Teleport>
</template>
<style scoped>
.gallery{color:white;font-size:12px;padding:5px;text-decoration:none}
</style>
