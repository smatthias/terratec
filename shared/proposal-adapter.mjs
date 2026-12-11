import {preflightDesignCommands} from './design-preflight.mjs';
import {MAX_DESIGN_PROPOSAL_BYTES,exportDesignProposal,verifyDesignProposal} from './design-proposal.mjs';
export const MAX_PROPOSAL_ADAPTER_BYTES=196608;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function digest(v){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
const fields=(v,allowed)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k))||allowed.some(k=>!Object.hasOwn(v,k)))throw Error('Invalid adapter fields');};
function reviewMetadata(value,count){
 fields(value,['title','producer','reasons']);
 for(const key of ['title','producer'])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>120)throw Error('Adapter title and producer need 1–120 characters');
 if(!Array.isArray(value.reasons)||value.reasons.length!==count||value.reasons.some(reason=>typeof reason!=='string'||!reason.trim()||reason.length>500))throw Error('Provide one 1–500 character reason per command in order');
 return {title:value.title,producer:value.producer,reasons:[...value.reasons]};
}
export async function exportProposalAdapter(project,text,review,capabilities){
 const admission=preflightDesignCommands(text,capabilities);if(admission.status!=='compatible'){const error=new Error('Adapter preflight failed: '+admission.issues.map(i=>i.message).join('; '));error.preflight=admission;throw error;}
 // Capture metadata before asynchronous hashing, just as the proposal captures its source.
 const metadata=JSON.parse(JSON.stringify(review)),proposal=JSON.parse(await exportDesignProposal(project,text));
 const payload={format:'terratec-proposal-adapter',version:1,proposal,review:reviewMetadata(metadata,proposal.request.commands.length)};
 const output=JSON.stringify({...payload,adapterSha256:await digest(payload)},null,2)+'\n';if(new TextEncoder().encode(output).length>MAX_PROPOSAL_ADAPTER_BYTES)throw Error('Proposal adapter exceeds 192 KiB');return output;
}
export async function reviewDesignProposal(project,text){
 const snapshot=JSON.parse(JSON.stringify(project));
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_PROPOSAL_ADAPTER_BYTES)throw Error('Proposal adapter exceeds 192 KiB');
 let value;try{value=JSON.parse(text);}catch{throw Error('Enter a valid proposal JSON file');}
 let proposalText=text,metadata=null;
 if(value?.format==='terratec-proposal-adapter'){
  fields(value,['format','version','proposal','review','adapterSha256']);if(value.version!==1)throw Error('Unsupported proposal adapter version');
  const {adapterSha256,...payload}=value;if(typeof adapterSha256!=='string'||!/^[a-f0-9]{64}$/.test(adapterSha256)||await digest(payload)!==adapterSha256)throw Error('Proposal adapter checksum failed');
  metadata=reviewMetadata(value.review,value.proposal?.request?.commands?.length);proposalText=JSON.stringify(value.proposal);
 }
 if(new TextEncoder().encode(proposalText).length>MAX_DESIGN_PROPOSAL_BYTES)throw Error('Design proposal exceeds 128 KiB');
 const verified=await verifyDesignProposal(snapshot,proposalText),request=JSON.parse(verified.commandText);
 return {...verified,review:metadata,commands:request.commands.map((command,i)=>({index:i+1,operation:command.op,target:command.wall??command.corner??command.id??command.opening?.id??command.item?.id??'',reason:metadata?.reasons[i]??null,command}))};
}
