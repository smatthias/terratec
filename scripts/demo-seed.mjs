import {marginsDemo} from './demo-margins.mjs';
import {deliveryDemo} from './demo-delivery.mjs';
import {inventoryDemo} from './demo-inventory.mjs';
import {maintenanceDemo} from './demo-maintenance.mjs';
import {workshopNesting} from '../shared/workshop-nesting.mjs';
import {optimizeProduction} from '../shared/production-optimizer.mjs';
import {businessReport} from './demo-business.mjs';
import {recoveryPlan} from './demo-recovery.mjs';
import {commercialSnapshot} from './demo-commercial.mjs';
import {simulateLifecycle} from './demo-lifecycle.mjs';
import {sites,fleetCase,buildFleet} from './demo-fleet.mjs';
import {portfolioCase,portfolioCustomer,designHistory,portfolioSummary} from './demo-portfolio.mjs';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateCustomer} from '../shared/customers.mjs';
import {validateProject} from '../shared/project.mjs';
import {createJobManifest} from '../shared/job-manifest.mjs';
import {exportJobBackup,validateJobBackup} from '../shared/job-backup.mjs';
import {quoteCosting,validateQuoteDetails} from '../shared/quote.mjs';
import {nextQuoteLifecycle} from '../shared/quote-lifecycle.mjs';
import {validateWorkshopCapacity} from '../shared/workshop-capacity.mjs';
import {checkStorage} from '../server/storage-check.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const pricing={currency:'EUR',sheetRates:{oak:10500,birch:8300,white:6400},
  handleUnitCents:350,labourHourlyCents:5200,labourMinutesPerPanel:8,markupBps:2200};
const states=['planned','reviewed','assigned','in-production','completed','cancelled','blocked'];
const workshops=['DEMO North','DEMO South'];
const day='2026-12-23';
const marker='SYNTHETIC · demonstration only';
const text=value=>JSON.stringify(value)+'\n';

export function options(args){
  const values={};
  for(let i=0;i<args.length;i+=2){
    const flag=args[i],value=args[i+1];
    if(!['--seed','--count','--scenario'].includes(flag)||!value||value.startsWith('--')||Object.hasOwn(values,flag.slice(2)))
      throw Error('Use --seed NAME --count 1..50 --scenario basic|portfolio|fleet|lifecycle|commercial|recovery|business|optimize|fill|nesting|maintenance|inventory|delivery|margins|pricing|comparison|stress|phase4');
    values[flag.slice(2)]=value;
  }
  if(values.count!==undefined){
    if(!/^[1-9][0-9]?$/.test(values.count))throw Error('Expect a whole number of jobs');
    values.count=Number(values.count);
  }
  return values;
}

