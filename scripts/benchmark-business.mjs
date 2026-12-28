import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launchDemo} from './demo-server.mjs';
import {buildFleet} from './demo-fleet.mjs';
import {recoveryPlan} from './demo-recovery.mjs';

export const profiles=[
  {name:'small',count:12,workspaces:1,clients:1},
  {name:'full',count:50,workspaces:1,clients:4},
  {name:'parallel',count:50,workspaces:4,clients:8}
];
const routes=['customers','projects','jobs','sales','management'];
const round=n=>Math.round(n*100)/100;

export function distribution(samples){
  if(!samples.length||samples.some(n=>!Number.isFinite(n)||n<0))throw Error('Invalid benchmark samples');
  const sorted=[...samples].sort((a,b)=>a-b);
  const percentile=p=>round(sorted[Math.ceil(sorted.length*p)-1]);
  return {samples:samples.length,medianMs:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1)};
}

// Broad CI ceilings allow for contention on shared runners.
export const limits={
  small:{routeMs:150,planMs:60,recoveryMs:40,peakMiB:256},
  full:{routeMs:400,planMs:150,recoveryMs:80,peakMiB:384},
  parallel:{routeMs:600,planMs:150,recoveryMs:80,peakMiB:512}
};

export function breaches(result){
  const {name,scheduling,api,peakMiB}=result;
  const budget=limits[name],errors=[];
  function check(label,value,max){
    if(!Number.isFinite(value)||value<0||value>max)errors.push(name+' '+label+' measured '+value+' limit '+max);
  }
  check('peak MiB',peakMiB,budget.peakMiB);
  check('planning p95 ms',scheduling.planning.p95Ms,budget.planMs);
  check('recovery p95 ms',scheduling.recovery.p95Ms,budget.recoveryMs);
  for(const key of routes)check(key+' p95 ms',api[key].p95Ms,budget.routeMs);
  return errors;
}

async function request(demo,route){
  const {manifest:m}=demo;
  const start=performance.now();
  const path=route==='management'?route+'?day='+m.day:route;
  const response=await fetch(demo.url+'/api/'+path,{signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,route);
  const data=await response.json();
  const elapsed=performance.now()-start;
  const rows=route==='management'?data.rows:data;
  assert.equal(rows.length,m.count,route);
  if(route==='sales'){
    assert.equal(rows.filter(r=>r.order).length,m.commercial.summary.orders);
    assert.equal(rows.reduce((n,r)=>n+(r.order?.paid??0),0),m.commercial.summary.paid);
  }
  const key={management:'job',customers:'customer',projects:'project',jobs:'job',sales:'quote'}[route];
  assert.deepEqual(rows.map(r=>route==='sales'?r.quoteId:r.id).sort(),m.links.map(l=>l[key]).sort());
  return elapsed;
}

async function scheduler(demo){
  const {manifest:m}=demo;
  const jobs=await Promise.all(m.fleet.rows.map(async row=>{
    const job=JSON.parse(await readFile(join(demo.root,'data','jobs',row.jobId+'.json'),'utf8'));
    job.revisions[0].fulfilment.status='assigned';
    return job;
  }));
  const planning=[],recovery=[];
  for(let i=0;i<21;i++){
    const start=performance.now();
    const plan=buildFleet(jobs);
    const middle=performance.now();
    const recovered=recoveryPlan(plan,jobs);
    const end=performance.now();
    assert.deepEqual(recovered.report.totals,m.recovery.totals);
    assert.equal(plan.snapshot.remaining,m.fleet.remaining);
    if(i){planning.push(middle-start);recovery.push(end-middle);}
  }
  return {orders:jobs.length,planning:distribution(planning),recovery:distribution(recovery)};
}

export async function measure(profile){
  const {workspaces,count,clients}=profile;
  const demos=[];
  try{
    const before=performance.now();
    for(let i=0;i<workspaces;i++)demos.push(await launchDemo({scenario:'business',count,seed:'bench-'+i}));
    const setupMs=round(performance.now()-before);
    const scheduling=await scheduler(demos[0]);
    for(const demo of demos)for(const route of routes)await request(demo,route);
    const times=Object.fromEntries(routes.map(r=>[r,[]]));
    const start=performance.now();
    const workers=Array.from({length:clients},async(_,lane)=>{
      for(let i=0;i<Math.ceil(20/clients)*routes.length;i++){
        const route=routes[(i+lane)%routes.length];
        times[route].push(await request(demos[lane%workspaces],route));
      }
    });
    const results=await Promise.allSettled(workers);
    for(const result of results)if(result.status==='rejected')throw result.reason;
    const seconds=(performance.now()-start)/1000;
    const api=Object.fromEntries(routes.map(r=>[r,distribution(times[r])]));
    const all=Object.values(times).flat();
    return {...profile,records:count*workspaces,setupMs,scheduling,api,http:distribution(all),
      slowestRoute:routes.reduce((a,b)=>api[a].p95Ms>=api[b].p95Ms?a:b),
      requestsPerSecond:round(all.length/seconds),peakMiB:round(process.resourceUsage().maxRSS/1024)};
  }finally{
    await Promise.all(demos.map(d=>d.close()));
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const name=process.argv[2];
  if(name){
    const profile=profiles.find(p=>p.name===name);
    if(!profile)throw Error('Unknown benchmark profile');
    console.log(JSON.stringify(await measure(profile)));
  }else{
    const results=profiles.map(p=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url),p.name],
      {encoding:'utf8',stdio:['ignore','pipe','inherit']})));
    const violations=results.flatMap(breaches);
    console.log(JSON.stringify({node:process.version,platform:process.platform,limits,results,violations},null,2));
    if(violations.length)process.exitCode=1;
  }
}
