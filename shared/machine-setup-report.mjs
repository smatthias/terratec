import {validateDesign} from './furniture-design.mjs';
import {fixtureApplies} from './machine-limits.mjs';
import {camPlan} from './design-cam.mjs';
export const MAX_MACHINE_DESIGN_BYTES=1048576;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export function parseMachineDesign(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_MACHINE_DESIGN_BYTES)throw Error('Design exceeds 1 MiB');return validateDesign(JSON.parse(text));}
export async function machineSetupReport(input){
 const design=validateDesign(JSON.parse(JSON.stringify(input))),plan=camPlan(design),bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(design)))),machine=design.cam?.machine??null;
 return {format:'terratec-machine-setup-report',version:1,designId:design.id,designSha256:[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join(''),status:!plan.programs.length?'no-programs':!machine?'not-enforced':plan.ready?'clear':'blocked',camReady:plan.ready,machine,programCount:plan.programs.length,programs:plan.programs.map(p=>({partId:p.partId,name:p.name,face:p.face,fixtureCount:(machine?.fixtures??[]).filter(f=>fixtureApplies(f,p)).length,issues:plan.issues.filter(i=>i.partId===p.partId&&(!i.face||i.face===p.face))})),issues:plan.issues,scope:'Read-only planning report; conservative cutter-envelope checks. Does not certify hardware, holders, loading or controller behavior.'};
}
