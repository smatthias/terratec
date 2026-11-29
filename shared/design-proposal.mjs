import {validateProject} from './project.mjs';
import {activeRoomId} from './project-rooms.mjs';
import {MAX_COMMAND_BYTES,prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
export const MAX_DESIGN_PROPOSAL_BYTES=131072;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const json=value=>JSON.stringify(canonical(value));
async function digest(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(json(value)));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
const fields=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!allowed.includes(key))||allowed.some(key=>!Object.hasOwn(value,key)))throw Error('Invalid proposal fields');};
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export async function exportDesignProposal(input,text){
 const snapshot=JSON.parse(JSON.stringify(input)),source=validateProject(snapshot),preview=prepareDesignCommands(snapshot,text),result=applyPreparedDesignCommands(snapshot,preview);
 const payload={format:'terratec-design-proposal',version:1,source:{projectSha256:await digest(source),roomId:activeRoomId(source)},request:preview.request,resultSha256:await digest(result)};
 const output=JSON.stringify({...payload,proposalSha256:await digest(payload)},null,2)+'\n';if(new TextEncoder().encode(output).length>MAX_DESIGN_PROPOSAL_BYTES)throw Error('Design proposal exceeds 128 KiB');return output;
}
export async function verifyDesignProposal(input,text){
 const snapshot=JSON.parse(JSON.stringify(input));
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_DESIGN_PROPOSAL_BYTES)throw Error('Design proposal exceeds 128 KiB');
 let proposal;try{proposal=JSON.parse(text);}catch{throw Error('Enter a valid design proposal JSON file');}
 fields(proposal,['format','version','source','request','resultSha256','proposalSha256']);
 if(proposal.format!=='terratec-design-proposal'||proposal.version!==1)throw Error('Unsupported design proposal format');
 fields(proposal.source,['projectSha256','roomId']);
 if(!hash(proposal.source.projectSha256)||!hash(proposal.resultSha256)||!hash(proposal.proposalSha256))throw Error('Invalid proposal hashes');
 const {proposalSha256,...payload}=proposal;if(await digest(payload)!==proposalSha256)throw Error('Design proposal checksum failed');
 const source=validateProject(snapshot);
 if(proposal.source.projectSha256!==await digest(source)||proposal.source.roomId!==activeRoomId(source))throw Error('Proposal source does not match the current project and active room');
 const pretty=JSON.stringify(proposal.request,null,2),commandText=new TextEncoder().encode(pretty).length<=MAX_COMMAND_BYTES?pretty:JSON.stringify(proposal.request),preview=prepareDesignCommands(snapshot,commandText),result=applyPreparedDesignCommands(snapshot,preview);
 if(await digest(result)!==proposal.resultSha256)throw Error('Proposal result does not match the validated commands');
 return {commandText,sourceSha256:proposal.source.projectSha256,proposalSha256,count:preview.count};
}
