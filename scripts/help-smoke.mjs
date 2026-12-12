// Run against npm run dev or set STUDIO_URL to a preview server.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try {
const p=await b.newPage()
p.setDefaultTimeout(4000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.goto(process.env.STUDIO_URL || 'http://127.0.0.1:5173')
const click=t=>p.getByRole('button',{name:t,exact:true}).first().click()
await p.getByRole('button',{name:'Fit room'}).hover()
await p.getByRole('tooltip').waitFor()
await click('? Help')
await p.locator('.lesson').first().waitFor()
const links=await p.locator('.lesson').evaluateAll(nodes=>nodes.map(a=>a.hash))
assert.equal(new Set(links).size,55)
for(const link of links){
 await p.evaluate(hash=>location.hash=hash,link)
 await p.locator('.topic-title').waitFor()
 assert.ok((await p.locator('.example').innerText()).length>25)
 await click('All topics')
}
const search=p.getByRole('searchbox')
await search.fill('door')
await p.locator('a[href="#help/openings"]').click()
await p.locator('.example').waitFor()
await p.reload()
await p.locator('.example').waitFor()
assert.match(await p.locator('.example').innerText(),/0.9 m/)
await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
await click('Copy link')
assert.ok((await p.locator('.guide [role=status]').innerText()).endsWith('#help/openings'))
await click('Highlight Surfaces')
await p.locator('.guided-control').waitFor()
await p.keyboard.press('F1')
await search.fill('not-found-xyz')
await p.getByText(/Try a shorter search/).waitFor()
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
assert.deepEqual(errors,[])
} finally { await b.close() }
