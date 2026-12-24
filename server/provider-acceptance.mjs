import {proposeOpenAIWallMove} from './openai-design-proposal.mjs';
import {verifyDesignReceipt} from '../shared/design-receipt.mjs';
import {reviewDesignProposal} from '../shared/proposal-adapter.mjs';
import {prepareDesignCommands,applyPreparedDesignCommands} from '../shared/design-commands.mjs';
import {createHistory,commitHistory} from '../shared/history.mjs';
import {travelRoomHistory} from '../shared/room-history.mjs';
import {stripeDraftHandoffs} from './stripe-draft-handoff.mjs';
import {validateProject} from '../shared/project.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export async function checkOpenAIWorkflow(project,instruction,config){
  return (await prepareOpenAIRun(project,instruction,config)).report;
}

export async function prepareOpenAIRun(project,instruction,config){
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
  const report={format:'terratec-provider-check',version:1,provider:'openai-responses',status:'passed',
    scope:'provider proposal with detached review/preview/undo/redo; no editor application or receipt',
    evidence:'local observation, not provider attestation',acceptanceComplete:false,
    sourceSha256:archive.proposal.source.projectSha256,adapterSha256:archive.adapterSha256,
    resultSha256:archive.proposal.resultSha256,commandCount:review.count??review.commands.length,
    staleSourceRejected:true,sourceUnchanged:true,detachedUndoRedo:true,
    remaining:['editor review and explicit application','retained application receipt','operator acceptance']};
  return {adapter,report};
}

export async function verifyOpenAIApplication(source,result,receipt,adapter,report){
  const verified=await verifyDesignReceipt(source,result,receipt,adapter);
  const archive=JSON.parse(adapter);
  const move=archive?.proposal?.request?.commands?.[0];
  if(verified.archiveStatus!=='verified'||archive.format!=='terratec-proposal-adapter'||
      !/^OpenAI [a-zA-Z0-9._:-]{1,100}$/.test(archive.review.producer)||
      verified.commandCount!==1||move?.op!=='move-wall'||!Number.isFinite(move.distance)||
      !move.distance||Math.abs(move.distance)>0.5)
    throw Error('Expected one reviewed OpenAI wall move');
  if(report?.format!=='terratec-provider-check'||report.version!==1||
      report.provider!=='openai-responses'||report.status!=='passed'||report.acceptanceComplete!==false||
      report.commandCount!==1||report.detachedUndoRedo!==true||report.staleSourceRejected!==true||
      report.sourceUnchanged!==true||report.sourceSha256!==verified.sourceSha256||
      report.resultSha256!==verified.resultSha256||report.adapterSha256!==archive.adapterSha256)
    throw Error('Provider check does not match the reviewed application');
  return {...verified,format:'terratec-openai-application-check',version:1,
    adapterSha256:archive.adapterSha256,acceptanceComplete:false,
    evidence:'Local file consistency only. Provider identity and user actions require operator review.'};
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

// Drop one successful response at the store boundary. The receiver still
// performs the real sandbox write, so only use an unused synthetic quote.
export async function checkStripeRecovery(plan,{dataDir,receiver,expectedRevision}){
  if(receiver.accountId!==plan.accountId||receiver.livemode!==false)
    throw Error('Receiver must match the selected Stripe sandbox account');
  const store=stripeDraftHandoffs(dataDir);
  if(expectedRevision!==0||(await store.read(plan)).revision!==0)
    throw Error('Recovery check requires a fresh quote at revision 0');
  if(await receiver.find('invoice',plan.invoice))
    throw Error('Recovery check requires an unused Stripe quote key');

  const interrupted=Error('Simulated lost invoice response');
  let createdId;
  const dropping={...receiver,async createInvoice(request){
    const invoice=await receiver.createInvoice(request);
    if(invoice?.livemode!==false||!/^in_[a-zA-Z0-9]+$/.test(invoice.id))
      throw Error('Unexpected sandbox invoice response. Reconcile before retrying.');
    createdId=invoice.id;
    throw interrupted;
  }};
  try{
    await store.handoff(plan,dropping,{expectedRevision});
    throw Error('Expected invoice interruption did not occur');
  }catch(error){
    if(error!==interrupted)throw error;
  }

  const pending=await stripeDraftHandoffs(dataDir).read(plan);
  if(pending.revision!==1||pending.pendingOperation!=='invoice'||pending.invoiceId!==null||
      pending.complete||pending.itemIds.length)throw Error('Unexpected interrupted handoff state');
  const recovering={...receiver,
    async createInvoice(){throw Error('Recovery attempted a second invoice creation');},
    async find(operation,request){
      const found=await receiver.find(operation,request);
      if(operation!=='invoice'||found?.id!==createdId)
        throw Error('Lost invoice could not be matched. Reconcile the pending sandbox draft before retrying.');
      return found;
    }
  };
  const report=await checkStripeReplay(plan,{dataDir,receiver:recovering,expectedRevision:pending.revision});
  if(report.invoiceId!==createdId)throw Error('Recovered invoice identity changed');
  return {...report,scope:'simulated invoice response loss, persisted recovery and completed replay',
    simulatedResponseLoss:true,pendingRevision:pending.revision,recoveredSameInvoice:true,
    remaining:['operator review of sandbox recovery evidence','operator acceptance']};
}
