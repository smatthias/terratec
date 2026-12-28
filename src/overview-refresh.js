import {ref,watch} from 'vue';

// Each workshop workspace owns a revision counter. Filters never trigger network traffic.
export function useOverview(props,revision){
  const report=ref(null),error=ref(''),loading=ref(false);
  const manual=ref(0);
  watch([()=>props.day,()=>props.jobs,revision,manual],([day],previous,cleanup)=>{
    error.value='';
    if(report.value?.day!==day)report.value=null;
    loading.value=!!day;
    if(!day){error.value='Choose a planning date';return;}
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      const limit=setTimeout(()=>controller.abort(),15000);
      try{
        const res=await fetch('/api/management?day='+encodeURIComponent(day),{signal:controller.signal});
        if(!res.ok)throw Error();
        const data=await res.json();
        if(data.day!==day)throw Error();
        if(active&&!controller.signal.aborted)report.value=data;
      }catch{
        if(active)error.value=report.value?'Refresh failed. Showing the previous snapshot.':'Management data unavailable. Try refreshing.';
      }finally{
        clearTimeout(limit);
        if(active)loading.value=false;
      }
    },previous.length?120:0);
    let active=true;
    cleanup(()=>{active=false;clearTimeout(timer);controller.abort();});
  },{immediate:true});
  return {report,error,loading,refresh:()=>manual.value++};
}
