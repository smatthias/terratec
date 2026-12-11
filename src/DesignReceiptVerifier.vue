<script setup>
import {ref,shallowRef} from 'vue';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {MAX_DESIGN_RECEIPT_BYTES,verifyDesignReceipt} from '../shared/design-receipt.mjs';
import {MAX_PROPOSAL_ADAPTER_BYTES} from '../shared/proposal-adapter.mjs';
const files=shallowRef({}),report=shallowRef(null),message=ref(''),busy=ref(false);let revision=0;const loads={};
const labels={source:'Receipt source project',result:'Receipt result project',receipt:'Archived application receipt',archive:'Reviewed proposal archive (optional)'};
async function load(kind,event){const file=event.target.files?.[0];event.target.value='';if(!file)return;const token=++revision;loads[kind]=token;report.value=null;message.value='';files.value={...files.value,[kind]:null};
 try{const limit=kind==='receipt'?MAX_DESIGN_RECEIPT_BYTES:kind==='archive'?MAX_PROPOSAL_ADAPTER_BYTES:MAX_PROJECT_BYTES;if(file.size>limit)throw Error('Selected '+kind+' file exceeds its size limit');const text=await file.text();if(loads[kind]!==token)return;revision++;report.value=null;files.value={...files.value,[kind]:{name:file.name,text}};}catch(error){if(loads[kind]===token)message.value=error.message;}
}
async function verify(){if(busy.value)return;const snapshot=files.value,token=++revision;report.value=null;message.value='';busy.value=true;
 try{if(!snapshot.source||!snapshot.result||!snapshot.receipt)throw Error('Select source, result and receipt files');const checked=await verifyDesignReceipt(parseProjectJson(snapshot.source.text),parseProjectJson(snapshot.result.text),snapshot.receipt.text,snapshot.archive?.text??null);if(token!==revision)return;report.value=checked;message.value='Receipt is consistent with the supplied source, recomputed commands and result. Workspace unchanged.';}catch(error){if(token===revision)message.value=error.message;}finally{busy.value=false;}
}
function clear(){revision++;for(const key of Object.keys(loads))delete loads[key];files.value={};report.value=null;message.value='Verification files cleared. Workspace unchanged.';}
</script>
<template>
 <section aria-label="Archived receipt verification"><h4>Verify an archived receipt</h4><p>Select saved source and result project JSON plus the receipt. An optional reviewed archive checks its claimed identity. Verification is read-only; matching hashes do not authenticate authorship or prove an application occurred.</p><label v-for="(label,kind) in labels" :key="kind">{{ label }}<input type="file" accept=".json,application/json" :aria-label="label" @change="load(kind,$event)"><small>{{ files[kind]?.name||'No file selected' }}</small></label><button type="button" :disabled="busy||!files.source||!files.result||!files.receipt" @click="verify">Verify archived receipt</button><button type="button" @click="clear">Clear receipt verification</button><p role="status" data-testid="receipt-verification-message">{{ message }}</p><div v-if="report" data-testid="receipt-verification-report"><p>{{ report.commandCount }} commands · {{ report.origin }} · recorded time {{ report.appliedAt }}</p><p>Reviewed archive: {{ report.archiveStatus }}</p><p>Source SHA-256: {{ report.sourceSha256 }}</p><p>Result SHA-256: {{ report.resultSha256 }}</p><p>Receipt SHA-256: {{ report.receiptSha256 }}</p></div></section>
</template>
