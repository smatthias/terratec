import {DESIGN_COMMAND_FIELDS,MAX_COMMAND_BYTES,MAX_DESIGN_COMMANDS} from './design-command-contract.mjs';
// Fresh serializable report; discovery never reads project state or connects a provider.
export function designCapabilities(){return {
 format:'terratec-design-capabilities',version:1,commandVersion:1,units:{length:'m',rotation:'degrees'},
 operations:Object.entries(DESIGN_COMMAND_FIELDS).map(([op,fields])=>({op,requiredFields:[...fields],additionalFields:false})),
 limits:{commandBytes:MAX_COMMAND_BYTES,commands:MAX_DESIGN_COMMANDS,proposalBytes:131072,adapterBytes:196608,receiptBytes:131072,projectJsonBytes:65536,roomConstraints:64,roomOpenings:64,replacementSegments:8,solverIterations:256,constraintResidual:1e-6},
 nestedFields:{cabinet:{required:['id','name','width','depth','height','x','z'],optional:['rotation','thickness','shelves','material']},opening:{required:['id','type','wall','offset','width','height','sill'],doorOptional:['hinge','swing']},replacementSegment:{required:['a','b'],pointRequired:['x','z']}},
 enums:{openingType:['door','window'],doorHinge:['A','B'],doorSwing:['in','out'],relationship:['parallel','perpendicular']},
 formats:[{format:'terratec-design-proposal',versions:[1]},{format:'terratec-proposal-adapter',versions:[1]},{format:'terratec-design-receipt',versions:[1]}],
 workflow:{activeRoomOnly:true,sourceBoundProposals:true,explicitReviewLoading:true,previewRequired:true,atomicUndo:true,implicitRuleRelaxation:false,partialAcceptance:false,externalProviderConnected:false},
 validation:'Capabilities describe supported syntax and limits, not whether a command fits a particular project. Full preview validation is required.'
};}
