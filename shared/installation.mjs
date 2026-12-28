export const systems=Object.freeze({outlet:'cable',switch:'cable',junction:'cable',tap:'supply',manifold:'supply',drain:'drainage',stack:'drainage'});
export const colours={cable:'#bc5c09',supply:'#1869c9',drainage:'#7046a1'};
const points=l=>l.services??[];
export function installation(study,levels){
  const nodes=[],routes=[],byId=new Map(),counts={};
  const lengths={cable:0,supply:0,drainage:0};
  study.levels.forEach((l,i)=>{
    const entries=points(l);
    if(!Array.isArray(entries)||entries.length>100)throw Error('Use up to 100 installation points per storey');
    for(const p of entries){
      if(!p||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(p.id)||byId.has(p.id)||
        typeof p.type!=='string'||!Object.hasOwn(systems,p.type)||![p.x,p.z,p.h].every(Number.isFinite)||
        Math.max(Math.abs(p.x),Math.abs(p.z))>5000||p.h<0||p.h>levels[i].height)throw Error('Invalid or duplicate installation point');
      const n={id:p.id,no:nodes.length+1,type:p.type,system:systems[p.type],level:i,x:p.x+l.x,z:p.z+l.z,y:levels[i].base+p.h};
      nodes.push(n);byId.set(n.id,n);
      counts[p.type]=(counts[p.type]??0)+1;
    }
  });
  const seen=new Set();
  for(const l of study.levels)for(const p of points(l)){
    const links=p.links??[];
    if(!Array.isArray(links)||links.length>32)throw Error('Use up to 32 outgoing connections per point');
    for(const id of links){
      const a=byId.get(p.id),b=byId.get(id);
      if(!b||a===b||a.system!==b.system)throw Error('Connect distinct points of the same system');
      const pair=[a.id,b.id].sort().join(':');
      if(seen.has(pair))throw Error('Duplicate connection');
      seen.add(pair);
      const vertical=Math.abs(a.y-b.y),horizontal=Math.abs(a.x-b.x)+Math.abs(a.z-b.z);
      if(!vertical&&!horizontal)throw Error('Connection has zero length');
      lengths[a.system]+=horizontal+vertical;
      routes.push({from:a.no,to:b.no,system:a.system,horizontal,vertical,length:horizontal+vertical});
    }
  }
  const order=Object.fromEntries(Object.entries(lengths).map(([k,v])=>[k,v*(1+study.waste/100)]));
  return {nodes,routes,counts,lengths,order};
}

export function removeService(study,id){
  for(const l of study.levels)if(l.services){
    l.services=l.services.filter(p=>p.id!==id);
    for(const p of l.services)if(p.links)p.links=p.links.filter(k=>k!==id);
  }
}
export function copyServices(copy){
  const ids=new Map(points(copy).map(p=>[p.id,crypto.randomUUID()]));
  for(const p of points(copy)){
    p.id=ids.get(p.id);
    p.links=(p.links??[]).filter(id=>ids.has(id)).map(id=>ids.get(id));
  }
}
