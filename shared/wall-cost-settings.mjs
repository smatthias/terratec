import {exportWallProfilePlan,verifyWallProfilePlan} from './wall-profile-plan.mjs';
import {wallMaterialCostEstimate} from './wall-material-cost.mjs';
export const MAX_WALL_COST_SETTINGS_BYTES=524288;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(v){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v))));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
const identity=q=>({currency:q.currency,status:q.status,takeoffStatus:q.takeoffStatus,lines:q.lines,missingRateGroups:q.missingRateGroups,totalCents:q.totalCents});
function normalizedPricing(q){return {currency:q.currency,rates:q.lines.filter(l=>l.unitRateCentsPerM3!==null).map(l=>({material:l.material,thicknessM:l.thicknessM,wasteBps:l.wasteBps,unitRateCentsPerM3:l.unitRateCentsPerM3}))};}
export async function exportWallCostSettings(project,defaultProfile,assignments,pricing){
 const snapshot=JSON.parse(JSON.stringify({project,defaultProfile,assignments,pricing})),q=wallMaterialCostEstimate(snapshot.project,snapshot.defaultProfile,snapshot.assignments,snapshot.pricing),planning=JSON.parse(await exportWallProfilePlan(snapshot.project,snapshot.defaultProfile,snapshot.assignments)),payload={format:'terratec-wall-cost-settings',version:1,planning,pricing:normalizedPricing(q),estimateSha256:await hash(identity(q))};
 const text=JSON.stringify({...payload,settingsSha256:await hash(payload)},null,2)+'\n';if(new TextEncoder().encode(text).length>MAX_WALL_COST_SETTINGS_BYTES)throw Error('Wall cost settings exceed 512 KiB');return text;
}
export async function verifyWallCostSettings(project,defaultProfile,assignments,text){
 const snapshot=JSON.parse(JSON.stringify({project,defaultProfile,assignments}));if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_WALL_COST_SETTINGS_BYTES)throw Error('Wall cost settings exceed 512 KiB');let file;try{file=JSON.parse(text);}catch{throw Error('Enter a valid wall cost settings JSON file');}
 const fields=['format','version','planning','pricing','estimateSha256','settingsSha256'];if(!file||typeof file!=='object'||Array.isArray(file)||Object.keys(file).some(k=>!fields.includes(k))||fields.some(k=>!Object.hasOwn(file,k)))throw Error('Invalid wall cost settings fields');if(file.format!=='terratec-wall-cost-settings'||file.version!==1)throw Error('Unsupported wall cost settings format');const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);if(!digest(file.estimateSha256)||!digest(file.settingsSha256))throw Error('Invalid wall cost settings hashes');
 const {settingsSha256,...payload}=file;if(await hash(payload)!==settingsSha256)throw Error('Wall cost settings checksum failed');const stored=await verifyWallProfilePlan(snapshot.project,JSON.stringify(file.planning)),current=JSON.parse(await exportWallProfilePlan(snapshot.project,snapshot.defaultProfile,snapshot.assignments));if(stored.planSha256!==current.planSha256)throw Error('Cost settings do not match the current wall planning profiles; reload the matching planning file first');
 const estimate=wallMaterialCostEstimate(snapshot.project,stored.defaultProfile,stored.assignments,file.pricing);if(await hash(identity(estimate))!==file.estimateSha256)throw Error('Wall cost settings estimate does not match recomputed values');return {pricing:normalizedPricing(estimate),estimate,sourceSha256:stored.sourceSha256,planningSha256:stored.planSha256,settingsSha256};
}

// Checks the archive's embedded plan against the source without applying any inputs.
export async function checkWallCostSettings(project,text){
 const snapshot=JSON.parse(JSON.stringify(project));if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_WALL_COST_SETTINGS_BYTES)throw Error('Wall cost settings exceed 512 KiB');let file;try{file=JSON.parse(text);}catch{throw Error('Enter a valid wall cost settings JSON file');}
 const plan=await verifyWallProfilePlan(snapshot,JSON.stringify(file?.planning)),checked=await verifyWallCostSettings(snapshot,plan.defaultProfile,plan.assignments,text),q=checked.estimate;
 return {format:'terratec-wall-cost-verification',version:1,status:'consistent',sourceSha256:checked.sourceSha256,planningSha256:checked.planningSha256,settingsSha256:checked.settingsSha256,currency:q.currency,estimateStatus:q.status,quantityStatus:q.takeoffStatus,assignmentCount:plan.assignments.length,rateCount:checked.pricing.rates.length,missingRateGroups:q.missingRateGroups,totalCents:q.totalCents};
}
