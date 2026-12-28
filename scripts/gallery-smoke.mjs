import {chromium} from 'playwright'
import {makeServer} from '../server/index.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dataDir=await mkdtemp(resolve(tmpdir(),'studio-guide-'))
const server=makeServer({dataDir,staticDir:resolve('dist')})
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1500,height:1000}})
p.setDefaultTimeout(4500)
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
await p.goto('http://127.0.0.1:'+server.address().port)
const root='http://127.0.0.1:'+server.address().port
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(10000)
for(const key of ['kitchen','living','office']){
 await p.goto(root+'/gallery/index.html')
 await p.locator('a[href="/?demo='+key+'"]').click()
 await p.locator('.viewport canvas').waitFor()
 await p.getByRole('button',{name:'Present',exact:true}).click()
 let previous=Buffer.alloc(0)
 for(const name of ['Overview','Interior','Detail']){
  await p.getByRole('button',{name,exact:true}).click()
  await p.mouse.move(1,1)
  await p.locator('.angles[data-moving="false"]').waitFor();await p.waitForTimeout(300)
  if(process.argv.includes('--capture'))await p.addStyleTag({content:'.angles,.exit-show{opacity:0}'})
  const frame=await p.screenshot({quality:90,type:'jpeg',path:process.argv.includes('--capture')?(name==='Overview'?'public/gallery/'+key+'.jpg':'docs/'+key+name+'.jpg'):undefined})
  assert.ok(frame.length>12000)
  assert.ok(!frame.equals(previous))
  previous=frame
  console.log(key,name)
 }
 await p.keyboard.press('Escape')
}
assert.deepEqual(errors,[])
}finally{
 await b.close()
 await new Promise(ok=>server.close(ok))
 await rm(dataDir,{recursive:true,force:true})
}
