import {proposeOpenAIWallMove} from './openai-design-proposal.mjs';
import {reviewDesignProposal} from '../shared/proposal-adapter.mjs';
import {prepareDesignCommands,applyPreparedDesignCommands} from '../shared/design-commands.mjs';
import {createHistory,commitHistory} from '../shared/history.mjs';
import {travelRoomHistory} from '../shared/room-history.mjs';
import {stripeDraftHandoffs} from './stripe-draft-handoff.mjs';
import {validateProject} from '../shared/project.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export async function checkOpenAIWorkflow(project,instruction,config){
  const original=JSON.stringify(project),source=validateProject(structuredClone(project));
  const adapter=await proposeOpenAIWallMove(source,instruction,config);
  const review=await reviewDesignProposal(source,adapter);
  let staleRejected=false;
  try{await reviewDesignProposal({...source,name:source.name==='Provider stale-source check'?'Provider alternate source':'Provider stale-source check'},adapter);}catch(error){staleRejected=/source does not match/.test(error.message);}
  if(!staleRejected)throw Error('Stale proposal was not rejected');
  const preview=prepareDesignCommands(source,review.commandText);
  const result=applyPreparedDesignCommands(source,preview);
  const undo=travelRoomHistory(result,commitHistory(createHistory(source.room),result.room),'undo');
  const redo=travelRoomHistory(undo.project,undo.history,'redo');
  if(!same(undo.project,source)||!same(redo.project,result)||JSON.stringify(project)!==original)throw Error('Detached proposal replay changed the source or failed history checks');
  const archive=JSON.parse(adapter);
  return {format:'terratec-provider-check',version:1,provider:'openai-responses',status:'passed',
    scope:'provider proposal with detached review/preview/undo/redo; no editor application or receipt',
    evidence:'local observation, not provider attestation',acceptanceComplete:false,
    sourceSha256:archive.proposal.source.projectSha256,adapterSha256:archive.adapterSha256,
    resultSha256:archive.proposal.resultSha256,commandCount:review.count??review.commands.length,
    staleSourceRejected:true,sourceUnchanged:true,detachedUndoRedo:true,
    remaining:['editor review and explicit application','retained application receipt','operator acceptance']};
}

export async function checkStripeReplay(plan,{dataDir,receiver,expectedRevision}){
  if(receiver.accountId!==plan.accountId||receiver.livemode!==false)throw Error('Receiver must match the selected Stripe sandbox account');
  let creates=0;
  const counted={...receiver,createInvoice:async(...args)=>{creates++;return receiver.createInvoice(...args);},createItem:async(...args)=>{creates++;return receiver.createItem(...args);}};
  const store=stripeDraftHandoffs(dataDir),record=await store.handoff(plan,counted,{expectedRevision});
  // Recheck the remote draft even when the local record was already complete.
  const draft=await receiver.getInvoice(record.invoiceId);
  if(draft?.livemode!==false||draft.id!==record.invoiceId||draft.status!=='draft'||draft.autoAdvance!==false||
    draft.customer!==plan.invoice.params.customer||draft.currency!==plan.expected.currency||draft.quoteKey!==plan.exportKey||
    draft.subtotal!==plan.expected.netCents||draft.tax!==plan.expected.taxCents||draft.total!==plan.expected.totalCents||
    !Array.isArray(draft.itemIds)||draft.itemIds.length!==record.itemIds.length||!record.itemIds.every(id=>draft.itemIds.includes(id)))throw Error('Remote Stripe draft no longer matches the completed handoff');
  const persisted=await stripeDraftHandoffs(dataDir).read(plan),beforeReplay=creates;
  const repeated=await stripeDraftHandoffs(dataDir).handoff(plan,counted,{expectedRevision:persisted.revision});
  if(!record.complete||!same(record,persisted)||!same(record,repeated)||creates!==beforeReplay)throw Error('Stripe persisted replay changed records or attempted duplicate creation');
  return {format:'terratec-provider-check',version:1,provider:'stripe-sandbox',status:'passed',
    scope:'draft reconciliation and completed-record replay; interruption recovery requires separate evidence',
    evidence:'local observation, not provider attestation',acceptanceComplete:false,
    invoiceId:record.invoiceId,itemCount:record.itemIds.length,revision:record.revision,
    expected:plan.expected,remoteDraftRechecked:true,persistedRecordVerified:true,replayCreateCalls:creates-beforeReplay,
    remaining:['live interrupted-handoff recovery evidence','operator acceptance']};
}
