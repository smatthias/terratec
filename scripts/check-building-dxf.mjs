import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseProjectJson} from '../shared/project-json.mjs';
import {exportBuildingDxf,verifyBuildingDxf,MAX_BUILDING_DXF_BYTES} from '../shared/building-dxf.mjs';
const options={source:'fixtures/building-acceptance/source-v1.json',output:'test-results/building-dxf-compat',python:'python',consumer:process.env.TERRATEC_LIBRECAD||'librecad'};
for(let i=2;i<process.argv.length;i++){const arg=process.argv[i];if(arg==='--skip-consumer')options.skip=true;else if(['--input','--source','--output','--python','--consumer'].includes(arg)&&process.argv[i+1])options[arg.slice(2)]=process.argv[++i];else throw Error('Unknown or incomplete DXF check option: '+arg);}
const output=resolve(options.output);await mkdir(output,{recursive:true});const report={status:'running',consumer:{status:'not-run'}};let temporary;
try{
 const project=parseProjectJson(await readFile(resolve(options.source),'utf8'));let text;
 if(options.input){assert.ok((await stat(resolve(options.input))).size<=MAX_BUILDING_DXF_BYTES);text=await readFile(resolve(options.input),'utf8');}else text=exportBuildingDxf(project);
 report.sourceSha256=createHash('sha256').update(text).digest('hex');report.original=verifyBuildingDxf(project,text);const input=join(output,'export.dxf');await writeFile(input,text);
 const run=(program,args,env)=>execFileSync(program,args,{encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024,...(env?{env}:{})});
 report.independent=JSON.parse(run(options.python,['tools/check_building_dxf.py',input,output]));report.roundtrip=verifyBuildingDxf(project,await readFile(join(output,'roundtrip.dxf'),'utf8'));
 report.rejected=[];for(const name of ['changed','unitless','missing-id']){const changed=await readFile(join(output,name+'.dxf'),'utf8');assert.throws(()=>verifyBuildingDxf(project,changed));report.rejected.push(name);}
 if(!options.skip){
  temporary=await mkdtemp(join(tmpdir(),'terratec-librecad-'));const env={...process.env,QT_QPA_PLATFORM:process.env.DISPLAY?'xcb':'offscreen',XDG_RUNTIME_DIR:temporary,XDG_CONFIG_HOME:join(temporary,'config')};
  report.consumer={status:'running',...(process.env.TERRATEC_LIBRECAD_REFERENCE?{reference:JSON.parse(await readFile(process.env.TERRATEC_LIBRECAD_REFERENCE,'utf8'))}:{}),version:run(options.consumer,['dxf2pdf','--version'],env).trim(),files:[]};
  for(const name of ['export','roundtrip']){const pdf=join(output,name+'.pdf');run(options.consumer,['dxf2pdf','-c','-s','0.01','-p','420x297','-o',pdf,join(output,name+'.dxf')],env);assert.ok((await stat(pdf)).size>1000);assert.equal((await readFile(pdf)).subarray(0,4).toString(),'%PDF');
   const image=execFileSync('pdftoppm',['-scale-to','512','-mono','-singlefile',pdf],{timeout:30000,maxBuffer:2*1024*1024});const header=/^P4\s+(\d+)\s+(\d+)\s/.exec(image.subarray(0,100).toString('ascii'));assert.ok(header,'Consumer PDF raster header');const w=Number(header[1]),h=Number(header[2]),stride=Math.ceil(w/8),pixels=image.subarray(header[0].length);let count=0,minX=w,minY=h,maxX=0,maxY=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[y*stride+(x>>3)]&(128>>(x%8))){count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
   assert.ok(count>100&&count<w*h/2,'LibreCAD rendered a nonblank drawing');const width=maxX-minX+1,height=maxY-minY+1;assert.ok(width>130&&width<240&&height>35&&height<150,'Drawing remains millimetre-scaled at 1:100');report.consumer.files.push({name,pdfBytes:(await stat(pdf)).size,darkPixels:count,boundsPixels:[minX,minY,maxX,maxY],scale:0.01});
  }report.consumer.status='passed';
 }
 report.status=options.skip?'independent-passed-consumer-not-run':'passed';console.log(JSON.stringify(report));
}catch(error){report.status='failed';report.error=error.message;process.exitCode=1;console.error(error.stack??error);}
finally{if(temporary)await rm(temporary,{recursive:true,force:true});await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');}
