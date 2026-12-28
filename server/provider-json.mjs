// Bound the whole provider request, including the body stream. Never echo remote
// response bodies, network exceptions or credentials into operator-facing errors.
export async function providerJson(url, options, {fetchImpl=fetch,label,timeoutMs,maxBytes}) {
  const controller=new AbortController();let reader,timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error(label+' timed out'));},timeoutMs);});
  const request=(async()=>{
    const response=await fetchImpl(url,{...options,signal:controller.signal,redirect:'error'});
    if(!response.ok)throw Error(label+' request failed (HTTP '+response.status+')');
    const declared=response.headers.get('content-length');
    if(declared!==null&&Number(declared)>maxBytes)throw Error(label+' response exceeds size limit');
    if(!response.body)throw Error(label+' returned an invalid response');
    reader=response.body.getReader();const chunks=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw Error(label+' response exceeds size limit');chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error(label+' returned an invalid response');}
  })();
  try{return await Promise.race([request,timeout]);}
  catch(error){
    const prefix=label+' ';
    if(error instanceof Error&&[prefix+'timed out',prefix+'response exceeds size limit',prefix+'returned an invalid response'].includes(error.message))throw error;
    if(error instanceof Error&&new RegExp('^'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' request failed \\(HTTP [0-9]{3}\\)$').test(error.message))throw error;
    if(controller.signal.aborted||['AbortError','TimeoutError'].includes(error?.name))throw Error(label+' timed out');
    throw Error(label+' request failed');
  }finally{clearTimeout(timer);controller.abort();if(reader)void reader.cancel().catch(()=>{});}
}
