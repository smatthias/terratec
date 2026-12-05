import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export async function probeHealth(port=process.env.PORT??'3001',{timeoutMs=5000}={}){
 if(!/^\d+$/.test(String(port))||Number(port)<1||Number(port)>65535)throw Error('Healthcheck PORT must be 1–65535');
 const response=await fetch('http://127.0.0.1:'+port+'/api/health',{signal:AbortSignal.timeout(timeoutMs)});if(!response.ok)throw Error('Health endpoint returned HTTP '+response.status);const data=await response.json();if(data?.status!=='ok')throw Error('Health endpoint did not report ok');return data;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await probeHealth();}catch(e){console.error('Healthcheck: '+e.message);process.exitCode=1;}}
