<script setup>
import {computed, defineAsyncComponent, onMounted, ref} from 'vue';

const Dispatch=defineAsyncComponent(()=>import('./WorkshopDispatch.vue'));
const ScheduleEditor = defineAsyncComponent(() => import('./WorkshopScheduleEditor.vue'));

const props = defineProps({jobs: {type: Array, required: true}});
const source = ref(null);
const windows = ref([{date: '', start: '', end: ''}]);
const requests = ref([]);
const result = ref(null);
const busy = ref(false);
const error = ref('');
const message = ref('');
const editorOpen = ref(false);
const editorMounted = ref(false);
const activeJobs = computed(() => props.jobs.filter(job =>
  ['assigned', 'in-production'].includes(job.workflowState)));
const machineOptions = computed(() => source.value?.resources.filter(resource => resource.kind === 'machine') ?? []);
const operatorOptions = computed(() => source.value?.resources.filter(resource => resource.kind === 'operator') ?? []);
const jobNames = computed(() => new Map(props.jobs.map(job => [job.id, job.name])));
const statusLabels = {scheduled: 'Scheduled', partial: 'Partial', unschedulable: 'Unschedulable'};

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(part => String(part).padStart(2, '0')).join(':');
}

const payload = computed(() => ({
  windows: windows.value.map(({date, start, end}) => ({
    date,
    startMinute: toMinutes(start),
    endMinute: end === '00:00' ? 1440 : toMinutes(end)
  })),
  jobs: requests.value.map(({jobId, machineId, operatorId, requiredMinutes}) => ({
    jobId, machineId, operatorId, requiredMinutes
  }))
}));
const visibleResult = computed(() =>
  result.value?.input === JSON.stringify(payload.value) ? result.value.plan : null);
const ready = computed(() => windows.value.every(window => window.date && window.start && window.end) &&
  requests.value.length > 0 && requests.value.every(row =>
    activeJobs.value.some(job => job.id === row.jobId) &&
    machineOptions.value.some(machine => machine.id === row.machineId) &&
    operatorOptions.value.some(operator => operator.id === row.operatorId) &&
    Number.isSafeInteger(row.requiredMinutes) && row.requiredMinutes > 0));

async function request(path, options) {
  const response = await fetch('/api/workshops/schedule' + path, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

async function run(action) {
  busy.value = true;
  error.value = '';
  message.value = '';
  result.value = null;
  try {
    await action();
  } catch (failure) {
    error.value = failure.message;
  } finally {
    busy.value = false;
  }
}

function load() {
  return run(async () => { source.value = await request(''); });
}

function save(input) {
  return run(async () => {
    source.value = await request('', {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input)
    });
    message.value = 'Calendars and reservations saved.';
  });
}

function preview() {
  return run(async () => {
    const input = JSON.stringify(payload.value);
    const plan = await request('/preview', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: input
    });
    result.value = {input, plan};
  });
}

onMounted(load);
</script>

<template>
  <section aria-label="Resource schedule preview">
    <h5>Resource schedule preview</h5>
    <p>Enter UTC windows and additional minutes. Jobs run in listed order across available slots.</p>
    <button v-if="!source" type="button" :disabled="busy" @click="load">Reload resource calendars</button>
    <button v-if="source" type="button" :aria-expanded="editorOpen" @click="editorMounted = true; editorOpen = !editorOpen">Edit calendars and reservations</button>
    <ScheduleEditor v-if="source && editorMounted" v-show="editorOpen" :source="source" :jobs="jobs" :busy="busy" @save="save" @reload="load"/>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="source && (!machineOptions.length || !operatorOptions.length)">A saved machine and operator are required to preview a schedule.</p>
    <p v-else-if="source && !activeJobs.length">Assign a workshop job to preview its schedule.</p>
    <fieldset v-else-if="source" :disabled="busy">
      <legend>Planning inputs</legend>
      <fieldset v-for="(window, index) in windows" :key="index">
        <legend>Work window {{ index + 1 }}</legend>
        <label>UTC date<input v-model="window.date" type="date"></label>
        <label>Start time<input v-model="window.start" type="time"></label>
        <label>End time<input v-model="window.end" type="time"></label>
        <button type="button" :disabled="windows.length === 1" @click="windows.splice(index, 1)">Remove window</button>
      </fieldset>
      <small>Use 00:00 as the end time for midnight at the end of the selected date.</small>
      <button type="button" :disabled="windows.length >= 31" @click="windows.push({date: '', start: '', end: ''})">Add work window</button>

      <fieldset v-for="(row, index) in requests" :key="index">
        <legend>Job priority {{ index + 1 }}</legend>
        <label>Job<select v-model="row.jobId">
          <option value="">Choose job</option>
          <option v-for="job in activeJobs" :key="job.id" :value="job.id"
            :disabled="requests.some(other => other !== row && other.jobId === job.id)">{{ job.name }}</option>
        </select></label>
        <label>Machine<select v-model="row.machineId">
          <option value="">Choose machine</option>
          <option v-for="machine in machineOptions" :key="machine.id" :value="machine.id">{{ machine.name }}</option>
        </select></label>
        <label>Operator<select v-model="row.operatorId">
          <option value="">Choose operator</option>
          <option v-for="operator in operatorOptions" :key="operator.id" :value="operator.id">{{ operator.name }}</option>
        </select></label>
        <label>Remaining work (minutes)<input v-model.number="row.requiredMinutes" type="number" min="1" step="1"></label>
        <button type="button" @click="requests.splice(index, 1)">Remove job</button>
      </fieldset>
      <button type="button" :disabled="requests.length >= Math.min(128, activeJobs.length)"
        @click="requests.push({jobId: '', machineId: '', operatorId: '', requiredMinutes: ''})">Add job</button>
      <button type="button" :disabled="!ready" @click="preview">Preview resource schedule</button>
    </fieldset>
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-if="visibleResult" aria-label="Preview results">
      <p role="status">Preview from schedule revision {{ visibleResult.revision }}. Reservations are unchanged.</p>
      <table>
        <thead><tr><th>Job</th><th>Status</th><th>Scheduled minutes</th><th>Remaining minutes</th><th>UTC time slots</th></tr></thead>
        <tbody>
          <tr v-for="row in visibleResult.jobs" :key="row.jobId">
            <td>{{ jobNames.get(row.jobId) ?? row.jobId }}</td>
            <td>{{ statusLabels[row.status] }}<span v-if="row.reason === 'resource-unavailable'"> (resource unavailable)</span></td>
            <td>{{ row.scheduledMinutes }}</td>
            <td>{{ row.remainingMinutes }}</td>
            <td><ul v-if="row.segments.length">
              <li v-for="slot in row.segments" :key="slot.date + ':' + slot.startMinute">
                {{ slot.date }} {{ formatTime(slot.startMinute) }}–{{ formatTime(slot.endMinute) }}
              </li>
            </ul><span v-else>None</span></td>
          </tr>
        </tbody>
      </table>
      <Dispatch :jobs="jobs" :input="payload" :revision="visibleResult.revision"/>
    </section>
  </section>
</template>
