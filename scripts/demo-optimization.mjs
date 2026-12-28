const time=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
const describe=slots=>slots.map(s=>`<li>${s.date} · ${time(s.startMinute)}–${time(s.endMinute)} · ${s.machineId} / ${s.operatorId}</li>`).join('')||'<li>No booking</li>';

export function optimizationPage({flexible,rows,sites,totals:t,fixed}){
  const cards=[['After recovery',t.before,t.remaining+t.minutes],...(flexible?[['Fill gaps only',fixed.after,fixed.remaining]]:[]),
    ['Optimized workspace',t.after,t.remaining]];
  const affected=rows.filter(j=>j.remainingMinutes!==j.unfilled||j.moved);
  const displaced=rows.filter(j=>j.remainingMinutes>j.unfilled);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TerraTec · Production optimizer</title><style>
body{background:#edf3f1;color:#12383b;font:16px/1.5 system-ui;margin:0}main{width:min(1120px,94%);margin:24px auto}
header,article,details{background:white;border-radius:12px;padding:16px}header{background:#103b43;color:white}
nav,summary{display:flex;gap:12px;flex-wrap:wrap}a{color:#aff7dc}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:10px;margin:16px 0}
b{display:block;font-size:1.4rem}details{margin:10px 0}summary{cursor:pointer;justify-content:space-between;font-weight:bold}
.risk{border-left:5px solid #bd501e}progress{width:100%;accent-color:#147365}#risk:checked~details:not(.risk){display:none}
</style><main><header>SYNTHETIC DEMO · UTC<h1>Production optimizer</h1>
<nav><a href="/fleet.html">Original fleet</a><a href="/recovery.html">Before optimization</a><a href="/">Optimized workspace</a></nav></header>
<section>${cards.map(([name,n,left])=>`<article>${name}<b>${n} / ${rows.length} fully booked</b>
<progress aria-label="${name}" max="${rows.length}" value="${n}"></progress>${left} min unfilled</article>`).join('')}</section>
<p>${flexible?'The optimized schedule keeps fully booked jobs intact and may move incomplete work between qualified pairs within each workshop.':'Fill gaps only preserves every existing reservation.'}
Bookings assume known outages and immediate handovers. Delivery and inspection are outside this comparison.</p>
<h2>Booking changes</h2><p>${t.minutes} additional minutes booked · ${t.after-t.before} more jobs fully scheduled</p>
<input id="risk" type="checkbox" ${displaced.length?'':'disabled'}> <label for="risk">Only jobs losing time (${displaced.length})</label>
${affected.map(j=>`<details class="${j.remainingMinutes>j.unfilled?'risk':'normal'}"><summary><span>${j.name} · ${j.site}</span>
<span>${j.unfilled} → ${j.remainingMinutes} min unfilled</span></summary>
<p>Due ${j.dueDate} · ${sites.find(s=>s.site===j.site).strategy}</p>
<section><div>Before<ul>${describe([...j.kept,...j.rebooked])}</ul></div><div>After<ul>${describe(j.segments)}</ul></div></section></details>`).join('')||'<p>No changes possible within the available capacity.</p>'}
</main></html>`;
}
