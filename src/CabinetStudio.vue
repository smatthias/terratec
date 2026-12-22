<script setup>
import {computed,ref,defineAsyncComponent} from 'vue';
import {frontDrawing} from '../shared/front-drawing.mjs';
import {wardrobe,wardrobeNames} from '../shared/wardrobe.mjs';
const Workshop=defineAsyncComponent(()=>import('./FrontWorkshop.vue'));
const review=ref(false);
const props=defineProps(['recipe','preview','rateLabels','materials','woods']);
const emit=defineEmits(['replace']);
const grain='wood-'+crypto.randomUUID(),previous=ref(null),preset=ref(0),inside=ref(false),selected=ref('');
const color=computed(()=>'#'+props.materials[props.recipe.material].color.toString(16).padStart(6,'0'));
const profile=computed(()=>props.preview.profiles?.find(p=>p.name===selected.value)??props.preview.profiles?.[0]);
const profiles=computed(()=>new Map(props.preview.profiles?.map(p=>[p.panel,p])));
const drawing=computed(()=>frontDrawing(props.preview.panels.find(p=>p.id===profile.value.panel),profile.value));
function apply(){
  previous.value=JSON.parse(JSON.stringify(props.recipe));
  emit('replace',wardrobe(props.recipe,preset.value));
}
function change(b,kind){
  if(!kind)delete b.corner;
  else b.corner={kind,size:b.corner?.size??12};
}
function save(){
  const link=document.createElement('a'),p=profile.value;
  link.href=URL.createObjectURL(new Blob([drawing.value],{type:'image/svg+xml'}));
  link.download=p.name+'-'+p.kind+'-'+p.size+'mm.svg';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
</script>
<template>
  <section class="studio" aria-label="Cabinet front profiles">
  <label>Panel material<select v-model="recipe.material"><option v-for="id in woods" :key="id" :value="id">{{ materials[id].label }}</option></select></label>
  <details><summary>Planning rates · EUR</summary>
    <label v-for="(label,key) in rateLabels" :key="key">{{ label }}<input type="number" min="0" step="0.01" v-model.number="recipe.rates[key]"></label>
  </details>
    <details>
      <summary>Wardrobe presets</summary>
      <label>Layout<select v-model="preset"><option v-for="(name,i) in wardrobeNames" :key="i" :value="i">{{name}}</option></select></label>
      <p>Replaces dimensions and bays. Retains material, stock, fittings and rates. Hanging space excludes rails.</p>
      <button type="button" @click="apply">Apply wardrobe</button>
      <button v-if="previous" type="button" @click="emit('replace',previous);previous=null">Undo preset</button>
    </details>
    <template v-for="(b,i) in recipe.bays" :key="i">
      <div v-if="b.kind!=='open'" class="settings">
        <label>Bay {{i+1}} front corners<select :value="b.corner?.kind??''" @change="change(b,$event.target.value)">
          <option value="">Square</option><option value="fillet">Fillet</option><option value="chamfer">45° chamfer</option>
        </select></label>
        <label v-if="b.corner">{{b.corner.kind==='fillet'?'Radius':'Setback'}} (mm)<input type="number" step="any" min="0" v-model.number="b.corner.size"></label>
      </div>
    </template>
    <template v-if="!preview.error">
      <button type="button" :aria-pressed="inside" @click="inside=!inside">{{inside?'Show fronts':'Show interior'}}</button>
      <svg :viewBox="'0 0 '+recipe.width+' '+recipe.height" role="img" aria-label="Front elevation">
        <defs>
          <pattern :id="grain" width="82" height="420" patternUnits="userSpaceOnUse">
            <rect width="82" height="420" :fill="color"/>
            <g v-if="recipe.material!=='white'" fill="none" stroke="#432a17" :opacity="recipe.material==='oak'?0.24:0.14">
              <path v-for="n in 9" :key="n" :transform="'translate('+(n*8)+' 0)'" :stroke-width="n%3+0.5" :d="'M0 0 Q'+(n%4-2)*6+' 120 0 210 T0 420'"/>
            </g>
          </pattern>
        </defs>
        <g :transform="'translate(0 '+recipe.height+') scale(1 -1)'">
          <rect :width="recipe.width" :height="recipe.height" :fill="'url(#'+grain+')'"/>
          <rect v-for="(b,i) in preview.layout" :key="i" :x="b.x" :y="recipe.thickness" :width="b.width" :height="recipe.height-2*recipe.thickness" fill="#263e4d"/>
          <template v-for="p in preview.panels" :key="p.id">
            <rect v-if="p.orientation==='horizontal'" :x="p.x" :y="p.y" :width="p.length" :height="p.thickness" :fill="color"/>
            <g v-if="p.orientation==='front' && (p.name==='Back'||(!inside&&p.features.length))" :transform="'translate('+p.x+' '+p.y+')'">
              <g v-if="p.name!=='Back'" :fill="'url(#'+grain+')'" stroke="#243545" stroke-width="1">
                <path v-if="profiles.has(p.id)" :d="profiles.get(p.id).path"/>
                <rect v-else :width="p.length" :height="p.width"/>
              </g>
              <circle v-for="f in p.features" :key="f.id" :cx="f.u" :cy="f.v" :r="f.diameter/2" :fill="f.face==='B'?'#e96121':p.name==='Back'?'#86e9ea':'#142632'"/>
            </g>
          </template>
        </g>
      </svg>
      <small>{{recipe.width}} × {{recipe.height}} × {{recipe.depth}} mm · {{materials[recipe.material].label}} · core preview</small>
      <template v-if="profile">
        <p role="status">Shaped plans use rectangular blank prices. Designer transfer, NC and assembly sheets require square corners.</p>
        <label>Profile drawing<select :value="profile.name" @change="selected=$event.target.value"><option v-for="p in preview.profiles" :key="p.panel">{{p.name}}</option></select></label>
        <div class="drawing" v-html="drawing"></div>
        <small>{{profile.kind}} {{profile.size}} mm · outline {{profile.perimeter.toFixed(1)}} mm · area before drilling {{(profile.area/1e6).toFixed(4)}} m²</small>
        <button type="button" @click="save">Export corner SVG</button>
      </template>
      <button type="button" :aria-expanded="review" @click="review=!review">Profile and stock review</button>
      <Workshop v-if="review" :preview="preview" :recipe="recipe" :profile="profile" :color="color"/>

    </template>
  </section>
</template>
<style scoped>
.studio{display:grid;gap:8px;min-width:0;font-size:12px}

.settings{display:flex;gap:6px}.settings label{flex:1}
.studio svg,.drawing :deep(svg){display:block;width:100%;height:auto;max-height:300px}
.studio p{padding:8px;border-left:3px solid #ca9239}
</style>
