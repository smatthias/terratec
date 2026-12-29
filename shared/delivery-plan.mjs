// Synthetic flat-pack loads use source sheet counts, not measured cargo volume.
// One vehicle per workshop; one 09:00 UTC departure and four-hour trip per day.
export function deliveryPlan(lines,{capacity=8,start,days=7}={}){
  if(!Number.isInteger(capacity)||capacity<1||!Number.isInteger(days)||days<1||days>31||
    !Number.isInteger(start)||start%1440)throw Error('Invalid delivery settings');
  const ids=new Set();
  for(const l of lines){
    if(!l.id||ids.has(l.id)||typeof l.site!=='string'||!l.site||!Number.isInteger(l.due)||
      !Array.isArray(l.sheets)||!l.sheets.length||
      (l.passed!==undefined&&!Number.isInteger(l.passed)))throw Error('Invalid delivery job');
    ids.add(l.id);
  }
  const rows=lines.map(l=>({id:l.id,name:l.name,site:l.site,due:l.due,ready:l.passed??null,
    load:l.sheets.length,departure:null,arrival:null,
    reason:l.passed===undefined?'Awaiting production and inspection':l.sheets.length>capacity?'Exceeds vehicle capacity':'No departure in horizon'}));
  const trips=[];
  for(let day=0;day<days;day++){
    const departure=start+day*1440+540;
    for(const site of [...new Set(rows.map(r=>r.site))].sort()){
      let available=capacity;
      const selected=[];
      for(const row of rows.filter(r=>r.site===site&&r.ready!==null&&r.ready<=departure&&r.departure===null)
        .sort((a,b)=>a.due-b.due||a.id.localeCompare(b.id))){
        if(row.load>available)continue;
        available-=row.load;
        row.departure=departure;row.arrival=departure+240;row.reason=row.arrival>=row.due?'Late':'On time';
        selected.push(row.id);
      }
      if(selected.length)trips.push({site,departure,arrival:departure+240,load:capacity-available,capacity,jobs:selected,cents:12000});
    }
  }
  return {rows,trips,totals:{jobs:rows.length,scheduled:rows.filter(r=>r.arrival!==null).length,
    late:rows.filter(r=>r.reason==='Late').length,unassigned:rows.filter(r=>r.arrival===null).length,
    trips:trips.length,cents:trips.reduce((n,t)=>n+t.cents,0),
    load:trips.reduce((n,t)=>n+t.load,0),capacity:trips.length*capacity}};
}
