import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {readProviderFile} from '../server/read-provider-file.mjs';
import {MACHINE_LIMIT_DEFAULTS,validateMachineLimits} from '../shared/machine-limits.mjs';
import {machineSetupReport} from '../shared/machine-setup-report.mjs';
import {designProgram,partProgram} from '../shared/cam-export.mjs';
import {validateDesign} from '../shared/furniture-design.mjs';

const fixture=name=>readFile(new URL('../fixtures/controller-grbl/'+name,import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const usage='node scripts/check-grbl-dry-run.mjs PROFILE.json PROGRAM.nc [OBSERVATION.json]';

function fields(value,names,label){
  if(!value||typeof value!=='object'||Array.isArray(value)||
     !isDeepStrictEqual(Object.keys(value).sort(),[...names].sort()))
    throw Error('Missing or unknown '+label+' fields');
}

function label(value,max=120){
  if(typeof value!=='string'||!value.trim()||value.trim()!==value||value.length>max||
     /[\u0000-\u001f\u007f]/.test(value))throw Error('Invalid dry-run record text');
  return value;
}

export async function checkDryRun(profile,nc,observation=undefined){
  fields(profile,['machineId','controller','operator','procedure','variant','limits'],'profile');
  const {machineId,controller,operator,procedure,variant,limits}=profile;
  for(const text of [machineId,controller,operator,procedure,variant])label(text);
  if(!/^GRBL 1\.1[a-z]?$/i.test(controller))throw Error('Expected GRBL 1.1 controller identification');
  fields(limits,[...Object.keys(MACHINE_LIMIT_DEFAULTS),'fixtures'],'machine limit');
  const machine=validateMachineLimits(limits);
  if(machine.fixtures.some(f=>f.partId!==undefined&&f.partId!=='panel'))
    throw Error('Fixture references an unknown R06 panel');
  const [bytes,pins]=await Promise.all([fixture('design-v1.json'),fixture('r06-nc-sha256.json')]);
  const sourceSha256=sha(bytes);
  if(sourceSha256!=='6957ef2eb88b3ba8604952970f1aca1b0172f01aead27281cb3dbcbbefb6043c')
    throw Error('R06 source fixture changed');
  const hashes=JSON.parse(pins);
  if(!Object.hasOwn(hashes,variant))throw Error('Unknown R06 variant');
  const [units,arcs,numbering,face]=variant.split('-');
  const source=JSON.parse(bytes);
  const design=validateDesign({...source,cam:{...source.cam,machine,units,arcs,lineNumbers:numbering==='numbered'}});
  const setup=await machineSetupReport(design);
  if(setup.status!=='clear'){
    const error=Error('Reference panel setup blocked');
    error.issues=setup.issues;
    throw error;
  }
  const expected=face==='combined'?designProgram(design):partProgram(design,'panel',face);
  const ncSha256=sha(nc);
  if(sha(expected)!==hashes[variant]||ncSha256!==hashes[variant])
    throw Error('Program or regenerated output differs from R06');
  const identity={machineId,controller,operator,procedure,variant,sourceSha256,ncSha256,
    setupSha256:setup.designSha256};
  const reviewSha256=sha(JSON.stringify(identity));
  let status='awaiting-operator',record=null;
  if(observation!==undefined){
    fields(observation,['reviewSha256','observedAt','outcome','notes'],'observation');
    const {observedAt,outcome,notes}=observation;
    if(observation.reviewSha256!==reviewSha256)throw Error('Observation belongs to a different setup or program');
    if(!['interrupted','discrepancy','completed'].includes(outcome))throw Error('Invalid outcome');
    if(typeof observedAt!=='string'||!Number.isFinite(Date.parse(observedAt))||
        new Date(observedAt).toISOString()!==observedAt)throw Error('Expected a UTC ISO observation time');
    record={reviewSha256,observedAt,outcome,notes:label(notes,1000)};
    status=outcome==='completed'?'awaiting-independent-review':'hold';
  }
  return {format:'terratec-grbl-dry-run',version:1,...identity,reviewSha256,machine,status,
    observation:record,acceptanceComplete:false,
    scope:'Offline reference panel comparison only. No controller communication or authorization to operate.'};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    if(args.length===1&&args[0]==='--help')console.log(usage);
    else{
      if(![2,3].includes(args.length)||args.some(arg=>!arg||arg.startsWith('-'))){
        process.exitCode=2;
        throw Error(usage);
      }
      const [profile,nc,observation]=args;
      const report=await checkDryRun(JSON.parse(await readProviderFile(profile,65536,'Profile')),
        await readProviderFile(nc,1048576,'NC program'),
        observation?JSON.parse(await readProviderFile(observation,16384,'Observation')):undefined);
      console.log(JSON.stringify(report,null,2));
      if(report.status==='hold')process.exitCode=3;
    }
  }catch(error){
    console.error(JSON.stringify({status:'error',message:error.message,issues:error.issues}));
    process.exitCode??=1;
  }
}
