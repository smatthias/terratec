// Run against npm run dev or set STUDIO_URL to a preview server.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try {
const p=await b.newPage()
p.setDefaultTimeout(4000)
p.on('pageerror',e=>console.log(e.message))
await p.goto(process.env.STUDIO_URL || 'http://127.0.0.1:5173')
const click=t=>p.getByRole('button',{name:t,exact:true}).first().click()
await p.getByRole('button',{name:'Fit room'}).hover()
await p.getByRole('tooltip').waitFor()
await click('? Help')
await p.fill('[aria-label="Search help"]','door')
assert.equal(await p.locator('.lesson').count(),2)
await p.keyboard.press('Escape')
for(const mode of ['room','designer']){
 if(mode==='designer'){await click('Furniture designer');await p.locator('[aria-label="Window Designs and parts"]').waitFor()}
 await p.keyboard.press('F1')
 await click('Start '+mode+' tour →')
 for(let i=0;i<(mode==='room'?7:5);i++){
 await p.locator('.guided-control').waitFor()
 assert.equal(await p.locator('.guided-control').count(),1)
 await p.locator('.coach .start').click()
 }
}
} finally { await b.close() }