export async function generateDemo({seed='workshop-01',count=12,scenario='basic'}={}){
  if(!['basic','portfolio','fleet','lifecycle','commercial','recovery','business','optimize','fill','nesting','maintenance','inventory','delivery','margins','pricing','comparison','stress','phase4'].includes(scenario))throw Error('Choose basic, portfolio, fleet, lifecycle, commercial, recovery, business, optimize, fill, nesting, maintenance, inventory, delivery, margins, pricing, comparison, stress or phase4');
  if(typeof seed!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(seed))throw Error('Use a short alphanumeric seed with optional dash or underscore');
  if(!Number.isInteger(count)||count<1||count>50)throw Error('Choose 1 to 50 jobs');
  const files=new Map(),links=[],accounts=[];
  const put=(name,value)=>files.set(name,text(value));
  const business=scenario==='business';
  const commercial=scenario==='commercial',salesJobs=[];
  const fleet=['fleet','lifecycle','recovery','business','optimize','fill','nesting','maintenance','inventory','delivery','margins','pricing','comparison','stress','phase4'].includes(scenario),fleetJobs=[];
  const capacities=validateWorkshopCapacity(fleet?
    sites.map((name,i)=>({name,sheetsPerDay:4+i%5})):
    workshops.map((name,i)=>({name,sheetsPerDay:i?5:1})));
  put('workshop-capacity.json',{version:1,revision:1,workshops:capacities});
  for(let i=0;i<count;i++){
    const digest=key=>hash(JSON.stringify([seed,i,key]));
    const number=(key,range)=>parseInt(digest(key).slice(0,8),16)%range;
    const id=key=>{
      const s=digest(key);
      return [s.slice(0,8),s.slice(8,12),'4'+s.slice(13,16),'8'+s.slice(17,20),s.slice(20,32)].join('-');
    };
    const dispatch=fleet?fleetCase(i):null;
    const profile=commercial||scenario==='portfolio'?portfolioCase(i,number):null;
    const tag='DEMO '+String(i+1).padStart(3,'0'),state=business&&i%7===4?'reviewed':business&&i%7===6?'cancelled':
      dispatch?.state??profile?.state??states[i%states.length];
    const when=profile?.when??(minute=>new Date(Date.UTC(2026,business?11:10,1+number('day',business?10:25),9,minute)).toISOString());
    if(profile&&profile.visit===0){
      const {segment,material}=profile;
      accounts.push({customer:portfolioCustomer(profile,id('account')),segment,material,projects:[]});
    }
    const customer=profile?accounts[profile.account].customer:{id:id('customer'),version:1,updatedAt:when(business?-3000:0),...validateCustomer({
      name:tag+' '+['Interiors','Studio','Joinery','Design'][number('client',4)],
      email:'demo-'+(i+1)+'@example.invalid',notes:marker})};
    put('customers/'+customer.id+'.json',customer);
    const base=validateProject({schemaVersion:1,units:'m',name:tag+' '+(profile?.room??'room'),room:{width:profile?.segment==='Commercial'?8:6,depth:4,height:3}});
    const units=state==='blocked'?0:profile?.units??(1+number('units',3));
    const furniture=Array.from({length:units},(_,n)=>({
      id:'demo-'+n,type:'cabinet',name:tag+' unit '+(n+1),x:(n-(profile?(units-1)/2:1))*1.6,z:0,rotation:0,
      ...(profile?{material:profile.material}:dispatch?.stock??{}),
      width:(65+number('width'+n,dispatch?.stock.stockWidthMm===1050?31:46))/100,height:(100+number('height'+n,91))/100,
      depth:.5,thickness:.018,shelves:1+number('shelves'+n,4)}));
    const project=validateProject({...base,room:{...base.room,furniture}});
    put('projects/'+id('project')+'.json',{id:id('project'),updatedAt:when(1),project});
    if(profile||business)put('projects/'+id('project')+'.timeline.json',designHistory(base,project,when));
    const manifest=await createJobManifest(project,when(2));
    if((manifest.validation.status==='blocked')!==(state==='blocked'))throw Error('Unexpected handoff status for '+tag);
    const revision={number:1,manifest,status:'planned',review:null};
    if(state!=='blocked'){
      const details=validateQuoteDetails({customerId:customer.id,customer:customer.name,customerContact:customer.email,
        reference:'DEMO-Q-'+(i+1),notes:marker});
      const quote={id:id('quote'),details,createdAt:when(3),costing:quoteCosting(manifest,1,pricing)};
      revision.quotes=[quote];
      if(state!=='planned'){
        revision.status='reviewed';
        revision.review={reviewer:'DEMO reviewer',note:marker,reviewedAt:when(4)};
        const steps=state==='reviewed'?['sent']:['sent',state==='cancelled'?'declined':'accepted'];
        steps.forEach((status,index)=>{
          quote.lifecycle=nextQuoteLifecycle(quote,{status,expectedEvent:index,actor:'DEMO sales',note:marker},when(5+index));
        });
        if(state!=='reviewed'){
          const route=state==='assigned'?['assigned']:state==='completed'?['assigned','in-production','completed']:['assigned',state];
          revision.fulfilment={status:state,workshop:dispatch?.workshop??workshops[Math.floor(i/7)%2],
            dueDate:dispatch?.dueDate??profile?.dueDate??(state==='assigned'?'2026-12-22':'2026-12-24'),
            events:route.map((status,n)=>({number:n+1,status,actor:'DEMO operator',note:marker,at:when(7+n)}))};
        }
      }
    }
    const job={id:id('job'),name:tag+' workshop job',createdAt:when(2),updatedAt:when(10),revisions:[revision]};
    await validateJobBackup(JSON.parse(await exportJobBackup(job)));
    put('jobs/'+job.id+'.json',job);
    if(fleet&&revision.quotes?.[0].lifecycle?.status==='accepted')fleetJobs.push(job);
    if(commercial||business)salesJobs.push(job);
    const quote=revision.quotes?.[0];
    const link={customer:customer.id,project:id('project'),job:job.id,quote:quote?.id??null,state};
    if(business)link.enquiry=customer.updatedAt;
    links.push(link);
    if(profile)accounts[profile.account].projects.push({...link,name:project.name,at:when(1),units,
      decision:quote?(quote.lifecycle?.status??'draft'):null,cents:quote?.costing.totalCents??null});
  }
  const plan=fleet?buildFleet(fleetJobs):null;
  const flexible=scenario==='optimize',optimize=flexible||scenario==='fill';
  const recovery=business||optimize||scenario==='recovery'?recoveryPlan(plan,fleetJobs):null;
  const optimized=optimize?optimizeProduction(plan.snapshot,recovery,{flexible}):null;
  if(plan)put('workshop-schedule.json',optimized?.schedule??recovery?.schedule??plan.schedule);
  const production=business?{...plan.snapshot,rows:recovery.report.rows.map(r=>({...r,
    segments:[...r.kept,...r.rebooked],remainingMinutes:r.unfilled}))}:plan?.snapshot;
  const lifecycle=business||scenario==='lifecycle'?simulateLifecycle(production,fleetJobs):null;
  if(lifecycle){
    for(const job of fleetJobs){
      await validateJobBackup(JSON.parse(await exportJobBackup(job)));
      links.find(l=>l.job===job.id).state=job.revisions.at(-1).fulfilment.status;
      put('jobs/'+job.id+'.json',job);
    }
  }
  const sales=business||commercial?commercialSnapshot(salesJobs,business?'2027-01-12':day):null;
  if(sales)put('sales-orders.json',{version:1,orders:sales.orders,checksum:hash(JSON.stringify(sales.orders))});
  const manifest={format:'terratec-synthetic',version:1,synthetic:true,seed,day,count,links,
    ...(['margins','pricing','comparison','stress'].includes(scenario)?{margins:marginsDemo(plan,fleetJobs)}:{}),
    ...(scenario==='delivery'?{delivery:deliveryDemo(plan,fleetJobs)}:{}),
    ...(scenario==='inventory'?{inventory:inventoryDemo(plan,fleetJobs,seed)}:{}),
    ...(scenario==='maintenance'?{maintenance:maintenanceDemo(plan,seed)}:{}),
    ...(scenario==='nesting'?{nesting:{standard:workshopNesting(fleetJobs),
      locked:workshopNesting(fleetJobs,{grain:true}),names:Object.fromEntries(fleetJobs.map(j=>[j.id,j.name]))}}:{}),
    ...(optimized?{optimization:{flexible,rows:optimized.rows,sites:optimized.sites,totals:optimized.totals,
      fixed:flexible?optimizeProduction(plan.snapshot,recovery).totals:optimized.totals}}:{}),
    ...(business?{business:businessReport(salesJobs,links,recovery.report,lifecycle,sales)}:{}),
    ...(recovery?{recovery:recovery.report}:{}),
    ...(sales?{commercial:sales.snapshot}:{}),
    ...(lifecycle?{lifecycle}:{}),
    ...(plan?{scenario,fleet:plan.snapshot}:{}),
    ...(accounts.length?{scenario,portfolios:portfolioSummary(accounts)}:{}),
    files:Object.fromEntries([...files].map(([path,bytes])=>[path,hash(bytes)]))};
  return {files,manifest};
}

