<script setup>
import {ref,shallowRef,watch,onBeforeUnmount} from 'vue';
import {checkWallProfilePlan,MAX_WALL_PROFILE_PLAN_BYTES} from '../shared/wall-profile-plan.mjs';
const props=defineProps({project:{type:Object,required:true}}),busy=ref(false),message=ref(''),report=shallowRef(null);let revision=0;
watch(()=>JSON.stringify(props.project),()=>{revision++;message.value='';report.value=null;});onBeforeUnmount(()=>{revision++;});
async function verify(event){const file=event.target.files?.[0];event.target.value='';if(!file||busy.value)return;const token=++revision,sourceKey=JSON.stringify(props.project);busy.value=true;message.value='';report.value=null;
 try{if(file.size>MAX_WALL_PROFILE_PLAN_BYTES)throw Error('Wall planning file exceeds 256 KiB');const checked=await checkWallProfilePlan(props.project,await file.text());if(token!==revision||sourceKey!==JSON.stringify(props.project))return;report.value=checked;message.value='Planning file verified against the current source. Panel inputs, project and history unchanged.';}catch(error){if(token===revision)message.value=error.message;}finally{busy.value=false;}
}
function clear(){revision++;message.value='';report.value=null;}
</script>
<template><section aria-label="Archived wall planning verification"><h4>Verify an archived planning file</h4><label>Verify wall planning file<input type="file" aria-label="Verify wall planning file" accept=".json,application/json" :disabled="busy" @change="verify"></label><button type="button" @click="clear">Clear wall planning verification</button><p role="status" data-testid="wall-plan-verification-message">{{ message }}</p><div v-if="report" data-testid="wall-plan-verification-report"><p>{{ report.assignmentCount }} overrides · quantities: {{ report.quantityStatus }}</p><p>Shared profile conflicts: {{ report.profileConflicts }} · unresolved openings: {{ report.unresolvedOpeningRecords }}</p><p>Source SHA-256: {{ report.sourceSha256 }}</p><p>Plan SHA-256: {{ report.planSha256 }}</p><p>Verification checks consistency, not authorship or material suitability. Valid files may still have withheld quantities.</p></div></section></template>
