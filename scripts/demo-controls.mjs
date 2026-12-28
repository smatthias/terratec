import {generateDemo} from './demo-seed.mjs';
import {buildFleet} from './demo-fleet.mjs';
import {recoveryPlan} from './demo-recovery.mjs';
import {simulateLifecycle,lifecycleAt} from './demo-lifecycle.mjs';
import {commercialSnapshot} from './demo-commercial.mjs';

// Precompute bounded alternatives once. The browser never writes to the job store.
export async function controlPlans({seed,count}){
  const source=await generateDemo({scenario:'business',seed,count:50});
  const loads=[...new Set([count,12,25,50])].sort((a,b)=>a-b);
  const plans={};
  for(const size of loads){
    const jobs=source.manifest.links.slice(0,size).map(l=>{
      const job=JSON.parse(source.files.get('jobs/'+l.job+'.json'));
      const rev=job.revisions[0];
      if(rev.quotes[0].lifecycle.status==='accepted'){
        rev.fulfilment.status='assigned';
        rev.fulfilment.events=rev.fulfilment.events.slice(0,1);
        delete rev.quality;
      }
      return job;
    });
    const fleet=buildFleet(jobs.filter(j=>j.revisions[0].fulfilment?.status==='assigned'));
    for(const mode of ['none','machine','mixed']){
      for(const minutes of mode==='none'?[180]:[60,180,360]){
        const copies=structuredClone(jobs);
        const {report}=recoveryPlan(fleet,copies,{mode,minutes});
        const rows=report.rows.map(r=>({...r,segments:[...r.kept,...r.rebooked],remainingMinutes:r.unfilled}));
        const plan=simulateLifecycle({...fleet.snapshot,rows},copies);
        const {orders,snapshot}=commercialSnapshot(copies,'2027-01-12');
        const accounts=orders.map((order,i)=>({
          gross:order.total,profit:snapshot.items[i].profit??0,
          settled:order.payments[1]?Date.parse(order.payments[1].at)/60000:null,
          passed:plan.lines.find(l=>l.id===order.jobId).passed
        }));
        plans[[size,mode,minutes]]={...plan,accounts,totals:report.totals};
      }
    }
  }
  return {count,loads,plans,close:Date.parse('2027-01-12T23:59Z')/60000};
}

export function projectCash(accounts,at,deposit,delay){
  let received=0,outstanding=0,profit=0;
  for(const a of accounts){
    const paid=a.settled!==null&&at>=a.settled+delay*1440?a.gross:Math.round(a.gross*deposit/100);
    received+=paid;
    outstanding+=a.gross-paid;
    if(at>=a.passed)profit+=a.profit;
  }
  return {received,outstanding,profit};
}

function mount(data){
  const el=id=>document.getElementById(id);
  const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
  const slider=el('time');
  let timer=null,plan;
  function pause(){
    clearInterval(timer);timer=null;el('play').textContent='Play';
  }
  function draw(t){
    const at=Math.max(plan.start,Math.min(t,data.close));
    if(at===data.close)pause();
    slider.value=at;
    const {totals,rows}=lifecycleAt(plan,Math.min(at,plan.end));
    const cash=projectCash(plan.accounts,at,+el('deposit').value,+el('delay').value);
    el('clock').textContent=new Date(at*60000).toISOString().slice(0,16).replace('T',' ')+' UTC';
    el('orders').textContent=rows.length;
    for(const key of ['delivered','late','backlog','repaired','sheets'])el(key).textContent=totals[key];
    for(const [key,n] of Object.entries(cash))el(key).textContent=money(n);
    el('progress').max=rows.length;el('progress').value=totals.delivered;
    el('busy').textContent=rows.filter(r=>r.state==='Machining').length;
    el('recovery').textContent=plan.totals.recovered+' / '+plan.totals.lost+' min';
  }
  function select(){
    pause();
    const mode=el('mode').value;
    el('minutes').disabled=mode==='none';
    plan=data.plans[[el('load').value,mode,mode==='none'?180:el('minutes').value]];
    slider.min=plan.start;slider.max=data.close;
    draw(plan.start);
  }
  for(const id of ['mode','minutes','load'])el(id).onchange=select;
  for(const id of ['deposit','delay'])el(id).onchange=()=>draw(+slider.value);
  slider.oninput=()=>{pause();draw(+slider.value);};
  el('reset').onclick=()=>{el('settings').reset();el('speed').value='60';select();};
  el('restart').onclick=()=>{pause();draw(plan.start);};
  el('production').onclick=()=>{pause();draw(plan.end);};
  el('finish').onclick=()=>draw(data.close);
  el('play').onclick=()=>{
    if(timer!==null)return pause();
    if(+slider.value===data.close)draw(plan.start);
    el('play').textContent='Pause';
    timer=setInterval(()=>draw(+slider.value+Number(el('speed').value)),250);
  };
  select();
}

