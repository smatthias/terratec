import {validWorkshopDate} from '../shared/workshop-calendar.mjs';
import {teamReview} from './team-review.mjs';
import {previewWorkshopSchedule} from '../shared/workshop-schedule.mjs';
import {workshopScheduleStore} from './workshop-schedule-store.mjs';
import {MAX_BILLING_BACKUP_BYTES} from '../shared/billing-store-backup.mjs';
import {billingReferenceStore} from './billing-reference-store.mjs';
import {workshopAllocationStore} from './workshop-allocation-store.mjs';
import {workshopCapacityStore} from './workshop-capacity-store.mjs';
import {startupConfig,checkStartup} from './startup-check.mjs';
import {checkStorage,parseStoredProject,storageError} from './storage-check.mjs';
import { createServer } from 'node:http';
import { readFile, mkdir, rename, writeFile, rm } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import {MAX_JOB_BACKUP_BYTES} from '../shared/job-backup.mjs';
import {customerStore} from './customer-store.mjs';
import {jobStore} from './job-store.mjs';
import { projectStore, MAX_TIMELINE_BYTES } from './project-store.mjs';
import { validateProject } from './project.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
export function makeServer({ reviewers=process.env.TERRATEC_REVIEWERS, dataDir = resolve(root, 'data'), corePath = resolve(root, 'build/terratec-core'), staticDir }  = {}) {
  const capacity=workshopCapacityStore(dataDir),billing=billingReferenceStore(dataDir);
  const projects=projectStore(dataDir),jobs=jobStore(dataDir),customers=customerStore(dataDir);
  const reviews=teamReview(dataDir,projects,reviewers);
  const schedule = workshopScheduleStore(dataDir);
  const allocations=workshopAllocationStore(dataDir,async()=>({jobs:await jobs.list(),capacity:await capacity.read()}));
  return createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(value));
    };
    // Oversized uploads: answer, then close the connection instead of leaving the rest of the body unread on it.
    const tooLarge=error=>{res.setHeader('Connection','close');res.once('finish',()=>req.socket?.destroy());send(413,{error});};
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if(path==='/api/billing/reference/restore'){
        if(req.method!=='POST')return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>MAX_BILLING_BACKUP_BYTES*2+4096)return tooLarge('Billing restore request exceeds its backup envelope limit');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid billing restore JSON'});}
        return send(200,await billing.restore(input));
      }
      if(path==='/api/billing/reference'){
        if(req.method==='GET')return send(200,await billing.read());
        if(req.method!=='PUT')return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4198400)return tooLarge('Reference billing request exceeds 4 MiB plus envelope');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid reference billing JSON'});}
        return send(200,await billing.import(input));
      }
      if(path==='/api/workshops/allocation'){
        if(req.method==='GET')return send(200,await allocations.current());
        if(req.method!=='PUT')return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4096)return tooLarge('Allocation request exceeds 4 KiB');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid allocation JSON'});}
        return send(200,await allocations.save(input));
      }
      if (path === '/api/workshops/schedule' || path === '/api/workshops/schedule/preview') {
        const preview = path.endsWith('/preview');
        if (!preview && req.method === 'GET') return send(200, await schedule.read());
        if (req.method !== (preview ? 'POST' : 'PUT')) return send(405, {error: 'Method not allowed'});
        if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
          return send(415, {error: 'Use application/json'});
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 1024 * 1024) return tooLarge('Schedule request exceeds 1 MiB');
          chunks.push(chunk);
        }
        let input;
        try {
          input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          return send(400, {error: 'Invalid schedule JSON'});
        }
        if (!preview) return send(200, await schedule.save(input));
        const source = await schedule.read();
        let jobs;
        try {
          jobs = previewWorkshopSchedule(source, input);
        } catch (error) {
          return send(400, {error: error.message});
        }
        return send(200, {revision: source.revision, jobs});
      }
      if(path==='/api/workshops/capacity') {
        if(req.method==='GET')return send(200,await capacity.read());
        if(req.method!=='PUT')return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>16384)return tooLarge('Capacity settings exceed 16 KiB');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid capacity JSON'});}
        return send(200,await capacity.save(input));
      }
      if(path==='/api/storage/check' && req.method==='POST')return send(200,await checkStorage(dataDir));
      if (staticDir && !path.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD')) {
        const base = resolve(staticDir);
        const target = resolve(base, '.' + decodeURIComponent(path === '/' ? '/index.html' : path));
        if (!target.startsWith(base + sep)) return send(404, {error:'File not found'});
        try {
          const body = await readFile(target);
          const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
          res.writeHead(200, {'Content-Type':types[extname(target)] || 'application/octet-stream','Cache-Control': target.includes(sep+'assets'+sep) ? 'public, max-age=31536000, immutable' : 'no-cache'});
          return res.end(req.method === 'HEAD' ? undefined : body);
        } catch (error) { if (error.code === 'ENOENT' || error.code === 'EISDIR') return send(404,{error:'File not found'}); throw error; }
      }
      if(path==='/api/management'){
        if(req.method!=='GET')return send(405,{error:'Method not allowed'});
        const day=new URL(req.url,'http://localhost').searchParams.get('day');
        if(!validWorkshopDate(day))return send(400,{error:'Choose a valid planning date'});
        let settings;
        try{settings=(await capacity.read()).workshops;}
        catch(error){if(error.status!==422)throw error;settings=null;}
        return send(200,await jobs.management(day,settings));
      }
      if(path==='/api/sales'){
        if(req.method==='GET')return send(200,await jobs.sales());
        if(req.method!=='POST')return send(405,{error:'Method not allowed'});
        if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')
          return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>4096)return tooLarge('Sales request exceeds 4 KiB');
          chunks.push(chunk);
        }
        let input;
        try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
        catch{return send(400,{error:'Invalid sales JSON'});}
        return send(200,await jobs.sales(input));
      }
      if(path==='/api/quotes'&&req.method==='GET')return send(200,await jobs.quotes());
      const customerRestore=path==='/api/customers/restore';
      const customerMatch=path.match(/^\/api\/customers\/([^/]+)$/);
      if(path==='/api/customers'||customerMatch){
        if(req.method==='GET'&&!customerRestore)return send(200,customerMatch?await customers.read(customerMatch[1]):await customers.list());
        if(req.method!==(customerMatch&&!customerRestore?'PUT':'POST'))return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192)return tooLarge('Customer request exceeds 8 KiB');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid customer JSON'});}
        return send(customerRestore?201:customerMatch?200:201,customerRestore?await customers.restore(input):await customers.save(input,customerMatch?.[1]));
      }
      const restoring=path==='/api/jobs/restore';
      const jobMatch=path.match(/^\/api\/jobs\/([^/]+)(?:\/(revisions|review|fulfilment|quality|quotes|quote-status))?$/);
      if(path==='/api/jobs'||jobMatch){
        if(req.method==='GET'&&path==='/api/jobs')return send(200,await jobs.list());
        if(req.method==='GET'&&jobMatch&&!jobMatch[2]&&!restoring)return send(200,await jobs.read(jobMatch[1]));
        if(req.method!=='POST'||(jobMatch&&!jobMatch[2]&&!restoring))return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>(restoring?MAX_JOB_BACKUP_BYTES:131072))return tooLarge(restoring?'Job backup exceeds 16 MiB':'Job request exceeds 128 KiB');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid job JSON'});}
        const record=restoring?await jobs.restore(input):path==='/api/jobs'?await jobs.create(input):jobMatch[2]==='revisions'?await jobs.revise(jobMatch[1],input):jobMatch[2]==='review'?await jobs.review(jobMatch[1],input):jobMatch[2]==='quality'?await jobs.quality(jobMatch[1],input):jobMatch[2]==='quotes'?await jobs.quote(jobMatch[1],input):jobMatch[2]==='quote-status'?await jobs.quoteStatus(jobMatch[1],input):await jobs.fulfil(jobMatch[1],input);
        return send(path==='/api/jobs'||restoring?201:200,record);
      }
      const reviewMatch=path.match(/^\/api\/projects\/([^/]+)\/reviews$/);
      if(reviewMatch){
        if(req.method!=='POST')return send(405,{error:'Method not allowed'});
        if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')return send(415,{error:'Use application/json'});
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>8192)return tooLarge('Review request exceeds 8 KiB');
          chunks.push(chunk);
        }
        let input;
        try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
        catch{return send(400,{error:'Invalid review JSON'});}
        return send(200,await reviews(reviewMatch[1],req.headers.authorization,input));
      }
      const timelineMatch=path.match(/^\/api\/projects\/([^/]+)\/timeline$/);
      if(timelineMatch){
        if(req.method==='GET')return send(200,await projects.readTimeline(timelineMatch[1]));
        if(req.method!=='PUT')return send(405,{error:'Method not allowed'});
        if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))return send(415,{error:'Use application/json'});
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>MAX_TIMELINE_BYTES)return tooLarge('Project history exceeds 2 MiB');chunks.push(chunk);}
        let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid history JSON'});}
        return send(200,await projects.saveTimeline(timelineMatch[1],input));
      }
      const projectMatch=path.match(/^\/api\/projects\/([^/]+)$/);
      if(req.method==='GET' && path==='/api/projects') return send(200,await projects.list());
      if(req.method==='GET' && projectMatch) return send(200,await projects.read(projectMatch[1]));
      if (req.method === 'GET' && path === '/api/health') return send(200, { status: 'ok' });
      if (req.method === 'GET' && path === '/api/project') {
        try { return send(200, parseStoredProject(await readFile(join(dataDir, 'project.json'), 'utf8'),'Legacy project')); }
        catch (error) { if (error.code === 'ENOENT') return send(404, { error: 'No saved project yet' }); throw error; }
      }
      if (req.method !== 'PUT' && req.method !== 'POST') return send(404, { error: 'Route not found' });
      if (path !== '/api/project' && path !== '/api/geometry' && path !== '/api/projects' && !projectMatch) return send(404, { error: 'Route not found' });
      if ((path === '/api/project' && req.method !== 'PUT') || (path === '/api/geometry' && req.method !== 'POST') || (path==='/api/projects' && req.method!=='POST') || (projectMatch && req.method!=='PUT'))
        return send(405, { error: 'Method not allowed' });
      // The development service accepts same-origin JSON requests only.
      if (!req.headers['content-type']?.toLowerCase().startsWith('application/json'))
        return send(415, { error: 'Use application/json' });
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 65536) return tooLarge('Project exceeds 64 KiB');
        chunks.push(chunk);
      }
      let project;
      try { project = validateProject(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { return send(400, { error: error.message }); }
      if(path==='/api/projects' || projectMatch) return send(path==='/api/projects'?201:200,await projects.save(project,projectMatch?.[1]));
      if (path === '/api/geometry') {
        try {
          const { height, outline } = project.room;
          const { stdout } = await run(corePath, ['--polygon', height, ...outline.flatMap(p => [p.x,p.z])].map(String), { timeout: 5000 });
          return send(200, JSON.parse(stdout));
        } catch { return send(503, { error: 'Geometry core unavailable. Build terratec-core first.' }); }
      }
      await mkdir(dataDir, { recursive: true });
      const temporary = join(dataDir, `${randomUUID()}.tmp`);
      try {
        await writeFile(temporary, JSON.stringify(project, null, 2) + '\n');
        await rename(temporary, join(dataDir, 'project.json'));
      } finally { await rm(temporary, { force: true }); }
      send(200, project);
    } catch (cause) {
      const error=storageError(cause);
      if(!error.status) console.error(error);
      if (!res.headersSent) send(error.status||500, { error: error.status?error.message:'Project service failed',...(error.code&&error.status?{code:error.code}:{}) });
      else res.end();
    }
  });
}
export async function startConfiguredServer(options={}) {
  const config=startupConfig(process.env,options),report=await checkStartup(config);
  for(const issue of report.issues)console.error(`Startup ${issue.code}: ${issue.message}`);
  if(report.status==='error')throw Error('Startup checks failed. Correct the configuration before restarting.');
  const server=makeServer(config);
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(config.port,config.host,resolve);});
  console.log(`${options.production?'TerraTec':'TerraTec API'}: http://${config.host}:${config.port}`);return server;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try{await startConfiguredServer();}catch(error){console.error(error.code==='EADDRINUSE'?'Startup: PORT is already in use. Stop the other service or choose another PORT.':error.message);process.exitCode=1;}
}
