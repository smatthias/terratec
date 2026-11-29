<script setup>
import {ref,nextTick,watch} from 'vue';
import {MAX_DESIGN_PROPOSAL_BYTES,exportDesignProposal,verifyDesignProposal} from '../shared/design-proposal.mjs';
const props=defineProps({project:{type:Object,required:true},commandText:{type:String,required:true},preview:Object,disabled:Boolean}),emit=defineEmits(['load','invalidate']);
const busy=ref(false),message=ref('');
watch(()=>[JSON.stringify(props.project),props.commandText],()=>{message.value='';});
const key=()=>JSON.stringify(props.project);
async function download(){if(busy.value||props.disabled||!props.preview||props.preview.sourceKey!==key())return;busy.value=true;message.value='';const sourceKey=key(),draft=props.commandText;
 try{const output=await exportDesignProposal(props.project,draft);if(sourceKey!==key()||draft!==props.commandText||props.disabled)throw Error('Project or draft changed during export; preview again');const url=URL.createObjectURL(new Blob([output],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='terratec-design-proposal.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message.value='Proposal exported for the current source project. Checksums establish consistency, not authorship.';}catch(error){message.value=error.message;}finally{busy.value=false;}
}
async function load(event){const file=event.target.files?.[0];event.target.value='';if(!file||busy.value||props.disabled)return;busy.value=true;message.value='';emit('invalidate');const sourceKey=key(),draft=props.commandText;
 try{if(file.size>MAX_DESIGN_PROPOSAL_BYTES)throw Error('Design proposal exceeds 128 KiB');const verified=await verifyDesignProposal(props.project,await file.text());if(sourceKey!==key()||draft!==props.commandText||props.disabled)throw Error('Project or draft changed during import; select the proposal again');emit('load',verified.commandText);await nextTick();if(sourceKey!==key()||props.commandText!==verified.commandText)throw Error('Project or draft changed after import; select the proposal again');message.value='Verified '+verified.count+' commands; loaded into the draft only. Review and preview before applying. Source SHA-256: '+verified.sourceSha256+'. Checksums do not establish authorship.';}catch(error){message.value=error.message;}finally{busy.value=false;}
}
</script>
<template>
 <section aria-label="Design proposal exchange"><h4>Proposal files</h4><p>Export a valid preview for later review against the same project and active room. Import replaces the command draft only; review and preview before applying. Files contain commands and source/result hashes, without a project backup.</p><button type="button" :disabled="disabled||busy||!preview||preview.sourceKey!==key()" @click="download">Export design proposal</button><label>Import design proposal<input type="file" accept=".json,application/json" :disabled="disabled||busy" @change="load"></label><p role="status" data-testid="proposal-message">{{ message }}</p></section>
</template>
