import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {verifyDesignReceipt,MAX_DESIGN_RECEIPT_BYTES} from '../shared/design-receipt.mjs';
import {MAX_PROPOSAL_ADAPTER_BYTES} from '../shared/proposal-adapter.mjs';
const usage='npm run check:receipt -- source.json result.json receipt.json [--archive proposal.json] [--require-archive]';
async function readBounded(path,limit,label){
 const file=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);
 try{const info=await file.stat();if(!info.isFile())throw Error(label+' must be a regular file');if(info.size>limit)throw Error(label+' exceeds '+limit+' bytes');const bytes=Buffer.alloc(info.size+1);let offset=0;
 while(offset<bytes.length){const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}
 if(offset!==info.size)throw Error(label+' changed size while reading');return bytes.subarray(0,offset).toString('utf8');
 }finally{await file.close();}
}
try{
 const args=process.argv.slice(2);if(args.length===1&&args[0]==='--help'){console.log(JSON.stringify({usage,exitCodes:{consistent:0,verificationFailure:1,usageError:2}},null,2));}
 else{
  const failUsage=()=>{process.exitCode=2;throw Error('Usage: '+usage);};
  if(args.length<3||args.slice(0,3).some(arg=>arg.startsWith('-')))failUsage();
  const [sourcePath,resultPath,receiptPath]=args;let archivePath=null,requireArchive=false;
  for(let i=3;i<args.length;i++){if(args[i]==='--archive'&&archivePath===null&&args[i+1]&&!args[i+1].startsWith('-'))archivePath=args[++i];else if(args[i]==='--require-archive'&&!requireArchive)requireArchive=true;else failUsage();}
  const inputs=await Promise.all([readBounded(sourcePath,MAX_PROJECT_BYTES,'Source project'),readBounded(resultPath,MAX_PROJECT_BYTES,'Result project'),readBounded(receiptPath,MAX_DESIGN_RECEIPT_BYTES,'Receipt'),archivePath?readBounded(archivePath,MAX_PROPOSAL_ADAPTER_BYTES,'Reviewed archive'):Promise.resolve(null)]);
  const report=await verifyDesignReceipt(parseProjectJson(inputs[0]),parseProjectJson(inputs[1]),inputs[2],inputs[3]);
  if(requireArchive&&report.archiveStatus!=='verified')throw Error('A matching reviewed archive is required');console.log(JSON.stringify(report,null,2));
 }
}catch(error){console.error(JSON.stringify({status:'error',message:error.message},null,2));process.exitCode??=1;}
