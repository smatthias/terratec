import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
export async function readProviderFile(path,maxBytes,label){
  const file=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);
  try{
    const stat=await file.stat();
    if(!stat.isFile()||stat.size>maxBytes)throw Error(label+' must be a regular file within its size limit');
    const bytes=Buffer.alloc(stat.size+1);let offset=0;
    while(offset<bytes.length){const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
    if(offset!==stat.size)throw Error(label+' changed size while reading');
    return bytes.subarray(0,offset).toString('utf8');
  }finally{await file.close();}
}
