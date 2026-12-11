import {validWorkshopDate, validateWorkshopCalendar, workshopDateOpen} from './workshop-calendar.mjs';

function identifier(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value)) {
    throw Error('Use an identifier of up to 64 letters, digits, underscores or hyphens');
  }
  return value;
}

function validateMinuteInterval(startMinute, endMinute) {
  if (!Number.isInteger(startMinute) || !Number.isInteger(endMinute) ||
      startMinute < 0 || endMinute > 1440 || startMinute >= endMinute) {
    throw Error('Choose an increasing minute interval within one day');
  }
}

// Reservations use UTC dates and half-open minute intervals within one day.
export function validateWorkshopSchedule(value) {
  if (!Array.isArray(value?.resources) || !Array.isArray(value.reservations)) {
    throw Error('Provide resource and reservation arrays');
  }
  const byId = new Map();
  const resources = value.resources.map(resource => {
    const id = identifier(resource?.id);
    const {name, kind, calendar} = resource;
    if (byId.has(id)) throw Error('Resource IDs must be unique');
    if (!['machine', 'operator'].includes(kind)) throw Error('Choose a machine or operator resource');
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
      throw Error('Provide a resource name of up to 120 characters');
    }
    const normalized = {id, name: name.trim(), kind, calendar: validateWorkshopCalendar(calendar)};
    byId.set(id, normalized);
    return normalized;
  });

  const reservationIds = new Set();
  const intervals = new Map();
  const reservations = value.reservations.map(reservation => {
    const id = identifier(reservation?.id);
    if (reservationIds.has(id)) throw Error('Reservation IDs must be unique');
    reservationIds.add(id);

    const {date, startMinute, endMinute, machineId, operatorId} = reservation;
    const jobId = identifier(reservation.jobId);
    const machine = byId.get(machineId);
    const operator = byId.get(operatorId);
    if (machine?.kind !== 'machine' || operator?.kind !== 'operator') {
      throw Error('A reservation requires an existing machine and operator');
    }
    validateMinuteInterval(startMinute, endMinute);
    const normalized = {id, jobId, date, startMinute, endMinute, machineId, operatorId};
    for (const resource of [machine, operator]) {
      if (!workshopDateOpen(date, resource.calendar)) {
        throw Error(`Resource ${resource.id} is closed on the requested date`);
      }
      const key = `${resource.id}:${date}`;
      if (!intervals.has(key)) intervals.set(key, []);
      intervals.get(key).push(normalized);
    }
    return normalized;
  });

  for (const [key, bookings] of intervals) {
    bookings.sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < bookings.length; index++) {
      if (bookings[index].startMinute < bookings[index - 1].endMinute) {
        throw Object.assign(Error(`Overlapping reservations for ${key}`), {status: 409});
      }
    }
  }
  return {resources, reservations};
}

// Requests are prioritized in input order. Each amount is additional work.
export function previewWorkshopSchedule(schedule, input) {
  if (!Array.isArray(input?.windows) || !input.windows.length || input.windows.length > 31 ||
      !Array.isArray(input.jobs) || input.jobs.length > 128) {
    throw Error('Provide 1 to 31 daily windows and up to 128 job requests');
  }
  const days = new Map();
  for (const window of input.windows) {
    if (!validWorkshopDate(window?.date) || days.has(window.date)) {
      throw Error('Provide one window per valid UTC date');
    }
    const {date, startMinute, endMinute} = window;
    validateMinuteInterval(startMinute, endMinute);
    days.set(date, {date, startMinute, endMinute, occupied: new Map()});
  }
  const windows = [...days.values()].sort((a, b) => a.date < b.date ? -1 : 1);
  const resources = new Map(schedule.resources.map(resource => [resource.id, resource]));
  function minutes(window, resourceId) {
    if (!window.occupied.has(resourceId)) {
      window.occupied.set(resourceId, new Uint8Array(1440));
    }
    return window.occupied.get(resourceId);
  }
  for (const reservation of schedule.reservations) {
    const window = days.get(reservation.date);
    if (!window) continue;
    const {machineId, operatorId, startMinute, endMinute} = reservation;
    minutes(window, machineId).fill(1, startMinute, endMinute);
    minutes(window, operatorId).fill(1, startMinute, endMinute);
  }

  const seen = new Set();
  return input.jobs.map(job => {
    const jobId = identifier(job?.jobId);
    if (seen.has(jobId)) throw Error('Request each job once per preview');
    seen.add(jobId);
    const {machineId, operatorId, requiredMinutes} = job;
    if (!Number.isSafeInteger(requiredMinutes) || requiredMinutes <= 0) {
      throw Error('Provide a positive number of minutes for each job');
    }
    const machine = resources.get(machineId);
    const operator = resources.get(operatorId);
    const segments = [];
    let remainingMinutes = requiredMinutes;
    let reason = 'insufficient-availability';
    if (machine?.kind !== 'machine' || operator?.kind !== 'operator') {
      reason = 'resource-unavailable';
    } else {
      for (const window of windows) {
        if (!remainingMinutes) break;
        if (!workshopDateOpen(window.date, machine.calendar) ||
            !workshopDateOpen(window.date, operator.calendar)) continue;
        const machineMinutes = minutes(window, machineId);
        const operatorMinutes = minutes(window, operatorId);
        let minute = window.startMinute;
        while (minute < window.endMinute && remainingMinutes) {
          if (machineMinutes[minute] || operatorMinutes[minute]) {
            minute++;
            continue;
          }
          const startMinute = minute;
          while (minute < window.endMinute && remainingMinutes &&
                 !machineMinutes[minute] && !operatorMinutes[minute]) {
            machineMinutes[minute] = 1;
            operatorMinutes[minute] = 1;
            remainingMinutes--;
            minute++;
          }
          segments.push({date: window.date, startMinute, endMinute: minute, machineId, operatorId});
        }
      }
    }
    const scheduledMinutes = requiredMinutes - remainingMinutes;
    const status = remainingMinutes === 0 ? 'scheduled' : scheduledMinutes ? 'partial' : 'unschedulable';
    return {jobId, status, reason: remainingMinutes ? reason : null,
      scheduledMinutes, remainingMinutes, segments};
  });
}
