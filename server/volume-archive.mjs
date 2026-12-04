import {createHash,randomUUID} from 'node:crypto';
import {lstat,readdir,readFile,mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {resolve,join,posix} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';

const FORMAT='terratec-volume-backup',MAX_BYTES=128*1024*1024,MAX_FILES=20000;
const hash=data=>createHash('sha256').update(data).digest('hex');
const fail=message=>{throw Error(message);};
function safePath(path){
 if(typeof path!=='string'||!path||path.length>4096||path.includes('\\')||path.includes(':')||path.includes('\0')||path.split('/').some(part=>!part||part==='.'||part==='..'))fail('Unsafe archive path');
 return path;
}
export function verifyVolumeArchive(bytes){
 if(bytes.length>MAX_BYTES)fail('Archive exceeds 128 MiB compressed limit');
 const archive=JSON.parse(gunzipSync(bytes,{maxOutputLength:MAX_BYTES}).toString('utf8'));
 if(archive.format!==FORMAT||archive.version!==1||!Array.isArray(archive.entries)||archive.entries.length>MAX_FILES)fail('Unsupported volume archive');
 if(archive.sha256!==hash(JSON.stringify(archive.entries)))fail('Archive checksum failed');
 const paths=new Map();let totalBytes=0;
 for(const entry of archive.entries){
  safePath(entry.path);if(paths.has(entry.path))fail('Duplicate archive path');paths.set(entry.path,entry.type);
  if(entry.type==='directory'){if(Object.keys(entry).sort().join(',')!=='path,type')fail('Invalid directory entry');continue;}
  if(entry.type!=='file'||Object.keys(entry).sort().join(',')!=='data,path,sha256,size,type'||typeof entry.data!=='string')fail('Invalid file entry');
  const data=Buffer.from(entry.data,'base64');
  if(data.toString('base64')!==entry.data||entry.size!==data.length||entry.sha256!==hash(data))fail('File checksum or size failed');
  totalBytes+=data.length;if(totalBytes>MAX_BYTES)fail('Archive exceeds data limit');
 }
 for(const entry of archive.entries){const parent=posix.dirname(entry.path);if(parent!=='.'&&paths.get(parent)!=='directory')fail('Archive parent directory missing');}
 return {entries:archive.entries,fileCount:archive.entries.filter(e=>e.type==='file').length,totalBytes,sha256:archive.sha256};
}
export async function exportVolumeArchive(root){
 if(!(await lstat(root)).isDirectory())fail('Backup source must be a real directory');
 const entries=[];let totalBytes=0;
 async function walk(directory,prefix=''){
  for(const name of (await readdir(directory)).sort()){
   const path=safePath(prefix?prefix+'/'+name:name),full=join(directory,name),stat=await lstat(full);
   if(entries.length>=MAX_FILES)fail('Too many archive entries');
   if(stat.isDirectory()){entries.push({path,type:'directory'});await walk(full,path);}
   else if(stat.isFile()){
    totalBytes+=stat.size;if(totalBytes>MAX_BYTES)fail('Backup exceeds data limit');
    const data=await readFile(full);if(data.length!==stat.size)fail('Backup source changed; stop every writer');
    entries.push({path,type:'file',size:data.length,sha256:hash(data),data:data.toString('base64')});
   }else fail('Backup source contains a symlink or special file');
  }
 }
 await walk(root);const text=JSON.stringify({format:FORMAT,version:1,sha256:hash(JSON.stringify(entries)),entries});
 if(Buffer.byteLength(text)>MAX_BYTES)fail('Backup exceeds 128 MiB expanded archive limit');
 const bytes=gzipSync(text);verifyVolumeArchive(bytes);return bytes;
}
export async function restoreVolumeArchive(root,bytes){
 // Fully verify before touching the destination. All application writers must
 // remain stopped: this is an offline restore, not a live merge transaction.
 const verified=verifyVolumeArchive(bytes);
 if(!(await lstat(root)).isDirectory())fail('Restore target must be a real directory');
 if((await readdir(root)).length)fail('Restore target must be empty');
 const staging=join(root,'.terratec-restore-'+randomUUID()),published=[];
 await mkdir(staging,{mode:0o700});
 try{
  for(const entry of verified.entries.filter(e=>e.type==='directory').sort((a,b)=>a.path.split('/').length-b.path.split('/').length))await mkdir(join(staging,entry.path),{mode:0o700});
  for(const entry of verified.entries.filter(e=>e.type==='file'))await writeFile(join(staging,entry.path),Buffer.from(entry.data,'base64'),{flag:'wx',mode:0o600});
  if((await readdir(root)).some(name=>join(root,name)!==staging))fail('Restore target changed; stop every writer');
  for(const name of await readdir(staging)){await rename(join(staging,name),join(root,name));published.push(name);}
 }catch(error){for(const name of published)await rm(join(root,name),{recursive:true,force:true});throw error;}
 finally{await rm(staging,{recursive:true,force:true});}
 return {fileCount:verified.fileCount,totalBytes:verified.totalBytes,sha256:verified.sha256};
}
async function stdinBytes(){const chunks=[];let length=0;for await(const chunk of process.stdin){length+=chunk.length;if(length>MAX_BYTES)fail('Archive exceeds 128 MiB compressed limit');chunks.push(chunk);}return Buffer.concat(chunks);}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const [command,root,...extra]=process.argv.slice(2);if(extra.length||!['export','verify','restore'].includes(command)||(command==='verify'?root!==undefined:!root))fail('Usage: volume-archive.mjs export DIRECTORY | verify | restore EMPTY_DIRECTORY');
  if(command==='export')process.stdout.write(await exportVolumeArchive(root));
  else{const bytes=await stdinBytes(),result=command==='restore'?await restoreVolumeArchive(root,bytes):verifyVolumeArchive(bytes);process.stdout.write(JSON.stringify({status:'ok',fileCount:result.fileCount,totalBytes:result.totalBytes,sha256:result.sha256})+'\n');}
 }catch(error){console.error(error.message);process.exitCode=1;}
}
