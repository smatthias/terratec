import {validateWorkshopCapacity} from './workshop-capacity.mjs';
import {workshopAllocationPlan} from './workshop-allocation.mjs';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const allocationEqual=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function sourceOf(jobs,capacity){
 if(!Number.isSafeInteger(capacity?.revision)||capacity.revision<0)throw Error('Invalid capacity revision');
 return {capacityRevision:capacity.revision,workshops:validateWorkshopCapacity(capacity.workshops),jobs:jobs.filter(j=>['assigned','in-production'].includes(j.workflowState)).map(j=>({id:j.id,revision:j.revision??null,updatedAt:j.updatedAt??null,workflowState:j.workflowState,workshop:j.workshop??'',dueDate:j.dueDate??'',summary:{sheets:j.summary.sheets}})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
}
async function hash(source){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(source))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function allocationSourceHash(jobs,capacity){return hash(sourceOf(JSON.parse(JSON.stringify(jobs)),JSON.parse(JSON.stringify(capacity))));}
export async function createAllocationSnapshot(jobs,capacity,startDate,horizonDays=366){
 const source=sourceOf(JSON.parse(JSON.stringify(jobs)),JSON.parse(JSON.stringify(capacity))),plan=workshopAllocationPlan(source.jobs,source.workshops,{startDate,horizonDays});if(plan.status!=='preview'||!plan.jobs.length)throw Error('Choose a valid start date with active jobs before saving');
 return {format:'terratec-reviewed-allocation',version:1,source,sourceSha256:await hash(source),startDate,horizonDays,plan};
}
export async function verifyAllocationSnapshot(value){
 if(value?.format!=='terratec-reviewed-allocation'||value.version!==1||!value.source||!Array.isArray(value.source.jobs))throw Error('Unsupported allocation snapshot');
 const expected=await createAllocationSnapshot(value.source.jobs,{revision:value.source.capacityRevision,workshops:value.source.workshops},value.startDate,value.horizonDays);
 if(!allocationEqual(value,expected))throw Error('Saved allocation integrity or replay check failed');return expected;
}
