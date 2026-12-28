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
const p=await b.newPage({viewport:{width:920,height:620}})
p.setDefaultTimeout(15000)
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const root='http://127.0.0.1:'+server.address().port
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const button=name=>p.getByRole('button',{name,exact:true})
await p.goto(root+'/?demo=living&tour=1')
await button('Pause').click()
await button('Resume').waitFor()
await button('Resume').click()
for(const shot of ['Overview','Interior','Detail','Overview']){
 await p.locator('.angles[data-moving="false"][data-shot="'+shot+'"]').waitFor()
 console.log('Arrived at',shot)
}
await button('Start tour').click()
await button('Stop').click()
await button('Start tour').click()
await button('Interior').click()
await button('Start tour').waitFor()
await p.keyboard.press('Escape')
await button('Present').click()
await button('Pause').waitFor()
await p.keyboard.press('Escape')
await p.emulateMedia({reducedMotion:'reduce'})
await p.goto(root+'/?demo=office&tour=1')
await button('Start tour').waitFor()
await button('Detail').click()
await p.locator('.angles[data-shot="Detail"][data-moving="false"]').waitFor()
await p.keyboard.press('Escape')
await button('Present').waitFor()
assert.deepEqual(errors,[])
console.log('Tour, controls, re-entry and reduced motion passed')
}finally{
 await b.close()
 await new Promise(ok=>server.close(ok))
 await rm(dataDir,{recursive:true,force:true})
}
