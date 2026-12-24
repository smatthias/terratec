import {stateAt,changedElements} from './timeline.mjs';

export async function reviewPair(timeline,from,to=timeline.entries.at(-1).seq){
  const last=timeline.entries.find(e=>e.seq===to),first=timeline.entries.find(e=>e.seq===from);
  if(!last||!first||from>=last.seq)throw Error('Choose an earlier version');
  const a=stateAt(timeline,from),b=stateAt(timeline,last.seq);
  const bytes=new TextEncoder().encode(JSON.stringify([from,first.at,a,last.seq,last.at,b]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const id=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  return {id,changes:changedElements(a,b)};
}
export const actions=['Comment','Request changes','Approve'];
export function feedback(pair,{author,action,note,key,at}){
  if(typeof author!=='string'||!author.trim()||author.length>60||
     typeof note!=='string'||note.length>600||(!note.trim()&&action!=='Approve')||
     !actions.includes(action)||typeof key!=='string'||(key&&!pair.changes.some(c=>c.key===key))||
     (action==='Approve'&&key)||typeof at!=='string'||!Number.isFinite(Date.parse(at))||
     new Date(at).toISOString()!==at)throw Error('Check reviewer, target, action, date and comment');
  return {author:author.trim(),action,note:note.trim(),key,at};
}
export function localStatus(rows){
  const votes=new Map();
  for(const r of rows)if(!r.external&&r.action!=='Comment')votes.set(r.author,r.action);
  return [...votes.values()].includes('Request changes')?'Changes requested':votes.size?'Approved locally':'Pending';
}
export function reviewText(pair,rows){
  const text=JSON.stringify({format:'terratec-review-v1',id:pair.id,rows});
  if(new TextEncoder().encode(text).length>524288)throw Error('Review exceeds 512 KiB');
  return text;
}
export function mergeReview(pair,rows,text,external=true){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>524288)throw Error('Review exceeds 512 KiB');
  const data=JSON.parse(text);
  if(data?.format!=='terratec-review-v1'||data.id!==pair.id||!Array.isArray(data.rows)||data.rows.length>200)
    throw Error('Expected feedback for this version pair (up to 200 entries)');
  const result=[...rows],seen=new Set(rows.map(r=>JSON.stringify([r.author,r.action,r.note,r.key,r.at])));
  for(const item of data.rows){
    const row=feedback(pair,item),k=JSON.stringify(Object.values(row));
    if(!seen.has(k)){result.push({...row,external:external||item.external===true});seen.add(k);}
  }
  if(result.length>200)throw Error('Review limit reached (200 entries)');
  reviewText(pair,result);
  return result;
}
