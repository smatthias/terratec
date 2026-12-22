<script setup>
import {computed,ref,watch,onBeforeUnmount,onDeactivated} from 'vue';
import {router,reviewRouter,locate,pointAt,sweep} from '../shared/router-review.mjs';
const props=defineProps({programs:Array,settings:Object,issues:Array});
const selected=ref(0),rapid=ref(1000),time=ref(0),speed=ref(1),playing=ref(false),canvas=ref(null);
const program=computed(()=>props.programs[selected.value]??props.programs[0]);
const data=computed(()=>{
  try{return reviewRouter(program.value,props.settings,rapid.value);}
  catch(e){return {error:e.message};}
});
const pinned=ref(null);
const position=computed(()=>pinned.value===null?locate(data.value,time.value):
  {index:pinned.value,fraction:0,point:data.value.moves[pinned.value].a});
const current=computed(()=>data.value.moves[position.value.index]);
const issues=computed(()=>props.issues.filter(i=>(!i.partId||i.partId===program.value.partId)&&(!i.face||i.face===program.value.face)));
const warnings=computed(()=>{
  const groups=new Map();
  for(const i of data.value.flagged)for(const text of data.value.moves[i].problems){
    if(!groups.has(text))groups.set(text,{text,index:i,count:0});
    groups.get(text).count++;
  }
  return [...groups.values()];
});
let frame,last,layer,base,painted=0;
function pause(){playing.value=false;cancelAnimationFrame(frame);}
function tick(now){
  if(!playing.value)return;
  time.value=Math.min(data.value.seconds,time.value+(now-last)*speed.value/1000);
  last=now;
  if(time.value>=data.value.seconds)pause();else frame=requestAnimationFrame(tick);
}
function play(){
  if(playing.value)return pause();
  pinned.value=null;
  if(time.value>=data.value.seconds)time.value=0;
  playing.value=true;last=performance.now();frame=requestAnimationFrame(tick);
}
function jump(i){pause();pinned.value=data.value.moves[i]?i:null;time.value=data.value.moves[i]?.start??data.value.seconds;}
function nextIssue(){jump(data.value.flagged.find(i=>i>position.value.index)??data.value.flagged[0]);}
onBeforeUnmount(pause);onDeactivated(pause);
watch(data,()=>{pause();pinned.value=null;time.value=0;layer=null;base=null;painted=0;},{flush:'sync'});
watch(()=>props.programs,()=>{selected.value=0;});

