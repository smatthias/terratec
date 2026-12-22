export const stations=['Stock','Drill','Router','Finish','Dispatch'];
export const columns=12,rows=8;
export function defaultWorkshop(){
  return {positions:[13,21,75,31,82],blocked:[],metres:1,speed:30,setup:2,seconds:10,
    finish:3,capacity:[1,1,1],shift:480};
}
function valid(cell){return Number.isInteger(cell)&&cell>=0&&cell<columns*rows;}
function validate(s){
  if(!Array.isArray(s.positions)||s.positions.length!==5||!Array.isArray(s.blocked))
    throw Error('Expected five stations and a list of obstacles');
  const cells=[...s.positions,...s.blocked];
  if(!cells.every(valid)||new Set(cells).size!==cells.length)throw Error('Use separate cells inside the workshop');
  for(const [key,min,max] of [['speed',.1,500],['metres',.1,10],['setup',0,600],['seconds',0,600],['finish',0,600],['shift',1,1440]])
    if(!Number.isFinite(s[key])||s[key]<min||s[key]>max)throw Error('Check '+key+' ('+min+'–'+max+')');
  if(!Array.isArray(s.capacity)||s.capacity.length!==3||!s.capacity.every(n=>Number.isInteger(n)&&n>=1&&n<=4))
    throw Error('Choose 1–4 machines per station');
}

// Four-way breadth-first search. Only the two endpoints can be occupied.
export function aisle(s,a,b){
  const start=s.positions[a],end=s.positions[b];
  const seen=new Set([...s.positions,...s.blocked]),queue=[[start]];
  for(let i=0;i<queue.length;i++){
    const path=queue[i],c=path.at(-1);
    for(const n of [c-1,c+1,c-columns,c+columns]){
      if(!valid(n)||Math.abs(c-n)===1&&Math.floor(c/columns)!==Math.floor(n/columns))continue;
      if(n===end)return [...path,n];
      if(!seen.has(n)){seen.add(n);queue.push([...path,n]);}
    }
  }
  return null;
}
function loads(plan){
  if(plan?.blocked||!plan?.sequence?.length)throw Error('Plan a complete cabinet first');
  const groups=new Map();
  for(const op of plan.sequence){
    const job=groups.get(op.source)??{source:op.source,holes:0,panels:0,profile:0};
    if(op.stage==='Profile'){
      if(!Number.isFinite(op.minutes)||op.minutes<=0)throw Error('Invalid profile time');
      job.profile+=op.minutes;job.panels++;
    }else if(['Drill A','Drill B'].includes(op.stage)){
      for(const d of op.drills){
        if(!Number.isSafeInteger(d.count)||d.count<1)throw Error('Invalid hole count');
        job.holes+=d.count;
      }
    }else throw Error('Unknown operation');
    groups.set(op.source,job);
  }
  const jobs=[...groups.values()];
  if(jobs.some(j=>!j.panels))throw Error('Missing profile operations');
  return jobs;
}
function schedule(jobs,s){
  const lanes=s.capacity.map(n=>Array(n).fill(0));
  const stats=s.capacity.map((capacity,i)=>({name:stations[i+1],capacity,busy:0,wait:0}));
  const routes=new Map();
  let distance=0;
  const batches=jobs.map(j=>({...j,time:0,location:0,events:[]}));
  function move(job,to){
    const from=job.location,key=from+'-'+to;
    if(!routes.has(key)){
      const path=aisle(s,from,to);
      if(!path)throw Error('No aisle from '+stations[from]+' to '+stations[to]);
      routes.set(key,path);
    }
    const path=routes.get(key),metres=(path.length-1)*s.metres;
    const end=job.time+metres/s.speed;
    job.events.push({kind:'Move',from,to,start:job.time,end,path,metres});
    job.time=end;job.location=to;distance+=metres;
  }
  // Each station serves the earliest arrivals first, preserving original order on ties.
  for(let k=1;k<=3;k++){
    const arrivals=batches.filter(j=>k!==1||j.holes);
    for(const job of arrivals)move(job,k);
    arrivals.sort((a,b)=>a.time-b.time);
    const free=lanes[k-1],stat=stats[k-1];
    for(const job of arrivals){
      const lane=free.indexOf(Math.min(...free)),start=Math.max(job.time,free[lane]);
      const duration=k===1?s.setup+job.holes*s.seconds/60:k===2?s.setup+job.profile:job.panels*s.finish;
      if(start>job.time)job.events.push({kind:'Queue',station:k,start:job.time,end:start});
      stat.wait+=start-job.time;stat.busy+=duration;
      job.time=free[lane]=start+duration;
      job.events.push({kind:stations[k],station:k,lane:lane+1,start,end:job.time});
    }
  }
  for(const job of batches)move(job,4);
  const minutes=Math.max(...batches.map(j=>j.time));
  for(const stat of stats)stat.utilisation=100*stat.busy/(stat.capacity*minutes);
  const busiest=stats.reduce((a,b)=>a.utilisation>=b.utilisation?a:b);
  return {batches,stats,distance,minutes,busiest:busiest.name,shifts:Math.ceil(minutes/s.shift)};
}
export function simulateWorkshop(plan,s){
  validate(s);
  return schedule(loads(plan),s);
}
export function alternatives(plan,s){
  validate(s);
  const jobs=loads(plan),base=schedule(jobs,s);
  const options=[];
  function compare(settings,label){
    const r=schedule(jobs,settings);
    options.push({label,settings,minutes:r.minutes,distance:r.distance,saved:base.minutes-r.minutes});
  }
  for(let i=0;i<3;i++)if(s.capacity[i]<4){
    const capacity=s.capacity.slice();capacity[i]++;
    compare({...s,capacity},'Add one unit at '+stations[i+1]);
  }
  for(let i=1;i<=2;i++)for(let j=i+1;j<=3;j++){
    const positions=s.positions.slice();
    [positions[i],positions[j]]=[positions[j],positions[i]];
    try{compare({...s,positions},'Swap '+stations[i]+' and '+stations[j]);}
    catch(e){if(!e.message.startsWith('No aisle'))throw e;}
  }
  return options.sort((a,b)=>a.minutes-b.minutes||a.distance-b.distance);
}
export function positionAt(job,time){
  const event=job.events.find(e=>e.end>time);
  const point=c=>[c%columns+.5,Math.floor(c/columns)+.5];
  if(!event)return {kind:'Delivered',xy:point(job.events.at(-1).path.at(-1))};
  if(!event.path){
    const last=job.events.slice(0,job.events.indexOf(event)).filter(e=>e.path).at(-1);
    return {kind:event.kind,xy:point(last.path.at(-1))};
  }
  const t=(event.path.length-1)*(time-event.start)/(event.end-event.start);
  const i=Math.min(event.path.length-2,Math.max(0,Math.floor(t)));
  const a=point(event.path[i]),b=point(event.path[i+1]);
  return {kind:'To '+stations[event.to],xy:a.map((x,k)=>x+(b[k]-x)*(t-i))};
}
