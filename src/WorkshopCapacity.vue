<script setup>
import {ref,computed,onMounted,defineAsyncComponent} from 'vue';
import {workshopAllocationPlan} from '../shared/workshop-allocation.mjs';
import {workshopDurationPlan} from '../shared/workshop-duration.mjs';
import {validateWorkshopCapacity,workshopCapacityPlan} from '../shared/workshop-capacity.mjs';
const WorkshopAllocationArchive=defineAsyncComponent(()=>import('./WorkshopAllocationArchive.vue'));
const props=defineProps({jobs:{type:Array,required:true},candidate:{type:Object,default:null}});
const saved=ref([]),draft=ref([]),revision=ref(0),ready=ref(false),busy=ref(false),message=ref(''),name=ref(''),sheets=ref(8);
const plan=computed(()=>workshopCapacityPlan(props.jobs,saved.value,props.candidate));
const durations=computed(()=>workshopDurationPlan(props.jobs,saved.value,props.candidate));
const allocationStart=ref('');
const allocation=computed(()=>{try{return workshopAllocationPlan(props.jobs,saved.value,{startDate:allocationStart.value,candidate:props.candidate});}catch(error){return {status:error.message,jobs:[],days:[]};}});
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function calendarEnabled(entry,event){if(event.target.checked)entry.calendar={workingDays:[1,2,3,4,5],closedDates:[]};else delete entry.calendar;}
function weekday(entry,day,event){entry.calendar.workingDays=event.target.checked?[...entry.calendar.workingDays,day]:entry.calendar.workingDays.filter(d=>d!==day);}
function closures(entry,event){entry.calendar.closedDates=event.target.value.split(/[\s,]+/).filter(Boolean);}
async function request(body){const response=await fetch('/api/workshops/capacity',body?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),data=await response.json();if(!response.ok)throw Error(data.error);return data;}
async function run(action){if(busy.value)return;busy.value=true;try{await action();}catch(error){message.value=error.message;}finally{busy.value=false;}}
function accept(data){saved.value=data.workshops;draft.value=structuredClone(data.workshops);revision.value=data.revision;ready.value=true;}
const load=()=>run(async()=>{accept(await request());message.value='Workshop capacity loaded';});
function add(){try{draft.value=validateWorkshopCapacity([...draft.value,{name:name.value,sheetsPerDay:sheets.value}]);name.value='';message.value='Capacity added to draft; save to apply';}catch(error){message.value=error.message;}}
const save=()=>run(async()=>{const workshops=validateWorkshopCapacity(draft.value);accept(await request({expectedRevision:revision.value,workshops}));message.value='Workshop capacity saved';});
onMounted(load);
</script>
<template>
  <section aria-label="Workshop capacity planning">
    <h4>Workshop capacity planning</h4>
    <p class="hint">Advisory sheet capacity by due date. Assigned and in-production jobs reserve all sheets on their due date. Completed and cancelled jobs are excluded. Optional calendars close non-working due dates. Separate duration estimates use sheet capacity and working days; they do not estimate hours or machine availability.</p>
    <fieldset :disabled="busy||!ready"><legend>Daily sheet limits</legend>
      <label>Capacity workshop name<input v-model="name" maxlength="80"></label><label>Daily sheet capacity<input v-model.number="sheets" type="number" min="1" max="10000" step="1"></label><button type="button" @click="add">Add capacity draft</button>
      <ul><li v-for="(entry,index) in draft" :key="index"><strong>{{ entry.name }}</strong><input v-model.number="entry.sheetsPerDay" type="number" min="1" max="10000" step="1" :aria-label="entry.name+' daily sheet capacity'"><label><input type="checkbox" :aria-label="entry.name+' enable working calendar'" :checked="!!entry.calendar" @change="calendarEnabled(entry,$event)">Use working calendar</label><div v-if="entry.calendar"><label v-for="(day,i) in weekdays" :key="day"><input type="checkbox" :aria-label="entry.name+' working '+day" :checked="entry.calendar.workingDays.includes(i+1)" @change="weekday(entry,i+1,$event)">{{ day }}</label><label>Closed dates<input :aria-label="entry.name+' closed dates'" :value="entry.calendar.closedDates.join(', ')" placeholder="YYYY-MM-DD, YYYY-MM-DD" @change="closures(entry,$event)"></label></div><button type="button" :aria-label="'Remove capacity '+entry.name" @click="draft.splice(index,1)">Remove</button></li></ul>
      <button type="button" @click="save">Save workshop capacity</button>
    </fieldset>
    <button type="button" :disabled="busy" @click="load">Reload workshop capacity</button><p role="status" data-testid="capacity-message">{{ message }}</p>
    <template v-if="ready"><p class="hint">The table uses saved limits and all loaded jobs, regardless of register filters. Proposed assignment rows are previews only. Undated work has no utilization percentage. Names match without case or surrounding spaces. Reload jobs to include changes made elsewhere.</p>
      <article v-for="group in plan" :key="group.name"><h5>{{ group.name }} · {{ group.sheetsPerDay??'unknown' }} sheets/day</h5>
        <p v-if="!group.days.length">No active sheet reservations.</p>
        <table v-else><thead><tr><th>Due date</th><th>Jobs</th><th>Sheets</th><th>Utilization</th><th>Status</th></tr></thead><tbody><tr v-for="day in group.days" :key="day.date" data-testid="capacity-row"><td>{{ day.date||'No due date' }}</td><td>{{ day.jobs }}</td><td>{{ day.sheets }}{{ day.proposedSheets?' (includes '+day.proposedSheets+' proposed)':'' }}</td><td>{{ day.utilization===null?'Unknown':day.utilization+'%' }}</td><td>{{ !day.date?'Unscheduled':day.workingDay===false?'Closed day':group.sheetsPerDay===null?'Capacity not set':day.overbooked?'Over capacity':'Within capacity' }}</td></tr></tbody></table>
      </article><p v-if="!plan.length">Add a capacity limit or assign a workshop job to see reservations.</p>
      <h5>Working-day duration estimates</h5><p class="hint">Independent estimates count backwards from the due date using saved sheet capacity and calendar. Closed due dates roll back to the last working date. Estimates may overlap: they do not allocate shared capacity, sequence machines or include labour. Maximum look-back: 3660 calendar days. Zero sheets means no estimated sheet work, not no production work.</p><table v-if="durations.length"><thead><tr><th>Job</th><th>Workshop</th><th>Working days</th><th>Estimated start</th><th>Estimated finish</th><th>Status</th></tr></thead><tbody><tr v-for="row in durations" :key="row.id" data-testid="duration-row"><td>{{ row.id }}{{ row.proposed?' (proposed)':'' }}</td><td>{{ row.workshop }}</td><td>{{ row.workingDays??'Unknown' }}</td><td>{{ row.startDate??'Unknown' }}</td><td>{{ row.finishDate??'Unknown' }}</td><td>{{ row.status }}</td></tr></tbody></table>
      <section aria-label="Shared workshop allocation"><h5>Shared-capacity allocation preview</h5><label>Allocation start date<input v-model="allocationStart" type="date" aria-label="Allocation start date"></label><p class="hint">Read-only forward plan over 366 calendar days. In-production jobs first, then assigned jobs by due date and stable ID; proposed work follows existing jobs. Working days share the saved sheet limit. Uses full sheet counts, including in-production work; labour and machine sequencing are not inferred. This does not save reservations or change due dates.</p><WorkshopAllocationArchive :jobs="jobs" :capacity="{revision,workshops:saved}" :allocation="allocation"/><p role="status" data-testid="allocation-status">{{ allocation.status }}</p><table v-if="allocation.jobs.length"><thead><tr><th>Job</th><th>Workshop</th><th>Start</th><th>Finish</th><th>Allocated / unallocated sheets</th><th>Status</th></tr></thead><tbody><tr v-for="row in allocation.jobs" :key="row.id" data-testid="allocation-job"><td>{{ row.id }}{{ row.proposed?' (proposed)':'' }}</td><td>{{ row.workshop }}</td><td>{{ row.startDate??'Unknown' }}</td><td>{{ row.finishDate??'Unknown' }}</td><td>{{ row.allocatedSheets }} / {{ row.unallocatedSheets }}</td><td>{{ row.status }}</td></tr></tbody></table><table v-if="allocation.days.length"><thead><tr><th>Workshop</th><th>Date</th><th>Allocated / capacity sheets</th><th>Jobs</th></tr></thead><tbody><tr v-for="day in allocation.days" :key="day.workshop+day.date" data-testid="allocation-day"><td>{{ day.workshop }}</td><td>{{ day.date }}</td><td>{{ day.sheets }} / {{ day.capacity }}</td><td>{{ day.allocations.map(a=>a.id+': '+a.sheets).join(', ') }}</td></tr></tbody></table></section>
    </template>
  </section>
</template>
