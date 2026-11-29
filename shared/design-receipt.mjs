import {validateProject} from './project.mjs';
import {exportDesignProposal} from './design-proposal.mjs';
import {reviewDesignProposal} from './proposal-adapter.mjs';
export const MAX_DESIGN_RECEIPT_BYTES=131072;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const json=v=>JSON.stringify(canonical(v));
async function digest(v){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json(v)));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
// Call only after the editor confirms its actual committed result. This is a local record, not signed evidence.
export async function createDesignReceipt(source,text,applied,reviewedText=null,appliedAt=new Date().toISOString()){
 const before=JSON.parse(JSON.stringify(source)),actual=validateProject(JSON.parse(JSON.stringify(applied)));
 if(typeof appliedAt!=='string'||appliedAt.length>40||!Number.isFinite(Date.parse(appliedAt)))throw Error('Invalid receipt application time');
 const proposal=JSON.parse(await exportDesignProposal(before,text));
 if(await digest(actual)!==proposal.resultSha256)throw Error('Applied project does not match the validated command result; no receipt created');
 let adapterSha256=null;
 if(reviewedText!==null){const verified=await reviewDesignProposal(before,reviewedText);if(json(JSON.parse(verified.commandText))!==json(proposal.request)||verified.proposalSha256!==proposal.proposalSha256)throw Error('Reviewed proposal does not match the applied commands');const input=JSON.parse(reviewedText);adapterSha256=input.format==='terratec-proposal-adapter'?input.adapterSha256:null;}
 const payload={format:'terratec-design-receipt',version:1,appliedAt,origin:reviewedText===null?'local-draft':'reviewed-proposal',source:proposal.source,request:proposal.request,proposalSha256:proposal.proposalSha256,adapterSha256,resultSha256:proposal.resultSha256,commandCount:proposal.request.commands.length};
 const output=JSON.stringify({...payload,receiptSha256:await digest(payload)},null,2)+'\n';if(new TextEncoder().encode(output).length>MAX_DESIGN_RECEIPT_BYTES)throw Error('Design receipt exceeds 128 KiB');return output;
}
