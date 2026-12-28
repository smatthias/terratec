import {ref,watch,onScopeDispose} from 'vue';

export function useTeamFeed(props,visible=()=>!document.hidden){
  const token=ref(''),team=ref(null),pending=ref(false),error=ref('');
  const note=ref(''),key=ref(''),action=ref('Comment'),notice=ref('');
  const opened=ref(false),auto=ref(true),conflict=ref(false);
  let request=null,disposed=false;
  function cancel(){
    request?.abort();
    request=null;
    pending.value=false;
  }
  watch([()=>props.project,()=>props.pair,token],()=>{
    cancel();
    team.value=null;conflict.value=false;
    notice.value=error.value=note.value=key.value='';action.value='Comment';
  },{flush:'sync'});
  watch(()=>props.project,()=>token.value='',{flush:'sync'});
  const timer=setInterval(()=>{
    if(opened.value&&auto.value&&team.value&&!props.busy&&visible())void sync(false,true);
  },15000);
  onScopeDispose(()=>{disposed=true;clearInterval(timer);cancel();});

  async function sync(post,background=false){
    if(disposed||!token.value||pending.value||post&&(!team.value||notice.value||conflict.value))return;
    if(request){
      if(background)return;
      cancel();
    }
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    pending.value=!background;
    try{
      const body={from:props.from,to:props.to,id:props.pair.id,action:'Read'};
      if(post)Object.assign(body,{action:action.value,note:note.value,key:key.value,expected:team.value.rows.length});
      else if(team.value)body.cursor=team.value.cursor;
      const res=await fetch('/api/projects/'+encodeURIComponent(props.project)+'/reviews',{
        method:'POST',redirect:'error',signal:controller.signal,
        headers:{Authorization:'Bearer '+token.value,'Content-Type':'application/json'},
        body:JSON.stringify(body)
      });
      const data=await res.json();
      if(request!==controller)return;
      if(!res.ok){
        if([403,404,503].includes(res.status))team.value=null;
        if(res.status===409)conflict.value=true;
        throw Error(data.error);
      }
      error.value='';conflict.value=false;
      if(data.unchanged)return;
      const previous=team.value;
      if(previous){
        const messages=[];
        if(!post&&JSON.stringify(data.rows)!==JSON.stringify(previous.rows)){
          const last=data.rows.at(-1);
          messages.push(last?last.author+' · '+last.action:'Feedback updated');
        }
        if(JSON.stringify(data.activity)!==JSON.stringify(previous.activity))
          messages.push('Saved history updated · version '+data.activity[0].seq);
        if(messages.length)notice.value=messages.join(' / ');
      }
      team.value=data;
      if(post){note.value=key.value='';action.value='Comment';}
    }catch(e){
      if(request===controller){
        error.value=controller.signal.aborted?'Review request timed out':e.message;
        if(post)conflict.value=true;
      }
    }finally{
      clearTimeout(timeout);
      if(request===controller){request=null;pending.value=false;}
    }
  }
  return {token,team,pending,error,note,key,action,opened,auto,notice,conflict,sync};
}
