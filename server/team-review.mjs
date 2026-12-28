import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {reviewPair,feedback,localStatus,reviewText} from '../shared/revision-review.mjs';
import {validProjectId} from './project-store.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
function credentials(config){
  if(!config)return [];
  try{
    const list=JSON.parse(config),names=new Set(),keys=new Set();
    if(!Array.isArray(list))throw Error();
    for(const {author,role,project,sha256} of list){
      const name=project+':'+author;
      if(typeof author!=='string'||!author||author.trim()!==author||author.length>60||
        !['viewer','commenter','reviewer'].includes(role)||typeof project!=='string'||!validProjectId(project)||
        typeof sha256!=='string'||!(/^[a-f0-9]{64}$/).test(sha256)||keys.has(sha256)||names.has(name))throw Error();
      keys.add(sha256);names.add(name);
    }
    return list;
  }catch{throw Error('Invalid TERRATEC_REVIEWERS configuration');}
}
export function teamReview(dataDir,projects,config){
  const members=credentials(config);
  let tail=Promise.resolve();
  return (project,header,input)=>{
    if(!members.length)fail(503,'Team reviews are disabled on this server');
    const token=/^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(header??'')?.[1];
    const digest=token&&createHash('sha256').update(token).digest('hex');
    const member=members.find(m=>m.sha256===digest&&m.project===project);
    if(!member)fail(403,'No review access for this project');
    const {role,author}=member;
    const {from,to,id,action,key,note,expected}=input??{};
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>=to||typeof id!=='string')
      fail(400,'Choose a revision pair');
    if(action!=='Read'&&role!=='reviewer'&&!(role==='commenter'&&action==='Comment'))
      fail(403,'Action unavailable for this role');
    const run=tail.then(async()=>{
      const timeline=await projects.readTimeline(project);
      if(![from,to].every(n=>timeline.entries.some(e=>e.seq===n)))fail(409,'Save or reload project history');
      const pair=await reviewPair(timeline,from,to);
      if(id!==pair.id)fail(409,'Versions differ from saved history');
      const dir=join(dataDir,'reviews',project),file=join(dir,id+'.json');
      let rows=[];
      try{
        const data=JSON.parse(await readFile(file,'utf8'));
        if(data.id!==id||data.format!=='terratec-review-v1'||!Array.isArray(data.rows)||data.rows.length>200)throw Error();
        rows=data.rows.map(r=>feedback(pair,r));
      }catch(e){if(e.code!=='ENOENT')fail(422,'Cannot read team review');}
      if(action!=='Read'){
        if(expected!==rows.length)fail(409,'Feedback changed. Refresh before posting.');
        if(rows.length>=200)fail(409,'Review limit reached');
        let text;
        try{
          rows.push(feedback(pair,{author,action,note,key,at:new Date().toISOString()}));
          text=reviewText(pair,rows);
        }catch(e){fail(400,e.message);}
        await mkdir(dir,{recursive:true});
        const tmp=join(dir,randomUUID()+'.tmp');
        try{await writeFile(tmp,text,{mode:0o600,flag:'wx'});await rename(tmp,file);}
        finally{await rm(tmp,{force:true});}
      }
      const activity=timeline.entries.slice(-20).reverse().map(({seq,at,label,changes})=>
        ({seq,at,label:label.slice(0,120),count:changes.length}));
      const cursor=createHash('sha256').update(JSON.stringify([id,author,role,activity,rows])).digest('hex');
      if(action==='Read'&&input.cursor===cursor)return {cursor,unchanged:true};
      return {author,role,rows,activity,cursor,status:localStatus(rows).replace('Approved locally','Approved by team reviewer')};
    });
    tail=run.catch(()=>{});
    return run;
  };
}
