import {hashReleaseArchive,verifyReleaseArchive} from '../server/release-checksum.mjs';
import {cp, mkdir, rm, writeFile, access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

const root=resolve(import.meta.dirname,'..');
const name=`terratec-${process.platform}-${process.arch}`;
const output=resolve(root,'release',name);
if(process.platform==='win32') throw new Error('Release packaging currently supports Linux/macOS tar archives only.');
await access(resolve(root,'dist/index.html'));
await access(resolve(root,'build/terratec-core'));
await rm(output,{recursive:true,force:true});
await mkdir(resolve(output,'build'),{recursive:true});
for(const dir of ['server','shared','dist']) await cp(resolve(root,dir),resolve(output,dir),{recursive:true,filter:source=>!source.endsWith('.test.mjs')&&!source.includes('/.vite')});
await cp(resolve(root,'build/terratec-core'),resolve(output,'build/terratec-core'));
for(const file of ['LICENSE','README.md']) await cp(resolve(root,file),resolve(output,file));
await cp(resolve(root,'docs/RECOVERY.md'),resolve(output,'RECOVERY.md'));
await writeFile(resolve(output,'package.json'),JSON.stringify({name:'terratec-release',private:true,type:'module',engines:{node:'>=22.12.0'},scripts:{start:'node start.mjs'}},null,2)+'\n');
await writeFile(resolve(output,'start.mjs'),`import {startConfiguredServer} from './server/index.mjs';
try{await startConfiguredServer({production:true});}catch(error){console.error(error.code==='EADDRINUSE'?'Startup: PORT is already in use. Stop the other service or choose another PORT.':error.message);process.exitCode=1;}
`);
await writeFile(resolve(output,'INSTALL.txt'),`Requires Node.js >=22.12.0 and a compatible ${process.platform}/${process.arch} system.\nVerify the archive against its adjacent .sha256 first (see the distributed VERIFY.txt), then extract and run: node /path/to/${name}/start.mjs\nOpen http://127.0.0.1:3001\nOptional: PORT and TERRATEC_DATA_DIR environment variables. Default data: data/ beside start.mjs.\nNo npm install, Vite or compiler required. Back up data/ before upgrading; use TERRATEC_DATA_DIR outside this folder to retain data across upgrades.\nNative binary is built for the runner platform; cross-platform installers are not included.\nSee RECOVERY.md for the included offline archive, restore-drill, inventory and retention commands. Use direct node commands; no source checkout or npm install is required.\n`);
execFileSync('tar',['-czf',resolve(root,'release',name+'.tar.gz'),'-C',resolve(root,'release'),name]);
const archive=resolve(root,'release',name+'.tar.gz'),digest=await hashReleaseArchive(archive);
await writeFile(archive+'.sha256',digest.sha256+'  '+name+'.tar.gz\n');
await verifyReleaseArchive(archive);
await cp(resolve(root,'server/release-checksum.mjs'),resolve(root,'release/verify-release.mjs'));
await writeFile(resolve(root,'release/VERIFY.txt'),`Keep the archive and its .sha256 file together and verify before extracting.\nLinux: sha256sum -c ${name}.tar.gz.sha256\nmacOS: shasum -a 256 -c ${name}.tar.gz.sha256\nNode >=22.12: node verify-release.mjs ${name}.tar.gz\nRun commands from this download directory. Stop on any verification failure.\nChecksums establish byte agreement, not authenticity or safe archive contents. Obtain artifacts and expected checksums from your trusted release channel. The standalone verifier is executable code and is not a signature.\nKeep the archive unchanged between verification and extraction. Extract into a fresh application directory; retain live data separately.\n`);
console.log(`Packaged release/${name}.tar.gz with SHA-256, standalone verifier and VERIFY.txt`);
