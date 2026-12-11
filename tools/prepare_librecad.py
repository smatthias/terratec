"""Fetch, verify and extract the pinned official test consumer without FUSE."""
import hashlib,json,os,subprocess,sys,urllib.request
from pathlib import Path
reference=json.loads(Path('fixtures/building-dxf/consumer-v1.json').read_text())
directory=Path(sys.argv[1]).resolve();directory.mkdir(parents=True,exist_ok=True)
binary=directory/'LibreCAD.AppImage'
hash=hashlib.sha256();size=0
with urllib.request.urlopen(reference['url'],timeout=30) as response,binary.open('wb') as output:
 while chunk:=response.read(1024*1024):
  size+=len(chunk)
  if size>reference['bytes']:raise RuntimeError('LibreCAD download exceeds pinned size')
  hash.update(chunk);output.write(chunk)
if size!=reference['bytes'] or hash.hexdigest()!=reference['sha256']:
 binary.unlink(missing_ok=True);raise RuntimeError('LibreCAD checksum/size mismatch; consumer was not executed')
binary.chmod(0o700)
subprocess.run([str(binary),'--appimage-extract'],cwd=directory,stdout=subprocess.DEVNULL,check=True,timeout=60)
application=directory/'squashfs-root'/'AppRun'
assert application.exists(),application
record={**reference,'checksumVerified':True,'executable':str(application)}
metadata=directory/'verified-consumer.json';metadata.write_text(json.dumps(record,indent=2)+'\n')
if os.environ.get('GITHUB_ENV'):
 with open(os.environ['GITHUB_ENV'],'a') as f:f.write(f'TERRATEC_LIBRECAD={application}\nTERRATEC_LIBRECAD_REFERENCE={metadata}\n')
print(json.dumps(record))
