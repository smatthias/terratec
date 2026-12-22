import assert from 'node:assert/strict';

const fields={
  platform:'Platform',interchange:'Interchange format and reader',controller:'Controller',
  machine:'Physical machine model or asset ID',billing:'Billing',assistedDesign:'Assisted design',
  physics:'Physics fixture',compatibility:'Oldest supported source',pilotOwner:'Workshop pilot owner'
};
const names=['Release scope','Workspace and furniture','Solver and geometry','Building quantities',
  'DXF and LibreCAD','GRBL software output','Resource scheduling','Stripe sandbox','OpenAI design',
  'Water storage receiver','Physics CLI','Data compatibility','Ubuntu and Node','Runtime recovery',
  'Physical CNC trial','Workshop pilot','Integrated regression','Release and publication'];
const work={
  R01:['Scope reviewed with Genmitsu 4040-PRO and named pilot owner','Review the release scope'],
  R02:['Added after baseline acceptance · parametric cabinet generator, fittings and cost preview',''],
  R03:['Editable wall angles, equal lengths and grouped corner edits',''],
  R07:['Resource load, dependencies, sheet shortages and delivery forecasts',''],
  R08:['Draft recovery and replay · 69a74e1','Record a sandbox run with customer and tax mappings'],
  R09:['Parametric proposals, cabinet layout comparison and panel estimates','Retain a real model run and reviewed editor receipt'],
  R15:['4040-PRO CAM simulation, 24 NC variants and interruption checks','Obtain an authorized operator trial and record the result'],
  R16:['Workshop forecasts, profitability, lot traceability, defect and rework checks','Run a representative workshop order with pilot users'],
  R17:['Workshop integration test, executive dashboard and backup replay','Run all suites on one fixed revision'],
  R18:['','Review release evidence and obtain publication approval']
};
const releaseIds=['R08','R09','R15','R16','R17','R18'];
const requires={R15:['R06'],R16:['R04','R05','R06','R07','R08','R14','R15'],
  R17:names.slice(1,16).map((_,i)=>'R'+String(i+2).padStart(2,'0')),R18:['R01','R17']};
