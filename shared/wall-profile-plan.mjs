import {validateProject} from './project.mjs';
import {wallProfileTakeoff} from './wall-profile-takeoff.mjs';
export const MAX_WALL_PROFILE_PLAN_BYTES=262144;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(v){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
const fields=(v,allowed)=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k))||allowed.some(k=>!Object.hasOwn(v,k)))throw Error('Invalid wall planning file fields');};
function sourceIdentity(input){const project=validateProject(input);if(!project.rooms)return project;const {room,activeRoomId,...rest}=project;return {...rest,rooms:[...project.rooms].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};}
function settings(project,fallback,assignments){fields(fallback,['material','thicknessM']);if(!Array.isArray(assignments))throw Error('Invalid wall planning assignments');for(const a of assignments)fields(a,['roomId','wallId','material','thicknessM']);const q=wallProfileTakeoff(project,fallback,assignments);return {defaultProfile:q.defaultProfile,assignments:q.assignments,status:q.status,profileConflicts:q.profileConflicts.length};}
export async function exportWallProfilePlan(input,defaultProfile,assignments=[]){
 const snapshot=JSON.parse(JSON.stringify({input,defaultProfile,assignments})),source=sourceIdentity(snapshot.input),normalized=settings(snapshot.input,snapshot.defaultProfile,snapshot.assignments),payload={format:'terratec-wall-profile-plan',version:1,sourceSha256:await hash(source),defaultProfile:normalized.defaultProfile,assignments:normalized.assignments};
 const output=JSON.stringify({...payload,planSha256:await hash(payload)},null,2)+'\n';if(new TextEncoder().encode(output).length>MAX_WALL_PROFILE_PLAN_BYTES)throw Error('Wall planning file exceeds 256 KiB');return output;
}
export async function verifyWallProfilePlan(input,text){
 const snapshot=JSON.parse(JSON.stringify(input));if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_WALL_PROFILE_PLAN_BYTES)throw Error('Wall planning file exceeds 256 KiB');let plan;try{plan=JSON.parse(text);}catch{throw Error('Enter a valid wall planning JSON file');}
 fields(plan,['format','version','sourceSha256','defaultProfile','assignments','planSha256']);if(plan.format!=='terratec-wall-profile-plan'||plan.version!==1)throw Error('Unsupported wall planning file format');const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);if(!digest(plan.sourceSha256)||!digest(plan.planSha256))throw Error('Invalid wall planning hashes');
 const {planSha256,...payload}=plan;if(await hash(payload)!==planSha256)throw Error('Wall planning checksum failed');if(await hash(sourceIdentity(snapshot))!==plan.sourceSha256)throw Error('Wall planning source does not match the current project');
 return {...settings(snapshot,plan.defaultProfile,plan.assignments),sourceSha256:plan.sourceSha256,planSha256};
}

// Verification report only: never applies the archived settings to a panel/project.
export async function checkWallProfilePlan(input,text){
 const snapshot=JSON.parse(JSON.stringify(input)),verified=await verifyWallProfilePlan(snapshot,text),q=wallProfileTakeoff(snapshot,verified.defaultProfile,verified.assignments);
 return {format:'terratec-wall-plan-verification',version:1,status:'consistent',sourceSha256:verified.sourceSha256,planSha256:verified.planSha256,assignmentCount:verified.assignments.length,quantityStatus:q.status,profileConflicts:q.profileConflicts.length,unresolvedOpeningRecords:q.unresolvedOpenings.length,uniqueNetReferenceArea:q.totals.uniqueNetReferenceArea,nominalMaterialVolume:q.totals.nominalMaterialVolume};
}
