import {chromium} from 'playwright'
import {makeServer} from '../server/index.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
// Run after npm run build. Pass --capture to refresh the illustrations.
const dataDir=await mkdtemp(resolve(tmpdir(),'studio-guide-'))
const server=makeServer({dataDir,staticDir:resolve('dist')})
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1500,height:1000}})
p.setDefaultTimeout(4500)
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
await p.goto('http://127.0.0.1:'+server.address().port)
const capture=process.argv.includes('--capture')
await p.getByRole('button',{name:'? Help'}).click()
const popup=p.waitForEvent('popup')
await p.getByText('Illustrated project · Room to quote').click()
const guide=await popup
await guide.waitForLoadState()
assert.equal(await guide.locator('img').count(),8)
assert.ok(await guide.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)))
for(const id of ['room','carcass','placement','batches','jobs','costs','quotes']){
 await guide.locator('section:target .next, body:not(:has(:target)) #intro .next').first().click()
 await guide.waitForURL('**#'+id)
}
await guide.close()
await p.keyboard.press('Escape')
const btn=name=>p.getByRole('button',{name,exact:true}), input=name=>p.getByLabel(name,{exact:true})
async function shot(i,l,w=600,h=330){
 if(!capture)return
 await l.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}))
 await p.mouse.move(700,980)
 await p.waitForTimeout(300)
 const r=await l.boundingBox()
 const x=Math.min(1500-w,Math.max(0,Math.round(r.x+r.width/2-w/2))),y=Math.min(1000-h,Math.max(0,Math.round(r.y+r.height/2-h/2)))
 await p.evaluate(({r,i})=>{
 let a=document.createElement('div')
 a.id='pin'
 a.style.cssText='position:fixed;z-index:999999;pointer-events:none;outline:3px solid #ffab25;border-radius:6px;left:'+r.x+'px;top:'+r.y+'px;width:'+r.width+'px;height:'+r.height+'px'
 a.innerHTML='<span style="position:absolute;'+(r.x>50?'left:-35px':'right:-35px')+';top:0;background:#ffb236;color:#172e29;font:bold 16px/28px sans-serif;text-align:center;width:28px;border-radius:50%">'+i+'</span>'
 document.body.append(a)
 },{r,i})
 await p.screenshot({path:'public/guide/'+i+'.jpg',quality:90,clip:{x,y,width:w,height:h}})
 await p.locator('#pin').evaluate(el=>el.remove())
 console.log(i)
}
for(const [k,v] of [['width','5'],['depth','4'],['Height','2.5']]){await input(k).fill(v);await input(k).blur()}
await shot(1,input('width'))
await btn('Furniture designer').click()
await shot(2,btn('New box carcass'))
await btn('New box carcass').click()
await shot(3,btn('Place in room'))
if(capture)await p.screenshot({path:'public/guide/model.jpg',quality:88,clip:{x:315,y:130,width:820,height:700}})
await btn('Place in room').click()
await shot(4,btn('Project manufacturing'))
await btn('Project manufacturing').click()
await input('Workshop job name').fill('Studio 20')
await shot(5,btn('Create workshop job'))
await btn('Create workshop job').click()
await p.getByTestId('job-record-message').filter({hasText:'Workshop job created'}).waitFor()
await input('Quote reference').fill('Q-020')
for(const l of await p.getByLabel(/sheet price$/).all())await l.fill('40')
await input('Labour hourly price').fill('60')
await input('Labour minutes per panel').fill('5')
await input('Quote markup percent').fill('10')
await shot(6,btn('Save revision quote snapshot'))
await btn('Save revision quote snapshot').click()
await p.getByTestId('job-record-message').filter({hasText:'Revision quote snapshot saved'}).waitFor()
assert.match(await p.getByTestId('saved-quote').innerText(),/165[.]00 EUR · revision 1/)
await shot(7,btn('Export printable quote'))
const download=p.waitForEvent('download')
await btn('Export printable quote').click()
assert.equal(await (await download).failure(),null)
console.log('Studio 20 walkthrough and quote export passed')
}finally{
 await b.close()
 await new Promise(ok=>server.close(ok))
 await rm(dataDir,{recursive:true,force:true})
}