export function dashboard(plan,scope){
  assert.deepEqual(Object.keys(scope).sort(),Object.keys(fields).sort(),'Unexpected R01 decision fields');
  const decisions=Object.entries(fields).map(([key,label])=>{
    const value=scope[key];
    assert.ok(value===null||typeof value==='string'&&value.length<=160&&value.trim()===value&&
      value&&!/[\x00-\x1f]/.test(value)&&!/^(pending|unknown|tbd|none|n\/a|undecided)$/i.test(value),
      'Use null for an unresolved '+label);
    return {key,label,value};
  });
  const pending=decisions.filter(d=>d.value===null).map(d=>d.label);
  const accepted=new Set(plan.packages.filter(row=>row.status==='accepted').map(row=>row.id));
  assert.ok(!accepted.has('R01')||!pending.length,'R01 accepted with unresolved choices');
  const stages=plan.packages.map(({id,status},index)=>{
    const [engineering='',next='']=work[id]??[];
    const waiting=(requires[id]??[]).filter(key=>!accepted.has(key));
    assert.ok(!accepted.has(id)||!waiting.length,id+' accepted before prerequisites');
    return {id,status,name:names[index],engineering,waiting,
      next:accepted.has(id)?'':id==='R01'&&pending.length?pending.join(' · '):next};
  });
  const done=releaseIds.filter(id=>accepted.has(id)).length;
  const milestone={name:'Release',ids:[...releaseIds],accepted:done,total:releaseIds.length,
    percent:Number((100*done/releaseIds.length).toFixed(1))};
  return {milestone,accepted:plan.accepted,total:plan.total,acceptancePercent:plan.acceptancePercent,
    stages,decisions,pending};
}
const icons={accepted:'🟩','in-progress':'🟨',open:'⬜'};
export function milestoneLabel({name,accepted,total,percent}){
  return name+' milestone · '+accepted+'/'+total+' accepted ('+percent+'%)';
}
export function board(data){
  return [data.accepted+'/'+data.total+' accepted ('+data.acceptancePercent+'%)',
    data.stages.map(row=>icons[row.status]).join(''),
    '🟩 Accepted   🟨 In progress   ⬜ Open   🔧 Engineering work recorded',
    milestoneLabel(data.milestone)+' · '+data.milestone.ids.join(', '),
    ...data.stages.map(r=>[icons[r.status],r.id,r.name,
      r.engineering?'🔧 '+r.engineering:'',r.waiting.length?'Waiting for '+r.waiting.join(', '):'',r.next]
      .filter(Boolean).join('  ')),
    'R01 decisions recorded '+(data.decisions.length-data.pending.length)+'/'+data.decisions.length
  ].join('\n');
}
const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function html(data){
  const {stages,decisions,pending,accepted,total,acceptancePercent}=data;
  const count=stages.filter(r=>r.engineering&&r.status!=='accepted').length;
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Release acceptance</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f5f8;color:#182f42;font:15px/1.45 system-ui}
main{max-width:1120px;margin:auto;padding:28px 4%}header{background:#102e41;color:white;border-radius:20px;padding:26px}
h1{font-size:clamp(25px,4vw,40px);margin:8px 0}h2{font-size:20px;margin:24px 0 12px}
small{font-size:12px;letter-spacing:1.5px;font-weight:700;color:#77e1c4}
nav,section,aside{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}
nav{grid-template-columns:repeat(18,1fr);gap:4px;margin:20px 0 10px}
a{background:#375267;color:white;text-decoration:none;text-align:center;padding:9px 0;border-radius:5px;font:bold 13px monospace}
a.accepted{background:#77e1c4;color:#103544}a.in-progress{background:#ffd082;color:#43331d}
article,aside div{border-radius:12px;padding:16px;background:white;overflow-wrap:anywhere}
article{border-top:4px solid #aebcc7}article.accepted{border-color:#23977c}article.in-progress{border-color:#eca63b}
article:target{outline:3px solid #427cd7}article b{display:block;margin:6px 0}em{font:600 12px system-ui;text-transform:uppercase;letter-spacing:.6px}
p{margin:6px 0;color:#455e71}.work{color:#265bae;font-weight:600}.pending{color:#904900}
button{border:1px solid #c1ced7;border-radius:30px;background:white;color:#243f52;padding:9px 14px;cursor:pointer;margin:0 4px 12px 0}
button[aria-pressed=true]{background:#163c51;color:white}
@media(max-width:730px){nav{grid-template-columns:repeat(9,1fr)}section,aside{grid-template-columns:1fr}header{padding:18px}}
@media print{button{display:none}article[hidden]{display:block}article,aside div{break-inside:avoid}}
</style>
<main><header><small>TERRATEC &nbsp; / &nbsp; V1 RELEASE</small>
<h1>${accepted} of ${total} stages accepted</h1>
${acceptancePercent}% accepted · ${total-accepted} remaining · ${count} unfinished stages with engineering updates
<nav aria-label="Jump to stage">${stages.map(r=>`<a href="#${r.id}" class="${r.status}" aria-label="${r.id} ${r.status}">${r.id.slice(1)}</a>`).join('')}</nav>
Mint · Accepted &nbsp; Amber · In progress &nbsp; Slate · Open</header>
<h2>Acceptance and engineering work</h2>
<button aria-pressed="true" data-filter="all">All stages</button>
<button aria-pressed="false" data-filter="release">${milestoneLabel(data.milestone)}</button>
<button aria-pressed="false" data-filter="remaining">Remaining</button>
<button aria-pressed="false" data-filter="engineering">Engineering updates</button>
<section>${stages.map(r=>`<article id="${r.id}" class="${r.status}">
<em>${r.id} · ${r.status.replace('-',' ')}</em><b>${escape(r.name)}</b>
${r.engineering?`<p class="work">${escape(r.engineering)}</p>`:''}
${r.waiting.length?`<p>Waiting for ${r.waiting.join(', ')}</p>`:''}
${r.next?`<p>${escape(r.next)}</p>`:''}</article>`).join('')}</section>
<h2>R01 · ${decisions.length-pending.length} of ${decisions.length} scope decisions recorded</h2>
<aside>${decisions.map(d=>`<div><b>${d.label}</b><p class="${d.value?'':'pending'}">${escape(d.value??'Decision pending')}</p></div>`).join('')}</aside>
<p>Scope decisions and engineering updates do not grant acceptance. Regenerate this snapshot from the current checklist after each batch.</p></main>
<script>
const releaseIds=${JSON.stringify(data.milestone.ids)};
function select(filter){
  for(const button of document.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
  for(const card of document.querySelectorAll('article'))card.hidden=filter==='release'?!releaseIds.includes(card.id):filter==='remaining'?card.classList.contains('accepted'):filter==='engineering'?!card.querySelector('.work'):false;
}
for(const button of document.querySelectorAll('button'))button.onclick=()=>select(button.dataset.filter);
for(const link of document.querySelectorAll('nav a'))link.onclick=()=>select('all');
</script></html>`;
}
