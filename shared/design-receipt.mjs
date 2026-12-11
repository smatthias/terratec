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

export async function verifyDesignReceipt(source,result,text,reviewedText=null){
 const before=JSON.parse(JSON.stringify(source)),actual=validateProject(JSON.parse(JSON.stringify(result)));
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_DESIGN_RECEIPT_BYTES)throw Error('Design receipt exceeds 128 KiB');
 let receipt;try{receipt=JSON.parse(text);}catch{throw Error('Enter a valid design receipt JSON file');}
 const fields=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!allowed.includes(key))||allowed.some(key=>!Object.hasOwn(value,key)))throw Error('Invalid receipt fields');};
 fields(receipt,['format','version','appliedAt','origin','source','request','proposalSha256','adapterSha256','resultSha256','commandCount','receiptSha256']);fields(receipt.source,['projectSha256','roomId']);
 if(receipt.format!=='terratec-design-receipt'||receipt.version!==1)throw Error('Unsupported design receipt format');
 const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 if(![receipt.source.projectSha256,receipt.proposalSha256,receipt.resultSha256,receipt.receiptSha256].every(hash)||!(receipt.adapterSha256===null||hash(receipt.adapterSha256)))throw Error('Invalid receipt hashes');
 if(typeof receipt.appliedAt!=='string'||receipt.appliedAt.length>40||!Number.isFinite(Date.parse(receipt.appliedAt)))throw Error('Invalid receipt application time');
 if(!['local-draft','reviewed-proposal'].includes(receipt.origin)||receipt.origin==='local-draft'&&receipt.adapterSha256!==null)throw Error('Invalid receipt origin');
 if(!Number.isInteger(receipt.commandCount)||receipt.commandCount<1||receipt.commandCount>20)throw Error('Invalid receipt command count');
 const {receiptSha256,...payload}=receipt;if(await digest(payload)!==receiptSha256)throw Error('Design receipt checksum failed');
 const proposal=JSON.parse(await exportDesignProposal(before,JSON.stringify(receipt.request)));
 if(json(receipt.source)!==json(proposal.source))throw Error('Receipt source does not match the supplied source project');
 if(receipt.proposalSha256!==proposal.proposalSha256||receipt.resultSha256!==proposal.resultSha256||receipt.commandCount!==proposal.request.commands.length)throw Error('Receipt commands or result do not match recomputed proposal');
 if(await digest(actual)!==receipt.resultSha256)throw Error('Receipt result does not match the supplied result project');
 let archiveStatus=receipt.origin==='local-draft'?'not-applicable':'not-supplied';
 if(reviewedText!==null){if(receipt.origin!=='reviewed-proposal')throw Error('A local-draft receipt cannot claim a reviewed archive');const reviewed=await reviewDesignProposal(before,reviewedText),archive=JSON.parse(reviewedText),adapterSha256=archive.format==='terratec-proposal-adapter'?archive.adapterSha256:null;
 if(reviewed.proposalSha256!==receipt.proposalSha256||json(JSON.parse(reviewed.commandText))!==json(receipt.request)||adapterSha256!==receipt.adapterSha256)throw Error('Receipt reviewed archive identity does not match');archiveStatus='verified';}
 return {status:'consistent',sourceSha256:receipt.source.projectSha256,resultSha256:receipt.resultSha256,receiptSha256,commandCount:receipt.commandCount,origin:receipt.origin,appliedAt:receipt.appliedAt,archiveStatus};
}