function draw(){
  if(!canvas.value||data.value.error)return;
  const {moves,origin,w,h,depth,fixtures}=data.value;
  const {index,fraction,point}=position.value;
  const scale=canvas.value.width/router.x;
  function context(c){
    const ctx=c.getContext('2d');
    ctx.setTransform(scale,0,0,-scale,scale*origin.x,c.height-scale*origin.y);
    ctx.lineCap='round';return ctx;
  }
  function line(ctx,a,b,width,color){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  if(!base){
    base=canvas.value.cloneNode();layer=canvas.value.cloneNode();
    const ctx=context(base);
    ctx.fillStyle='#102236';ctx.fillRect(-origin.x,-origin.y,router.x,router.y);
    ctx.fillStyle='#425060';ctx.fillRect(0,0,w,h);
    for(const m of moves){
      const color=m.problems.length?'#f58d76':m.g?'#a1aeb7':'#6184a7';
      if(m.arc){
        ctx.beginPath();ctx.arc(m.arc.x,m.arc.y,m.arc.r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.stroke();
      }else line(ctx,m.a,m.b,.8,color);
    }
  }
  const ctx=canvas.value.getContext('2d'),cut=context(layer);
  function paint(c,m,t){
    c.save();c.beginPath();c.rect(0,0,w,h);c.clip();c.globalCompositeOperation='lighten';
    sweep(m,t,(a,b,r,d)=>{
      const v=Math.round(110+145*Math.min(1,d/depth));
      line(c,a,b,2*r,'rgb(15,'+v+','+v+')');
    });
    c.restore();
  }
  if(index<painted){layer.width=layer.width;context(layer);painted=0;}
  while(painted<index)paint(cut,moves[painted++],1);
  ctx.resetTransform();ctx.drawImage(base,0,0);ctx.drawImage(layer,0,0);context(canvas.value);
  const m=moves[index];
  paint(ctx,m,fraction);
  for(const f of fixtures){
    ctx.fillStyle='#eeaa4488';ctx.fillRect(f.x,f.y,f.width,f.height);
    ctx.strokeStyle='#ffbe54';ctx.lineWidth=1;ctx.strokeRect(f.x,f.y,f.width,f.height);
  }
  const color=m.problems.length?'#ff574f':'#ffffff';
  let prev=m.a;
  for(let i=1,n=m.arc?96:1;i<=n;i++){
    const p=pointAt(m,i/n);line(ctx,prev,p,1.3,color);prev=p;
  }
  ctx.beginPath();ctx.arc(point.x,point.y,m.r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
  for(const d of [1,-1])line(ctx,{x:point.x-5,y:point.y-5*d},{x:point.x+5,y:point.y+5*d},1,color);
}
watch([canvas,data,time,pinned],draw,{flush:'post'});
</script>
<template>
<section aria-label="4040-PRO simulation">
  <h4>{{ router.name }} · nominal 400 × 400 × 78 mm</h4>
  <p>CAM preview only. Check actual travel, offsets, fixtures and installed tools separately. Saved limits and NC export stay unchanged.</p>
  <label>Panel face<select v-model.number="selected"><option v-for="(p,i) in programs" :key="i" :value="i">{{ p.name }} · {{ p.face }}</option></select></label>
  <label>Assumed rapid mm/min<input type="number" v-model.number="rapid" min="1" max="100000"></label>
  <p v-if="data.error" role="alert">{{ data.error }}</p>
  <template v-else>
    <p>{{ settings.machine?'Saved XY offset':'Assumed centered panel' }} · X{{ data.origin.x }} Y{{ data.origin.y }} · Z span {{ data.span.toFixed(2) }} mm</p>
    <canvas ref="canvas" width="800" height="800" aria-label="Top view of the router travel, fixtures, tool and depth of cut"></canvas>
    <small>Brighter cyan shows deeper cuts. Amber marks fixtures. Red marks flagged moves. The view clips at travel limits.</small>
    <p>Move {{ position.index+1 }}/{{ data.moves.length }} · T{{ current.number }} · G{{ current.g }} · {{ current.operation }}</p>
    <output>{{ ['x','y','z'].map(k=>k.toUpperCase()+position.point[k].toFixed(2)).join(' · ') }} mm</output>
    <p class="warning" v-for="text in current.problems" :key="text">{{ text }}</p>
    <input aria-label="Review time" type="range" min="0" :max="data.seconds" step="any" :value="time" @input="pause();pinned=null;time=Number($event.target.value)">
    <div>
      <button type="button" @click="play">{{ playing?'Pause':'Play' }}</button>
      <button type="button" @click="jump(0)">Reset</button>
      <button type="button" :disabled="!position.index" @click="jump(position.index-1)">Previous move</button>
      <button type="button" @click="jump(position.index+1)">Next move</button>
      <select aria-label="Review speed" v-model.number="speed"><option v-for="s in [.25,1,5,20,100]" :key="s" :value="s">{{ s }}×</option></select>
    </div>
    <p>{{ time.toFixed(1) }} / {{ data.seconds.toFixed(1) }} s · feed {{ data.feedSeconds.toFixed(1) }} s · rapid {{ (data.seconds-data.feedSeconds).toFixed(1) }} s</p>
    <small>Constant motion from work zero at clearance. Excludes acceleration, tool changes and dwell. Depth is an approximation for flat cutters.</small>
    <div><button type="button" v-for="t in data.tools" :key="t.start" @click="jump(t.start)">T{{ t.number }} · {{ t.operation }} · {{ t.seconds.toFixed(1) }} s</button></div>
    <h5>Reference checks · {{ data.flagged.length }} flagged moves</h5>
    <small>2000 mm/min feed · 9000 rpm · conservative fixture envelopes · {{ data.fixtures.length }} fixtures</small>
    <p class="warning" v-for="w in data.warnings" :key="w">{{ w }}</p>
    <button v-if="data.flagged.length" type="button" @click="nextIssue">Next flagged move</button>
    <div v-for="w in warnings" :key="w.text"><button type="button" @click="jump(w.index)">{{ w.text }} ({{ w.count }}) · first #{{ w.index+1 }}</button></div>
    <p class="warning" v-for="(issue,i) in issues" :key="i">{{ issue.message }}</p>
  </template>
</section>
</template>
<style scoped>
canvas,input[type=range]{width:100%;display:block;margin:8px 0}
canvas{border:1px solid #728699;box-sizing:border-box}
.warning{color:#bd412e;font-weight:600}button,select{margin:3px;max-width:100%}
</style>
