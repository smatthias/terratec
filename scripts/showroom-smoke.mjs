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
const errors=[]
const input=p.getByLabel('width',{exact:true})
await input.fill('7')
await input.blur()
const popup=p.waitForEvent('popup')
await p.getByRole('link',{name:'Demo ↗'}).click()
const demo=await popup
demo.on('pageerror',e=>errors.push(e.message))
demo.setDefaultTimeout(6000)
const click=name=>demo.getByRole('button',{name,exact:true}).click()
const progress=async n=>demo.locator('progress[value="'+n+'"]').waitFor()
await progress(1)
assert.equal(await demo.getByLabel('width',{exact:true}).inputValue(),'5')
await click('Plan')
await progress(2)
await click('3D')
await click('Present')
await demo.locator('.presenting').waitFor()
await demo.waitForTimeout(500)
assert.equal(await demo.locator('.desk-window:visible').count(),0)
const canvas=demo.locator('.viewport canvas')
assert.deepEqual(await canvas.boundingBox(),{x:0,y:0,width:1500,height:1000})
if(process.env.SCREENSHOT)await demo.screenshot({path:process.env.SCREENSHOT})
await demo.keyboard.press('Escape')
await progress(3)
await click('Furniture designer')
await progress(4)
await demo.locator('.designer-stage').waitFor()
await click('Room')
await click('Project manufacturing')
await progress(5)
await click('Save project')
await demo.getByText('Project saved',{exact:false}).first().waitFor()
await progress(5)
assert.equal(await input.inputValue(),'7')
assert.deepEqual(errors,[])
console.log('Showroom smoke passed')
}finally{
 await b.close()
 await new Promise(ok=>server.close(ok))
 await rm(dataDir,{recursive:true,force:true})
}
