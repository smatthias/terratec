import {pathToFileURL} from 'node:url';
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {providerJson} from '../server/provider-json.mjs';
import {generateCabinet,parseCabinetPlan} from '../shared/cabinet-generator.mjs';
import {compareCabinets,checkAdvice} from '../shared/cabinet-advisor.mjs';

export async function reviewCabinet(recipe,goal,{apiKey,model,fetchImpl=fetch}){
  if(!apiKey?.trim()||!model||!/^[a-zA-Z0-9._:-]{1,100}$/.test(model))throw Error('Configure the OpenAI key and model');
  const report=compareCabinets(recipe,goal,generateCabinet);
  const options=report.rows.map(({id,label,cents,sheets,area,operations,widths,cam,score})=>
    ({id,label,cents,sheets,area,operations,widths,cam,score}));
  const schema={type:'object',additionalProperties:false,required:['id','reason'],
    properties:{id:{type:'integer',enum:options.map(o=>o.id)},reason:{type:'string'}}};
  const result=await providerJson('https://api.openai.com/v1/responses',{
    method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
    body:JSON.stringify({model,store:false,max_output_tokens:1000,
      instructions:'Pick one listed cabinet option for the goal. Compare with current id 0. Explain a trade-off in under 600 characters. Area is rectangular blank m², widths mm, costs EUR cents, operations panels plus holes. CAM means software checks only. Do not invent capabilities.',
      input:JSON.stringify({goal,options}),text:{format:{type:'json_schema',name:'cabinet_choice',strict:true,schema}}})
  },{label:'Cabinet review',fetchImpl,timeoutMs:20000,maxBytes:65536});
  const parts=Array.isArray(result?.output)?result.output.flatMap(m=>m?.type==='message'&&m.role==='assistant'&&Array.isArray(m.content)?m.content:[]):[];
  if(result?.status!=='completed'||parts.length!==1||parts[0]?.type!=='output_text')throw Error('No completed cabinet review');
  let choice;
  try{choice=JSON.parse(parts[0].text);}catch{throw Error('Invalid cabinet review');}
  return {format:'terratec-cabinet-review',version:1,source:report.source,goal,choice:checkAdvice(report,choice)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [flag,file,goal='balanced',...extra]=process.argv.slice(2);
  if(flag!=='--execute'||!file||extra.length)throw Error('Use --execute PLAN.json [balanced|cost|stock|simplicity]');
  const f=await open(file,constants.O_RDONLY|constants.O_NONBLOCK);
  let recipe;
  try{
    if(!(await f.stat()).isFile())throw Error('Choose a cabinet plan file');
    const buffer=Buffer.alloc(32769),{bytesRead}=await f.read(buffer);
    if(bytesRead>32768)throw Error('Cabinet plan exceeds 32 KiB');
    recipe=parseCabinetPlan(buffer.subarray(0,bytesRead).toString('utf8'));
  }finally{await f.close();}
  console.log(JSON.stringify(await reviewCabinet(recipe,goal,{apiKey:process.env.TERRATEC_OPENAI_API_KEY,model:process.env.TERRATEC_OPENAI_MODEL})));
}
