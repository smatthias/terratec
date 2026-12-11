import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const same=(a,b)=>['dev','ino','size','mtimeNs','ctimeNs'].every(key=>a[key]===b[key]);
async function regularFile(path,operation){
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const before=await handle.stat({bigint:true});if(!before.isFile())throw Error('Release verification requires regular files');const result=await operation(handle,before);if(!same(before,await handle.stat({bigint:true})))throw Error('Release verification input changed while reading');return result;}finally{await handle.close();}
}
export async function hashReleaseArchive(path){
 return regularFile(path,async(handle,stat)=>{if(stat.size>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Release archive size is unsupported');const hash=createHash('sha256'),buffer=Buffer.alloc(65536);let bytes=0;for(;;){const {bytesRead}=await handle.read(buffer,0,buffer.length,null);if(!bytesRead)break;hash.update(buffer.subarray(0,bytesRead));bytes+=bytesRead;}return {sha256:hash.digest('hex'),bytes};});
}
async function checksumText(path){
 return regularFile(path,async(handle,stat)=>{if(stat.size>4096n)throw Error('Release checksum file exceeds 4 KiB');const buffer=Buffer.alloc(4097);let total=0;for(;;){const {bytesRead}=await handle.read(buffer,total,buffer.length-total,null);if(!bytesRead)break;total+=bytesRead;if(total>4096)throw Error('Release checksum file exceeds 4 KiB');}return buffer.subarray(0,total).toString('utf8');});
}
export async function verifyReleaseArchive(archivePath,checksumPath=archivePath+'.sha256'){
 const archive=resolve(archivePath),checksum=resolve(checksumPath),name=basename(archive);if(/[\r\n\\]/.test(name))throw Error('Unsupported release archive filename');
 const text=await checksumText(checksum),match=/^([a-fA-F0-9]{64}) [ *]([^\r\n]+)\r?\n?$/.exec(text);
 if(!match||match[2]!==name)throw Error('Release checksum must contain one digest for the supplied archive basename');
 const result=await hashReleaseArchive(archive);if(result.sha256!==match[1].toLowerCase())throw Error('Release archive checksum mismatch');return {status:'ok',archive,checksum,...result};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const [archive,checksum,...extra]=process.argv.slice(2);if(!archive||extra.length)throw Error('Usage: verify-release.mjs ARCHIVE [CHECKSUM_FILE]');console.log(JSON.stringify(await verifyReleaseArchive(archive,checksum)));}catch(error){console.error(error.message);process.exitCode=1;}
}
