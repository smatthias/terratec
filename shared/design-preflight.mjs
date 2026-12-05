import {designCapabilities} from './design-capabilities.mjs';
import {MAX_COMMAND_BYTES,MAX_DESIGN_COMMANDS,DESIGN_COMMAND_FIELDS} from './design-command-contract.mjs';
export const MAX_CAPABILITY_BYTES=65536;
export function preflightDesignCommands(text,capabilities=designCapabilities()){
 const issues=[],add=(code,message,detail={})=>issues.push({code,...detail,message});let count=0;
 const result=()=>({format:'terratec-design-preflight',version:1,status:issues.length?'unsupported':'compatible',commandCount:count,geometryValidated:false,issues});
 let cap;
 try{const serialized=JSON.stringify(capabilities);if(typeof serialized!=='string'||new TextEncoder().encode(serialized).length>MAX_CAPABILITY_BYTES)throw Error();cap=JSON.parse(serialized);}catch{add('invalid-capabilities','Capability report must be bounded JSON');return result();}
 if(cap?.format!=='terratec-design-capabilities'||cap.version!==1||cap.commandVersion!==1||cap.units?.length!=='m'){add('unsupported-capabilities','Use capability report v1, command v1 and metre units');return result();}
 const positive=v=>Number.isSafeInteger(v)&&v>0;
 if(![cap.limits?.commandBytes,cap.limits?.commands,cap.limits?.replacementSegments].every(positive)||!Array.isArray(cap.operations)||cap.operations.length>64||!cap.operations.length){add('invalid-capabilities','Capability operations and command limits are invalid');return result();}
 const operations=new Map();
 for(const item of cap.operations){if(!item||typeof item.op!=='string'||!/^[a-z][a-z-]{0,63}$/.test(item.op)||operations.has(item.op)||item.additionalFields!==false||!Array.isArray(item.requiredFields)||!item.requiredFields.includes('op')||item.requiredFields.length>24||item.requiredFields.some(f=>typeof f!=='string'||!/^[a-z][a-zA-Z]{0,63}$/.test(f))||new Set(item.requiredFields).size!==item.requiredFields.length){add('invalid-capabilities','Capability operation descriptors must have unique names and strict fields');return result();}operations.set(item.op,item);}
 if(typeof text!=='string'||new TextEncoder().encode(text).length>Math.min(MAX_COMMAND_BYTES,cap.limits.commandBytes)){add('command-bytes','Command request exceeds the supported byte limit');return result();}
 let request;try{request=JSON.parse(text);}catch{add('invalid-json','Enter valid command JSON');return result();}
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['version','units','roomId','commands'].includes(k))){add('invalid-request','Use the strict command request object');return result();}
 if(request.version!==1||request.units!=='m')add('unsupported-request','Use command version 1 and units m');
 if(typeof request.roomId!=='string'||!request.roomId.length||request.roomId.length>80)add('room-id','Provide an active room ID; source matching occurs during preview');
 if(!Array.isArray(request.commands)||!request.commands.length||request.commands.length>Math.min(MAX_DESIGN_COMMANDS,cap.limits.commands)){add('command-count','Request exceeds the supported command count or is empty');return result();}
 count=request.commands.length;
 request.commands.forEach((command,i)=>{const detail={index:i+1};if(!command||typeof command!=='object'||Array.isArray(command)||typeof command.op!=='string'){add('invalid-command','Use a command object with an operation',detail);return;}
 const op=command.op,item=operations.get(op);detail.operation=op.slice(0,80);
 if(!item||!Object.hasOwn(DESIGN_COMMAND_FIELDS,op)){add('unsupported-operation','Operation is not supported by both this producer and the supplied capabilities',detail);return;}
 const allowed=DESIGN_COMMAND_FIELDS[op];if(item.requiredFields.some(f=>!Object.hasOwn(command,f))||allowed.some(f=>!Object.hasOwn(command,f))||Object.keys(command).some(f=>!item.requiredFields.includes(f)||!allowed.includes(f)))add('command-fields','Command fields do not match the supported operation',detail);
 if(op==='replace-wall'&&(!Array.isArray(command.segments)||!command.segments.length||command.segments.length>Math.min(8,cap.limits.replacementSegments)))add('replacement-segments','Replacement exceeds the supported segment limit or is empty',detail);
 });
 return result();
}
