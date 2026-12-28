import {appendVersion,createTimeline,validateTimeline,headState,deepEqual} from '../shared/timeline.mjs';
import {validateProject} from '../shared/project.mjs';
import {validateCustomer} from '../shared/customers.mjs';

const profiles=[
  ['Residential','Apartment','oak',['Hall storage','Bedroom wardrobe','Living room shelves'],'reviewed'],
  ['Commercial','Studio','birch',['Reception','Archive wall','Meeting room'],'assigned'],
  ['Residential','Townhouse','white',['Pantry','Utility storage','Home office'],'blocked'],
  ['Commercial','Retail','oak',['Window display','Stockroom','Checkout counter'],'in-production']
];

export function portfolioCase(index,number){
  const account=Math.floor(index/3),visit=index%3;
  const [segment,type,material,rooms,finalState]=profiles[account%profiles.length];
  const commercial=segment==='Commercial';
  const state=['completed',account%3===0?'cancelled':'completed',finalState][visit];
  const month=(commercial?[2,8,23]:[0,12,23])[visit];
  const start=Date.UTC(2025,month,8+number('day',8),9);
  return {account,visit,segment,type,material,room:rooms[visit],state,
    units:(commercial?3:1)+number('units',2),
    when:minute=>new Date(start+minute*60000).toISOString(),
    dueDate:visit===2?(state==='assigned'?'2026-12-22':'2026-12-24'):new Date(start+7*86400000).toISOString().slice(0,10)};
}

export function portfolioCustomer(profile,id){
  const {account,segment,type,material,when}=profile;
  const name='DEMO '+type+' '+String(account+1).padStart(2,'0');
  return {id,version:1,updatedAt:when(-4*1440),...validateCustomer({
    name,email:'account-'+(account+1)+'@example.invalid',
    notes:'SYNTHETIC · '+segment+' · '+material+' · '+(segment==='Commercial'?'Multi-unit fit-outs':'Room-by-room upgrades')})};
}

export function designHistory(base,project,when){
  const draft=validateProject({...base,room:{...base.room,furniture:project.room.furniture.length?
    project.room.furniture.map(item=>({...item,shelves:0})):
    [{id:'demo-trial',type:'cabinet',name:'DEMO trial',width:.8,height:1.6,depth:.5,x:0,z:0,rotation:0,thickness:.018,shelves:1}]}});
  const first=createTimeline(base,{at:when(-2880),label:'Room survey'});
  const layout=appendVersion(first,base,draft,{at:when(-1440),label:'Initial layout'});
  const history=appendVersion(layout,draft,project,{at:when(1),label:project.room.furniture.length?'Shelf specification':'Layout withdrawn'});
  validateTimeline(history,validateProject);
  if(history.entries.length!==3||!deepEqual(headState(history),project))throw Error('Synthetic history mismatch');
  return history;
}

export function portfolioSummary(accounts){
  return accounts.map(({customer,segment,material,projects})=>{
    const quotes=projects.filter(p=>p.quote);
    const accepted=quotes.filter(p=>p.decision==='accepted');
    return {id:customer.id,name:customer.name,segment,material,projects,quotes:quotes.length,
      accepted:accepted.length,acceptedCents:accepted.reduce((total,p)=>total+p.cents,0)};
  });
}

const euro=new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'});
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function portfolioPage({portfolios,seed,count}){
  const total=key=>portfolios.reduce((sum,p)=>sum+p[key],0);
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Synthetic portfolios</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5ef;color:#14373c;font:16px/1.5 system-ui}
main{width:min(1040px,94%);margin:32px auto}header,details{border-radius:16px;padding:clamp(16px,3vw,32px)}
header{background:#103b40;color:white}header small{color:#ffd579;font-weight:700;letter-spacing:.08em}
a{color:#a7f5de}h1{font-size:clamp(26px,5vw,44px);margin:12px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:15px}
strong{font-size:24px;display:block;font-variant-numeric:tabular-nums}
details{margin:16px 0;background:white;border:1px solid #d6e0db}
summary{cursor:pointer;font-size:18px;font-weight:700}summary span{color:#337465;font-size:15px}
article{border-top:1px solid #e1e9e5;padding:12px 0;align-items:center}
em{font-style:normal;color:#43666a;font-size:14px;display:block}
small{overflow-wrap:anywhere}progress{width:100%;accent-color:#147461}
</style><main><header><small>SYNTHETIC DEMO · INITIAL SNAPSHOT · ${escape(seed)}</small>
<h1>Customer portfolios</h1>
<div class="grid"><div>Customers<strong>${portfolios.length}</strong></div><div>Projects<strong>${count}</strong></div>
<div>Quotes accepted<strong>${total('accepted')} / ${total('quotes')}</strong></div>
<div>Accepted quote value<strong>${euro.format(total('acceptedCents')/100)}</strong></div></div>
<p>Quote values exclude tax. No orders or payments are recorded in this sample.</p>
<a href="/">Open TerraTec workspace</a></header>
<p>Choose a customer to inspect their projects. In Saved projects, open a matching name and select History for the three design versions. This snapshot stays fixed when you edit the workspace.</p>
${portfolios.map((p,i)=>`<details${i===0?' open':''}><summary>${escape(p.name)} · <span>${escape(p.segment)} · ${escape(p.material)}</span></summary>
<p>${p.accepted} of ${p.quotes} quotes accepted · ${euro.format(p.acceptedCents/100)}</p>
${p.quotes?`<progress value="${p.accepted}" max="${p.quotes}" aria-label="Accepted quotes"></progress>`:''}
${p.projects.map(j=>`<article class="grid"><div><b>${escape(j.name)}</b><em>${j.at.slice(0,10)}</em></div>
<div>${j.units} cabinets<em>${escape(j.state)}</em></div>
<div>${j.cents===null?'No quote':euro.format(j.cents/100)}<em>${escape(j.decision??'Awaiting layout')}</em></div></article>`).join('')}
</details>`).join('')}</main></html>`;
}