export function controlsPage(data){
  const select=(label,id,values,selected,suffix='')=>`<label>${label}<select id="${id}">${values.map(v=>
    '<option value="'+v+'"'+(v===selected?' selected':'')+'>'+v+suffix+'</option>').join('')}</select></label>`;
  const metrics={orders:'Orders',busy:'Machining',sheets:'Sheets used',repaired:'Repairs',delivered:'Delivered',
    late:'Delivered late',backlog:'Awaiting capacity',received:'Cash collected',outstanding:'Balance due',profit:'Completed profit'};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Scenario controls</title><style>
*{box-sizing:border-box}body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}
main{width:min(1120px,94%);margin:24px auto}header,section,article{background:white;border-radius:12px;padding:16px}
header{background:#103b43;color:white}a{color:#aff7dc}h1{margin:8px 0}
form,.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));gap:10px;margin:16px 0}
nav{display:flex;flex-wrap:wrap;gap:8px;align-items:end}select,button{display:block;font:inherit;padding:8px;border-radius:7px;cursor:pointer}
select{background:white;width:100%;border:1px solid #799395;color:inherit}button{background:#116961;color:white;border:1px solid #116961}
input,progress{width:100%;accent-color:#147365;margin:12px 0}b,output{display:block;font-size:1.35rem;font-weight:bold;font-variant-numeric:tabular-nums}
</style><main><header>SYNTHETIC DEMO · <a href="/business.html">Original business cases</a>
<h1>Scenario controls</h1>Changes stay in this page. Demand and outage changes restart the clock.</header>
<form id="settings">${select('Enquiries','load',data.loads,data.count)}
<label>Disruption<select id="mode"><option value="mixed">Mixed incidents</option><option value="machine">Machine failures</option><option value="none">No extra outages</option></select></label>
${select('Outage duration','minutes',[60,180,360],180,' min')}${select('Deposit','deposit',[10,30,50,75],30,'%')}
${select('Collection delay','delay',[0,7,14,30],0,' days')}</form>
<section><output id="clock"></output><input type="range" id="time" aria-label="Simulation minute">
<nav><button id="play">Play</button><button id="restart">Rewind</button><button id="production">End production</button>
<button id="finish">Financial close</button><button id="reset">Reset all</button>
<label>Playback speed<select id="speed"><option value="15">1 h/s</option><option selected value="60">4 h/s</option><option value="360">1 day/s</option></select></label></nav>
<p>Full schedule · recovered / interrupted <strong id="recovery"></strong></p>
<progress id="progress" aria-label="Delivered orders"></progress></section>
<div class="metrics">${Object.entries(metrics).map(([id,label])=>'<article>'+label+'<b id="'+id+'"></b></article>').join('')}</div>
<p>Existing fleet closures still apply. Deposits precede production. Delay moves scheduled balance payments only.
The simulation closes on 12 January 2027. Completed profit excludes tax and unfinished orders.</p>
</main><script>${lifecycleAt.toString()}
${projectCash.toString()}
${mount.toString()}
mount(${JSON.stringify(data).replaceAll('<','\\u003c')});</script></html>`;
}
