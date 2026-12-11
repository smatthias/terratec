import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exportDesignProposal,verifyDesignProposal,MAX_DESIGN_PROPOSAL_BYTES} from './design-proposal.mjs';
import {prepareDesignCommands,applyPreparedDesignCommands} from './design-commands.mjs';
import {validateProject} from './project.mjs';
import {activeRoomId,addProjectRoom,switchProjectRoom} from './project-rooms.mjs';
const base=()=>validateProject({schemaVersion:1,units:'m',name:'Proposal',room:{width:6,depth:4,height:3}});
const text=p=>JSON.stringify({version:1,units:'m',roomId:activeRoomId(p),commands:[{op:'move-wall',wall:'north',distance:.25}]});
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const checksum=p=>{const {proposalSha256,...payload}=p;return JSON.stringify({...payload,proposalSha256:createHash('sha256').update(JSON.stringify(canonical(payload))).digest('hex')});};
test('proposal roundtrip is deterministic, source-bound and read-only until separate preview/apply',async()=>{
 const p=base(),before=structuredClone(p),output=await exportDesignProposal(p,text(p));assert.equal(output,await exportDesignProposal(p,text(p)));const raw=JSON.parse(output);assert.match(raw.source.projectSha256,/^[a-f0-9]{64}$/);assert.equal(raw.source.roomId,'room-1');assert.equal(raw.source.project,undefined);assert.equal(raw.result,undefined);
 const verified=await verifyDesignProposal(p,output);assert.equal(verified.count,1);assert.deepEqual(p,before);const preview=prepareDesignCommands(p,verified.commandText),next=applyPreparedDesignCommands(p,preview);assert.equal(next.room.depth,4.25);assert.deepEqual(p,before);
});
test('changed active/inactive data or active room rejects archived proposals',async()=>{
 const p=addProjectRoom(base(),{id:'room-other',name:'Other'}),output=await exportDesignProposal(p,text(p));
 for(const changed of [{...p,name:'Renamed'},switchProjectRoom(p,'room-1'),{...p,rooms:p.rooms.map(r=>r.id==='room-1'?{...r,name:'Renamed inactive'}:r)}])await assert.rejects(()=>verifyDesignProposal(changed,output),/source does not match/);
});
test('checksums reject altered commands and metadata; recomputed checksum cannot bypass source/result validation',async()=>{
 const p=base(),output=await exportDesignProposal(p,text(p));
 for(const change of [v=>v.request.commands[0].distance=.5,v=>v.source.roomId='room-other',v=>v.resultSha256='0'.repeat(64),v=>v.proposalSha256='0'.repeat(64)]){const v=JSON.parse(output);change(v);await assert.rejects(()=>verifyDesignProposal(p,JSON.stringify(v)),/checksum failed/);}
 let v=JSON.parse(output);v.request.commands[0].distance=.5;await assert.rejects(()=>verifyDesignProposal(p,checksum(v)),/result does not match/);v=JSON.parse(output);v.source.projectSha256='0'.repeat(64);await assert.rejects(()=>verifyDesignProposal(p,checksum(v)),/source does not match/);
 v=JSON.parse(output);v.request.commands[0].wall='missing';await assert.rejects(()=>verifyDesignProposal(p,checksum(v)),/Unknown wall/);
});
test('strict format, fields, version, malformed and oversized files are rejected',async()=>{
 const p=base(),output=await exportDesignProposal(p,text(p));for(const value of ['{',' '.repeat(MAX_DESIGN_PROPOSAL_BYTES+1),'null','[]'])await assert.rejects(()=>verifyDesignProposal(p,value));
 for(const change of [v=>v.version=2,v=>v.extra=true,v=>delete v.source,v=>v.source.extra=true,v=>delete v.proposalSha256,v=>v.source.projectSha256='bad']){const v=JSON.parse(output);change(v);await assert.rejects(()=>verifyDesignProposal(p,JSON.stringify(v)));}
 await assert.rejects(()=>exportDesignProposal(p,'{'));await assert.rejects(()=>exportDesignProposal(p,JSON.stringify({version:1,units:'m',roomId:'room-1',commands:[{op:'move-wall',wall:'north',distance:0}]})),/no change/);
});
test('canonical source identity tolerates property order while async export/import captures input snapshots',async()=>{
 const p=base(),before=structuredClone(p),pending=exportDesignProposal(p,text(p));p.name='Changed during hashing';const output=await pending;await assert.rejects(()=>verifyDesignProposal(p,output),/source does not match/);
 const reordered=Object.fromEntries(Object.entries(before).reverse()),checking=verifyDesignProposal(reordered,output);reordered.name='Changed during checking';const verified=await checking;assert.equal(verified.count,1);assert.equal(verified.sourceSha256,JSON.parse(output).source.projectSha256);
});
