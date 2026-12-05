import {open,mkdtemp,writeFile,link,rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {MAX_COMMAND_BYTES} from '../shared/design-command-contract.mjs';
import {MAX_CAPABILITY_BYTES} from '../shared/design-preflight.mjs';
import {exportProposalAdapter} from '../shared/proposal-adapter.mjs';
const usage='npm run design:produce -- project.json commands.json review.json [--capabilities capabilities.json] [--output new-adapter.json]';
const MAX_REVIEW_BYTES=65536;
async function read(path,limit,label){const file=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);try{const info=await file.stat();if(!info.isFile()||info.size>limit)throw Error(label+' must be a regular file within '+limit+' bytes');const bytes=Buffer.alloc(info.size+1);let n=0;while(n<bytes.length){const part=await file.read(bytes,n,bytes.length-n,null);if(!part.bytesRead)break;n+=part.bytesRead;}if(n!==info.size)throw Error(label+' changed size while reading');return bytes.subarray(0,n).toString('utf8');}finally{await file.close();}}
async function createOutput(path,text){const target=resolve(path),temp=await mkdtemp(join(dirname(target),'.terratec-adapter-'));try{const file=join(temp,'adapter.json');await writeFile(file,text,{flag:'wx'});await link(file,target);}finally{await rm(temp,{recursive:true,force:true});}}
try{
 const args=process.argv.slice(2);if(args.length===1&&args[0]==='--help')console.log(JSON.stringify({usage,exitCodes:{success:0,validationOrFileFailure:1,usageError:2}},null,2));
 else{const invalid=()=>{process.exitCode=2;throw Error('Usage: '+usage);};if(args.length<3||args.slice(0,3).some(arg=>arg.startsWith('-')))invalid();const [projectPath,commandsPath,reviewPath]=args;let capabilitiesPath=null,outputPath=null;
 for(let i=3;i<args.length;i++){if(!args[i+1]||args[i+1].startsWith('-'))invalid();if(args[i]==='--capabilities'&&capabilitiesPath===null)capabilitiesPath=args[++i];else if(args[i]==='--output'&&outputPath===null)outputPath=args[++i];else invalid();}
 const inputs=await Promise.all([read(projectPath,MAX_PROJECT_BYTES,'Project'),read(commandsPath,MAX_COMMAND_BYTES,'Commands'),read(reviewPath,MAX_REVIEW_BYTES,'Review metadata'),capabilitiesPath?read(capabilitiesPath,MAX_CAPABILITY_BYTES,'Capabilities'):Promise.resolve(null)]);
 const output=await exportProposalAdapter(parseProjectJson(inputs[0]),inputs[1],JSON.parse(inputs[2]),inputs[3]===null?undefined:JSON.parse(inputs[3]));
 if(outputPath){await createOutput(outputPath,output);console.log(JSON.stringify({status:'created',path:resolve(outputPath),adapterSha256:JSON.parse(output).adapterSha256,projectChanged:false},null,2));}else process.stdout.write(output);
 }
}catch(error){console.error(JSON.stringify({status:'error',message:error.message,...(error.preflight?{preflight:error.preflight}:{})},null,2));process.exitCode??=1;}
