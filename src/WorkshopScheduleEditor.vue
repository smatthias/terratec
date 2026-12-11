<script setup>
import {computed, ref, watch} from 'vue';

const props = defineProps({
  source: {type: Object, required: true},
  jobs: {type: Array, required: true},
  busy: Boolean
});
const emit = defineEmits(['save', 'reload']);
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const resources = ref([]);
const reservations = ref([]);
const revision = ref(0);
const machines = computed(() => resources.value.filter(resource => resource.kind === 'machine'));
const operators = computed(() => resources.value.filter(resource => resource.kind === 'operator'));
const jobIds = computed(() => new Set(props.jobs.map(job => job.id)));

function formatTime(minutes) {
  return [Math.floor(minutes / 60) % 24, minutes % 60].map(part => String(part).padStart(2, '0')).join(':');
}

function toMinutes(time) {
  if (!time) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

watch(() => props.source, source => {
  revision.value = source.revision;
  resources.value = source.resources.map(({calendar, ...resource}) => ({
    ...resource,
    workingDays: [...calendar.workingDays],
    closedDates: calendar.closedDates.join(', ')
  }));
  reservations.value = source.reservations.map(({startMinute, endMinute, ...reservation}) => ({
    ...reservation, start: formatTime(startMinute), end: formatTime(endMinute)
  }));
}, {immediate: true});

function newId() {
  const values = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(values, value => value.toString(16).padStart(8, '0')).join('');
}

function addResource() {
  resources.value.push({
    id: newId(), kind: 'machine', name: '', workingDays: [], closedDates: ''
  });
}

function addReservation() {
  reservations.value.push({
    id: newId(), jobId: '', machineId: '', operatorId: '', date: '', start: '', end: ''
  });
}

function save() {
  emit('save', {
    expectedRevision: revision.value,
    resources: resources.value.map(({workingDays, closedDates, ...resource}) => ({
      ...resource,
      calendar: {workingDays, closedDates: closedDates.split(/[\s,]+/).filter(Boolean)}
    })),
    reservations: reservations.value.map(({start, end, ...reservation}) => ({
      ...reservation, startMinute: toMinutes(start), endMinute: end === '00:00' ? 1440 : toMinutes(end)
    }))
  });
}
</script>

<template>
  <form aria-label="Resource calendars and reservations" @submit.prevent="save">
    <fieldset :disabled="busy">
      <legend>Resource calendars and reservations</legend>
      <fieldset v-for="(resource, index) in resources" :key="resource.id">
        <legend>Resource {{ index + 1 }}</legend>
        <label>Resource name<input v-model.trim="resource.name" maxlength="120" required></label>
        <label>Resource type<select v-model="resource.kind">
          <option value="machine">Machine</option><option value="operator">Operator</option>
        </select></label>
        <fieldset>
          <legend>Working days (UTC)</legend>
          <label v-for="(day, i) in weekdays" :key="day">
            <input v-model="resource.workingDays" type="checkbox" :value="i + 1">{{ day }}
          </label>
        </fieldset>
        <label>Closed dates<input v-model="resource.closedDates" placeholder="YYYY-MM-DD, YYYY-MM-DD"></label>
        <button type="button" @click="resources.splice(index, 1)">Remove resource</button>
      </fieldset>
      <button type="button" @click="addResource">Add resource</button>

      <p>Reservation times use UTC. Enter 00:00 as the end time for midnight at the end of the selected date.</p>
      <fieldset v-for="(row, index) in reservations" :key="row.id">
        <legend>Reservation {{ index + 1 }}</legend>
        <label>Job<select v-model="row.jobId" required>
          <option value="">Choose job</option>
          <option v-if="row.jobId && !jobIds.has(row.jobId)" :value="row.jobId">{{ row.jobId }} (unlisted)</option>
          <option v-for="job in jobs" :key="job.id" :value="job.id">{{ job.name }}</option>
        </select></label>
        <label>Machine<select v-model="row.machineId" required>
          <option value="">Choose machine</option>
          <option v-for="machine in machines" :key="machine.id" :value="machine.id">{{ machine.name }}</option>
        </select></label>
        <label>Operator<select v-model="row.operatorId" required>
          <option value="">Choose operator</option>
          <option v-for="operator in operators" :key="operator.id" :value="operator.id">{{ operator.name }}</option>
        </select></label>
        <label>UTC date<input v-model="row.date" type="date" required></label>
        <label>Start time<input v-model="row.start" type="time" required></label>
        <label>End time<input v-model="row.end" type="time" required></label>
        <button type="button" @click="reservations.splice(index, 1)">Remove reservation</button>
      </fieldset>
      <button type="button" :disabled="!jobs.length || !machines.length || !operators.length" @click="addReservation">Add reservation</button>
      <button type="submit">Save calendars and reservations</button>
      <button type="button" @click="emit('reload')">Discard edits and reload</button>
    </fieldset>
  </form>
</template>