// No caller-supplied output path. Never populate or reuse a live data directory.
export async function createSandbox(config){
  const {files,manifest}=await generateDemo(config);
  const parent=await realpath(tmpdir());
  const live=[fileURLToPath(new URL('../data/',import.meta.url)),process.env.TERRATEC_DATA_DIR].filter(Boolean);
  for(const path of live){
    const base=await realpath(resolve(path)).catch(e=>{if(e.code==='ENOENT')return resolve(path);throw e;});
    const rel=relative(base,parent);
    if(rel!=='..'&&!rel.startsWith('..'+sep))throw Error('Temporary storage overlaps the data directory');
  }
  const root=await mkdtemp(join(parent,'terratec-synthetic-'));
  const dataDir=join(root,'data');
  try{
    for(const dir of ['projects','customers','jobs'])await mkdir(join(dataDir,dir),{recursive:true});
    for(const [name,bytes] of files)await writeFile(join(dataDir,name),bytes,{flag:'wx'});
    const result=await checkStorage(dataDir);
    if(result.status!=='ok')throw Error('Demo storage validation failed');
    await writeFile(join(root,'synthetic.json'),text(manifest),{flag:'wx'});
    return {root,dataDir,manifest,counts:result.counts};
  }catch(e){await rm(root,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {root,counts,manifest}=await createSandbox(options(process.argv.slice(2)));
  console.log(JSON.stringify({synthetic:true,root,counts,seed:manifest.seed,day:manifest.day}));
}
