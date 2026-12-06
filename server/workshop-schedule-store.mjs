import {randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const pendingWrites = new Map();
const fail = (message, status) => Object.assign(Error(message), {status});

export function workshopScheduleStore(dataDir) {
  const file = resolve(dataDir, 'workshop-schedule.json');

  async function read() {
    try {
      const record = JSON.parse(await readFile(file, 'utf8'));
      if (record?.version !== 1 || !Number.isSafeInteger(record.revision) || record.revision < 1) {
        throw Error('Unsupported schedule record');
      }
      return {version: 1, revision: record.revision, ...validateWorkshopSchedule(record)};
    } catch (error) {
      if (error.code === 'ENOENT') return {version: 1, revision: 0, resources: [], reservations: []};
      if (error.code) throw error;
      throw fail('Workshop schedule is unreadable or unsupported. The original file has been kept.', 422);
    }
  }

  return {
    read,
    async save(input) {
      if (!Number.isSafeInteger(input?.expectedRevision) || input.expectedRevision < 0) {
        throw fail('Provide a valid schedule revision', 400);
      }
      let schedule;
      try {
        schedule = validateWorkshopSchedule(input);
      } catch (error) {
        throw fail(error.message, error.status ?? 400);
      }
      const expectedRevision = input.expectedRevision;
      const write = (pendingWrites.get(file) ?? Promise.resolve()).then(async () => {
        const current = await read();
        if (expectedRevision !== current.revision) {
          throw fail('Workshop schedule changed. Reload before saving.', 409);
        }
        const record = {version: 1, revision: current.revision + 1, ...schedule};
        await mkdir(dirname(file), {recursive: true});
        const temporary = `${file}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, JSON.stringify(record) + '\n', {flag: 'wx'});
          await rename(temporary, file);
        } finally {
          await rm(temporary, {force: true});
        }
        return record;
      });
      const tail = write.catch(() => {});
      pendingWrites.set(file, tail);
      try {
        return await write;
      } finally {
        if (pendingWrites.get(file) === tail) pendingWrites.delete(file);
      }
    }
  };
}
