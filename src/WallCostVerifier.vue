<script setup>
import {ref,shallowRef,watch,onBeforeUnmount} from 'vue';
import {checkWallCostSettings,MAX_WALL_COST_SETTINGS_BYTES} from '../shared/wall-cost-settings.mjs';
const props=defineProps({project:{type:Object,required:true}}),busy=ref(false),message=ref(''),report=shallowRef(null);let revision=0;
watch(()=>JSON.stringify(props.project),clear,{flush:'sync'});onBeforeUnmount(()=>{revision++;});
async function verify(event){
 const file=event.target.files?.[0];event.target.value='';if(!file||busy.value)return;const token=++revision,sourceKey=JSON.stringify(props.project);busy.value=true;message.value='';report.value=null;
 try{if(file.size>MAX_WALL_COST_SETTINGS_BYTES)throw Error('Wall cost settings exceed 512 KiB');const checked=await checkWallCostSettings(props.project,await file.text());if(token!==revision||sourceKey!==JSON.stringify(props.project))return;report.value=checked;message.value='Archive verified. Current rates, waste, planning inputs and project unchanged.';}catch(error){if(token===revision)message.value=error.message;}finally{busy.value=false;}
}
function clear(){revision++;message.value='';report.value=null;}
</script>
<template><section aria-label="Archived wall cost verification"><h4>Verify archived cost settings</h4><label>Verify wall cost settings<input type="file" aria-label="Verify wall cost settings" accept=".json,application/json" :disabled="busy" @change="verify"></label><button type="button" @click="clear">Clear wall cost verification</button><p role="status" data-testid="wall-cost-verification-message">{{ message }}</p><div v-if="report" data-testid="wall-cost-verification-report"><p>{{ report.rateCount }} rates · estimate: {{ report.estimateStatus }} · quantities: {{ report.quantityStatus }}</p><p>Archived total: {{ report.totalCents===null?'Withheld':(report.totalCents/100).toFixed(2)+' '+report.currency }}</p><p>{{ report.missingRateGroups }} groups without a rate · {{ report.assignmentCount }} overrides</p><p>Source SHA-256: {{ report.sourceSha256 }}</p><p>Planning SHA-256: {{ report.planningSha256 }}</p><p>Settings SHA-256: {{ report.settingsSha256 }}</p><p>Uses the archive's planning profiles without applying them. Consistency checks do not authenticate prices; a valid archive can still have an unavailable estimate.</p></div></section></template>
