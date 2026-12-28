import {inventoryPage} from './demo-inventory.mjs';
import {maintenancePage} from './demo-maintenance.mjs';
import {nestingPage} from './demo-nesting.mjs';
import {optimizationPage} from './demo-optimization.mjs';
import {launchDemo} from './demo-server.mjs';
import {controlPlans,controlsPage} from './demo-controls.mjs';
import {businessPage} from './demo-business.mjs';
import {recoveryPage} from './demo-recovery.mjs';
import {commercialPage} from './demo-commercial.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {verifyReleaseArchive} from '../server/release-checksum.mjs';
import * as THREE from 'three';
import {fitCamera} from '../src/room-scene.js';
import {downloadSlot,trackDownloads} from './browser-downloads.mjs';
import {buildingDxfBrowser} from './building-dxf-browser.mjs';
import {buildingAcceptanceBrowser} from './building-acceptance-browser.mjs';
import {geometryBoundariesBrowser} from './geometry-boundaries-browser.mjs';
import {furnitureLifecycle} from './furniture-lifecycle-browser.mjs';
import {generateDemo} from './demo-seed.mjs';
import {lifecyclePage} from './demo-lifecycle.mjs';
import {launchChromium} from './launch-browser.mjs';

const temporary=await mkdtemp(join(tmpdir(),'terratec-package-browser-')),name=`terratec-${process.platform}-${process.arch}`,archive=resolve('release',name+'.tar.gz'),installation=join(temporary,name),dataDir=join(temporary,'external-data');
const evidence={status:'running',runtime:{platform:process.platform,architecture:process.arch,node:process.version},phases:[],scope:'Focused Chromium single-origin smoke against the checksum-verified extracted package: geometry, project save/load, furniture edit/placement/linked-resize and rejection guards, JSON download, clean-context persistence after process restart and responsive screenshots. The separate production-source browser suite remains broader; no historical binaries or public hosting are tested.'};
let browser,context,page,child,base,port,logs='';
const errors=[],unexpectedOrigins=[],assetRequests=[],apiRequests=[];
async function stop(){if(!child||!child.pid||child.exitCode!==null||child.signalCode!==null)return;const exited=once(child,'exit'),timer=setTimeout(()=>child.kill('SIGKILL'),5000);child.kill();try{await exited;}finally{clearTimeout(timer);}}
async function start(){
 child=spawn(process.execPath,[join(installation,'start.mjs')],{cwd:tmpdir(),env:{...process.env,NODE_ENV:'production',PORT:String(port),TERRATEC_HOST:'127.0.0.1',TERRATEC_DATA_DIR:dataDir,TERRATEC_CORE:join(installation,'build/terratec-core'),TERRATEC_STATIC_DIR:join(installation,'dist')},stdio:['ignore','pipe','pipe']});
 let spawnError;child.on('error',error=>spawnError=error);child.stdout.on('data',chunk=>logs=(logs+chunk).slice(-20000));child.stderr.on('data',chunk=>logs=(logs+chunk).slice(-20000));
 const deadline=Date.now()+15000;while(Date.now()<deadline){if(spawnError)throw spawnError;if(child.exitCode!==null)throw Error('Packaged server stopped: '+logs);try{const response=await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)});if(logs.includes('TerraTec:')&&response.ok&&(await response.json()).status==='ok')return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Packaged server startup timed out: '+logs);
}
async function newPage(){
 context=await browser.newContext({viewport:{width:1920,height:1080},acceptDownloads:true});
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(['http:','https:'].includes(url.protocol)&&url.origin!==base){unexpectedOrigins.push(url.href);await route.abort();}else await route.continue();});
 page=await context.newPage();trackDownloads(page);page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{const url=new URL(request.url());if(url.origin===base&&url.pathname.startsWith('/assets/'))assetRequests.push(url.pathname);if(url.origin===base&&url.pathname.startsWith('/api/'))apiRequests.push({path:url.pathname,method:request.method()});});page.on('response',response=>{if(response.url().startsWith(base+'/assets/')&&response.status()>=400)errors.push('Asset '+response.status()+': '+response.url());});
 const navigation=await page.goto(base);assert.equal(navigation.status(),200);await page.locator('canvas').waitFor({state:'visible'});
}
async function clickResponse(button,path,method){const [response]=await Promise.all([page.waitForResponse(response=>response.url()===base+path&&response.request().method()===method),button.click()]);assert.ok(response.ok(),await response.text());return response.json();}
async function exportProject(){await downloadSlot(page);const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export JSON',exact:true}).click()]);const stream=await download.createReadStream();assert.ok(stream);let text='';for await(const chunk of stream)text+=chunk.toString();return JSON.parse(text);}
try{
 const verified=await verifyReleaseArchive(archive);evidence.archiveSha256=verified.sha256;execFileSync('tar',['-xzf',archive,'-C',temporary]);await assert.rejects(stat(join(installation,'node_modules')),{code:'ENOENT'});await assert.rejects(stat(join(installation,'.git')),{code:'ENOENT'});
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));port=probe.address().port;await new Promise(r=>probe.close(r));base='http://127.0.0.1:'+port;evidence.origin=base;await start();
 try{browser=await launchChromium(['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);}catch(error){error.code='BROWSER_UNAVAILABLE';throw error;}
 evidence.runtime.chromium=browser.version();
 const clock=await browser.newPage();
 try{
   const {manifest}=await generateDemo({scenario:'lifecycle'});
   await clock.setContent(lifecyclePage(manifest.lifecycle));
   assert.equal(await clock.locator('#delivered').textContent(),'0');
   await clock.locator('#finish').click();
   assert.equal(await clock.locator('#delivered').textContent(),'10');
   assert.equal(await clock.locator('#backlog').textContent(),'2');
   assert.equal(await clock.locator('#repaired').textContent(),'3');
   assert.equal(await clock.locator('#jobs article').count(),12);
   await clock.locator('#attention').check();
   assert.equal(await clock.locator('#jobs article').count(),3);
   await clock.locator('#attention').uncheck();
   await clock.locator('#reset').click();
   assert.equal(await clock.locator('#sheets').textContent(),'0');
   await clock.locator('#next').click();
   assert.match(await clock.locator('#jobs').textContent(),/Machining/);
   const salesDemo=await generateDemo({scenario:'commercial'});
   await clock.setContent(commercialPage(salesDemo.manifest.commercial));
   assert.equal(await clock.locator('#normal').isVisible(),true);
   await clock.locator('#stress').check();
   assert.equal(await clock.locator('#normal').isVisible(),false);
   assert.equal(await clock.locator('#delayed').isVisible(),true);
   await clock.locator('#arrears').check();
   assert.equal(await clock.locator('#arrears ~ .scroll tbody tr:visible').count(),2);
   const drill=await generateDemo({scenario:'recovery'});
   await clock.setContent(recoveryPage(drill.manifest.recovery));
   assert.equal(await clock.locator('progress:visible').count(),9);
   await clock.locator('summary').click();
   assert.equal(await clock.locator('details p:visible').count(),9);
   await clock.locator('#open').check();
   assert.equal(await clock.locator('progress:visible').count(),1);
   const businessDemo=await generateDemo({scenario:'business'});
   await clock.setContent(businessPage(businessDemo.manifest));
   assert.equal(await clock.locator('details:visible').count(),12);
   await clock.locator('details summary').first().click();
   assert.match(await clock.locator('details[open] ol').textContent(),/Customer enquiry/);
   await clock.locator('#pending').check();
   assert.equal(await clock.locator('details:visible').count(),7);
   await clock.setContent(controlsPage(await controlPlans(businessDemo.manifest)));
   const value=id=>clock.locator('#'+id).textContent();
   assert.equal(await value('orders'),'9');
   await clock.locator('#load').selectOption('50');
   await clock.locator('#mode').selectOption('machine');
   await clock.locator('#minutes').selectOption('360');
   await clock.locator('#finish').click();
   assert.equal(await value('delivered'),'18');
   const collected=await value('received');
   await clock.locator('#delay').selectOption('30');
   assert.notEqual(await value('received'),collected);
   await clock.locator('#deposit').selectOption('75');
   await clock.locator('#mode').selectOption('none');
   assert.ok(await clock.locator('#minutes').isDisabled());
   await clock.locator('#production').click();
   assert.equal(await value('delivered'),'27');
   await clock.locator('#reset').click();
   assert.equal(await value('orders'),'9');
   assert.equal(await value('delivered'),'0');
   assert.equal(await clock.locator('#deposit').inputValue(),'30');
   await clock.locator('#speed').selectOption('360');
   const initialTime=await value('clock');
   await clock.locator('#play').click();
   await clock.waitForFunction(t=>document.getElementById('clock').textContent!==t,initialTime);
   await clock.locator('#restart').click();
   assert.equal(await value('clock'),initialTime);
   const optimized=await generateDemo({scenario:'optimize',count:50});
   await clock.setContent(optimizationPage(optimized.manifest.optimization));
   assert.match(await clock.locator('article').last().textContent(),/32 \/ 50 fully booked/);
   await clock.locator('#risk').check();
   assert.equal(await clock.locator('details:visible').count(),4);
   await clock.locator('details:visible summary').first().click();
   assert.equal(await clock.locator('details[open] ul').count(),2);
   const nestingDemo=await generateDemo({scenario:'nesting',count:50});
   await clock.setContent(nestingPage(nestingDemo.manifest.nesting));
   assert.equal(await clock.locator('#sheets').textContent(),'283 → 234');
   await clock.locator('#grain').check();
   assert.equal(await clock.locator('#sheets').textContent(),'284 → 243');
   await clock.locator('#group').selectOption('1');
   assert.ok(await clock.locator('#chosen svg').count()>0);
   assert.equal(await clock.locator('#baseline rect').count(),await clock.locator('#chosen rect').count());
   const maintenance=await generateDemo({scenario:'maintenance',count:50});
   await clock.setContent(maintenancePage(maintenance.manifest.maintenance));
   for(const [filter,n] of [['all',30],['visit',4],['missing',6],['open',7]]){
     await clock.locator('#filter').selectOption(filter);
     assert.equal(await clock.locator('#machines article:visible').count(),n);
   }
   const inventoryDemo=await generateDemo({scenario:'inventory',count:50});
   await clock.setContent(inventoryPage(inventoryDemo.manifest.inventory));
   assert.equal(await clock.locator('#issued').textContent(),'283');
   await clock.locator('#policy').selectOption('cheapest');
   assert.equal(await clock.locator('#backlog').textContent(),'164');
   await clock.locator('#short').check();
   assert.equal(await clock.locator('#stockList details:not(.risk)').count(),0);
   await clock.locator('#resetPlan').click();
   assert.equal(await clock.locator('#policy').inputValue(),'timely');
   assert.equal(await clock.locator('#short').isChecked(),false);
   assert.equal(await clock.locator('#backlog').textContent(),'0');
   await clock.locator('#delay').selectOption('2');
   assert.equal(await clock.locator('#backlog').textContent(),'189');
   await clock.locator('#day').press('End');
   assert.equal(await clock.locator('#backlog').textContent(),'0');
   assert.equal(await clock.locator('#late').textContent(),'196');
   const validationDemo=await launchDemo({scenario:'business'});
   try{
     await clock.goto(validationDemo.url+'/validation.html');
     assert.equal(await clock.locator('article.pass').count(),6);
     assert.equal(await clock.locator('#stages article:visible').count(),6);
     await clock.locator('#open').uncheck();
     assert.equal(await clock.locator('#stages article:visible').count(),18);
     const [download]=await Promise.all([clock.waitForEvent('download'),clock.locator('a[download]').click()]);
     assert.equal(JSON.parse(await readFile(await download.path(),'utf8')).passed,true);
   }finally{await validationDemo.close();}
 }finally{await clock.close();}
 await newPage();const calculate=()=>clickResponse(page.getByRole('button',{name:/^Calculate geometry/}),'/api/geometry','POST');assert.equal((await calculate()).area,24);await page.getByText('24.00 m²',{exact:true}).waitFor();await page.getByLabel('Project name',{exact:true}).fill('Packaged browser studio');
 const record=await clickResponse(page.getByRole('button',{name:'Save project',exact:true}),'/api/projects','POST');await page.getByText('Project saved',{exact:true}).waitFor();assert.equal(record.project.name,'Packaged browser studio');
 await page.getByLabel('width',{exact:true}).fill('8');await clickResponse(page.getByRole('button',{name:'Open saved',exact:true}),'/api/projects/'+record.id,'GET');await page.getByText('Saved project opened',{exact:true}).waitFor();assert.equal(await page.getByLabel('width',{exact:true}).inputValue(),'6');
 await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:'New box carcass',exact:true}).click();await page.locator('footer').getByText('Box carcass design created',{exact:false}).waitFor();
 const fieldChange=async(name,value,message)=>{const field=page.getByLabel(name,{exact:true});await field.fill(value);await field.dispatchEvent('change');if(message)await page.locator('.taskbar-message').filter({hasText:message}).waitFor();};
 await fieldChange('Design name','Workflow cabinet','Design renamed');await page.getByRole('list',{name:'Parts',exact:true}).locator(':scope > li > button').filter({hasText:'Left side'}).click();await fieldChange('Part name','Workflow left panel','Part updated');await page.getByLabel('Part material',{exact:true}).selectOption('oak');await fieldChange('Length mm','620','Part updated');
 const edited=await exportProject(),design=edited.furnitureDesigns.find(d=>d.name==='Workflow cabinet'),left=design.parts.find(part=>part.name==='Workflow left panel');assert.equal(left.material,'oak');assert.equal(left.length,620);
 await page.getByRole('button',{name:/^Place in room/}).click();await page.locator('.taskbar-message').filter({hasText:'Placed “Workflow cabinet” in the room'}).waitFor();const firstPlacement=await exportProject(),placed=firstPlacement.room.furniture.find(item=>item.type==='design'&&item.designId===design.id);assert.ok(placed);assert.deepEqual([placed.width,placed.depth,placed.height],[.6,.62,.72]);
 await page.getByLabel('Placed design name',{exact:true}).fill('Placed workflow cabinet');await page.getByLabel('Placed design x',{exact:true}).fill('0.5');await page.getByLabel('Placed design z',{exact:true}).fill('0.25');await page.getByLabel('Placed design rotation',{exact:true}).fill('90');await page.getByRole('button',{name:'Apply placed design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Placed design updated'}).waitFor();const moved=await exportProject(),movedItem=moved.room.furniture.find(item=>item.id===placed.id);assert.deepEqual([movedItem.name,movedItem.x,movedItem.z,movedItem.rotation],['Placed workflow cabinet',.5,.25,90]);
 await page.getByLabel('Placed design x',{exact:true}).fill('100');await page.getByRole('button',{name:'Apply placed design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'must fit inside the room'}).waitFor();assert.deepEqual(await exportProject(),moved);await page.getByLabel('Placed design x',{exact:true}).fill('0.5');await page.getByRole('button',{name:'Apply placed design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Placed design updated'}).waitFor();
 await page.getByRole('button',{name:'Edit design',exact:true}).click();assert.equal(await page.getByLabel('Design name',{exact:true}).inputValue(),'Workflow cabinet');await page.getByRole('list',{name:'Parts',exact:true}).locator(':scope > li > button').filter({hasText:'Workflow left panel'}).click();await fieldChange('Length mm','780','Part updated');const resized=await exportProject(),resizedItem=resized.room.furniture.find(item=>item.id===placed.id);assert.deepEqual([resizedItem.width,resizedItem.depth,resizedItem.height,resizedItem.x,resizedItem.z,resizedItem.rotation],[.6,.78,.72,.5,.25,90]);assert.equal(resized.furnitureDesigns.find(d=>d.id===design.id).parts.find(part=>part.id===left.id).material,'oak');
 await fieldChange('Width mm','3000','taller than the room');assert.deepEqual(await exportProject(),resized);assert.equal(await page.getByLabel('Width mm',{exact:true}).inputValue(),'720');await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();
 evidence.furnitureWorkflow={designId:design.id,partId:left.id,placedId:placed.id,material:'oak',partLengthMm:780,footprintMetres:{width:.6,depth:.78,height:.72},positionMetres:{x:.5,z:.25},rotationDegrees:90,rejectedMovePreservedProject:true,rejectedDesignEditPreservedProject:true};evidence.phases.push('furniture part/material editing, placement/transforms, linked resize and rejected edits');
 // The shared design is placed independently in a second room. Edits from the
 // first room must update both copies or reject the entire change.
 await page.getByLabel('New room name',{exact:true}).fill('Workflow kitchen');await page.getByRole('button',{name:'Add room',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Room added'}).waitFor();
 const secondRoomId=await page.getByLabel('Active room',{exact:true}).inputValue();await fieldChange('Height','1');
 await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:/^Place in room/}).click();await page.locator('.taskbar-message').filter({hasText:'Placed “Workflow cabinet” in the room'}).waitFor();
 const twoRooms=await exportProject(),secondPlaced=twoRooms.room.furniture.find(item=>item.designId===design.id);assert.ok(secondPlaced);assert.notEqual(secondPlaced.id,placed.id);const secondTransform=[secondPlaced.x,secondPlaced.z,secondPlaced.rotation];
 await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByLabel('Furniture item',{exact:true}).selectOption(placed.id);await page.getByRole('button',{name:'Copy furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Copied 1 item'}).waitFor();await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:'Place in room (2 in project)',exact:true}).waitFor();
 await page.getByRole('list',{name:'Parts',exact:true}).locator(':scope > li > button').filter({hasText:'Workflow left panel'}).click();await fieldChange('Length mm','900','Part updated');const sharedResize=await exportProject();
 assert.equal(sharedResize.activeRoomId,'room-1');assert.equal(sharedResize.rooms.length,2);for(const entry of sharedResize.rooms)assert.equal(entry.room.furniture.find(item=>item.designId===design.id).depth,.9);assert.deepEqual(sharedResize.room,sharedResize.rooms.find(entry=>entry.id==='room-1').room);
 await fieldChange('Width mm','1200','Room “Workflow kitchen”');await page.locator('.taskbar-message').filter({hasText:'taller than the room'}).waitFor();assert.deepEqual(await exportProject(),sharedResize);assert.equal(await page.getByLabel('Width mm',{exact:true}).inputValue(),'720');
 await page.getByRole('button',{name:'Delete design',exact:true}).click();await page.getByRole('button',{name:'Confirm delete design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'2 placements across the project'}).waitFor();assert.deepEqual(await exportProject(),sharedResize);
 await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption(secondRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByLabel('Furniture item',{exact:true}).selectOption(secondPlaced.id);const secondView=await exportProject();assert.deepEqual([secondView.room.furniture[0].x,secondView.room.furniture[0].z,secondView.room.furniture[0].rotation],secondTransform);
 await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();
 evidence.multiRoomWorkflow={secondRoomId,secondPlacementId:secondPlaced.id,sharedDepthMetres:.9,inactiveRoomRejectionPreservedProject:true,deletionGuardPreservedProject:true};evidence.phases.push('two-room shared resize, inactive-room atomic rejection, all-room placement count and deletion guard');
 // The clipboard still holds the pre-resize .78 m snapshot. Paste must use
 // the current .9 m design and leave both rooms untouched on rejection.
 await page.getByLabel('New room name',{exact:true}).fill('Workflow store');await page.getByRole('button',{name:'Add room',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Room added'}).waitFor();const rejectedRoomId=await page.getByLabel('Active room',{exact:true}).inputValue();await fieldChange('Height','0.5');const beforeRejectedPaste=await exportProject();
 await page.getByRole('button',{name:'Paste furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'taller than the room'}).waitFor();assert.deepEqual(await exportProject(),beforeRejectedPaste);
 await page.getByLabel('Active room',{exact:true}).selectOption(secondRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByRole('button',{name:'Paste furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Pasted 1 item'}).waitFor();const copiedProject=await exportProject(),copiedItem=copiedProject.room.furniture.find(item=>item.id!==secondPlaced.id);assert.ok(copiedItem);assert.deepEqual([copiedItem.designId,copiedItem.depth,copiedItem.rotation,copiedItem.name],[design.id,.9,90,'Placed workflow cabinet (copy)']);assert.equal(copiedProject.rooms.find(entry=>entry.id==='room-1').room.furniture.length,1);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.equal((await exportProject()).room.furniture.length,1);await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),copiedProject);
 await page.getByLabel('Furniture item',{exact:true}).selectOption(copiedItem.id);await page.getByRole('button',{name:'Cut furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Cut 1 item'}).waitFor();const cutProject=await exportProject();assert.equal(cutProject.room.furniture.length,1);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),copiedProject);await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),cutProject);
 await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();const beforeMovePaste=await exportProject();await page.getByRole('button',{name:'Paste furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Pasted 1 item'}).waitFor();const movedProject=await exportProject(),movedCopy=movedProject.room.furniture.find(item=>item.id!==placed.id);assert.ok(movedCopy);assert.notEqual(movedCopy.id,copiedItem.id);assert.deepEqual([movedCopy.designId,movedCopy.depth,movedCopy.rotation,movedCopy.name],[design.id,.9,90,copiedItem.name]);assert.equal(movedProject.rooms.find(entry=>entry.id===secondRoomId).room.furniture.length,1);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),beforeMovePaste);await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),movedProject);
 evidence.clipboardWorkflow={rejectedRoomId,copiedId:copiedItem.id,movedId:movedCopy.id,resolvedCurrentDesignDepth:.9,independentRoomUndoRedo:true,rejectedPastePreservedProject:true};evidence.phases.push('stale-design cross-room copy, rejected paste without mutation, cut/paste move and independent room undo/redo');
 // Place a real cabinet alongside the linked designs, then copy the mixed
 // selection into the empty store using actual Plan canvas clicks.
 const clickPlanWorld=async(x,z,options={})=>{await page.getByRole('button',{name:'Fit room',exact:true}).click();const room=(await exportProject()).room,canvas=page.locator('canvas'),rect=await canvas.boundingBox(),camera=new THREE.OrthographicCamera();fitCamera(camera,room,rect.width/rect.height,'Plan');const point=new THREE.Vector3(x,0,z).project(camera);await canvas.click({position:{x:(point.x+1)*rect.width/2,y:(1-point.y)*rect.height/2},...options});};
 await page.getByRole('button',{name:'Place cabinet',exact:true}).click();await clickPlanWorld(-1.5,0);await page.locator('.taskbar-message').filter({hasText:'Cabinet added'}).waitFor();await page.getByRole('button',{name:'Select all furniture',exact:true}).click();await page.getByRole('button',{name:'Copy furniture',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Copied 3 items'}).waitFor();const mixedSource=(await exportProject()).room.furniture;assert.equal(mixedSource.filter(item=>item.type==='cabinet').length,1);
 await page.getByLabel('Active room',{exact:true}).selectOption(rejectedRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await fieldChange('Height','2.8');const emptyStore=await exportProject();
 await page.getByRole('button',{name:'Paste in Plan',exact:true}).click();await clickPlanWorld(2.9,0);await page.locator('.taskbar-message').filter({hasText:'Cannot paste here'}).waitFor();assert.deepEqual(await exportProject(),emptyStore);assert.equal(await page.getByRole('button',{name:'Paste in Plan',exact:true}).getAttribute('aria-pressed'),'true');await page.keyboard.press('Escape');await page.locator('.taskbar-message').filter({hasText:'Paste placement cancelled'}).waitFor();assert.deepEqual(await exportProject(),emptyStore);
 await page.getByRole('button',{name:'Paste in Plan',exact:true}).click();await clickPlanWorld(0,0);await page.locator('.taskbar-message').filter({hasText:'Pasted 3 items'}).waitFor();assert.equal(await page.getByRole('button',{name:'Paste in Plan',exact:true}).getAttribute('aria-pressed'),'false');const mixedPlaced=await exportProject(),mixedItems=mixedPlaced.room.furniture;assert.equal(mixedItems.length,3);const delta={x:mixedItems[0].x-mixedSource[0].x,z:mixedItems[0].z-mixedSource[0].z};for(let i=0;i<mixedItems.length;i++){assert.notEqual(mixedItems[i].id,mixedSource[i].id);assert.deepEqual([mixedItems[i].type,mixedItems[i].rotation,mixedItems[i].designId],[mixedSource[i].type,mixedSource[i].rotation,mixedSource[i].designId]);assert.ok(Math.abs(mixedItems[i].x-mixedSource[i].x-delta.x)<1e-8);assert.ok(Math.abs(mixedItems[i].z-mixedSource[i].z-delta.z)<1e-8);}assert.deepEqual(mixedPlaced.rooms.find(entry=>entry.id==='room-1').room.furniture,mixedSource);
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),emptyStore);await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),mixedPlaced);
 // The copied cabinet will rotate into this obstacle. Deselect only the
 // obstacle through Ctrl-click so the original mixed group rotates rigidly.
 await page.getByRole('button',{name:'Place cabinet',exact:true}).click();await clickPlanWorld(0,1.5);await page.locator('.taskbar-message').filter({hasText:'Cabinet added'}).waitFor();await page.getByRole('button',{name:'Select all furniture',exact:true}).click();await clickPlanWorld(0,1.5,{modifiers:['Control']});await page.getByTestId('furniture-selection').filter({hasText:'3 selected'}).waitFor();const beforeCollision=await exportProject();
 await page.getByRole('button',{name:'Rotate +90°',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'overlap'}).waitFor();assert.deepEqual(await exportProject(),beforeCollision);await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),mixedPlaced,'rejected rotation did not add an undo entry');
 await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),beforeCollision);await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),mixedPlaced);await page.getByRole('button',{name:'Select all furniture',exact:true}).click();
 await page.getByRole('button',{name:'Rotate +90°',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Rotated 3 items by +90°'}).waitFor();const mixedRotated=await exportProject();for(let i=0;i<mixedItems.length;i++){const old=mixedItems[i],next=mixedRotated.room.furniture[i];assert.ok(Math.abs(next.x-old.z)<1e-8);assert.ok(Math.abs(next.z+old.x)<1e-8);assert.equal(next.rotation,(old.rotation+90)%360);assert.deepEqual([next.id,next.type,next.designId,next.name,next.width,next.depth,next.height],[old.id,old.type,old.designId,old.name,old.width,old.depth,old.height]);}assert.deepEqual(mixedRotated.rooms.filter(entry=>entry.id!==rejectedRoomId),mixedPlaced.rooms.filter(entry=>entry.id!==rejectedRoomId));
 await page.getByRole('button',{name:'Undo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit undone'}).waitFor();assert.deepEqual(await exportProject(),mixedPlaced);await page.getByRole('button',{name:'Redo',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Geometry edit redone'}).waitFor();assert.deepEqual(await exportProject(),mixedRotated);
 evidence.rotationWorkflow={groupIds:mixedItems.map(item=>item.id),collisionRejectionPreservedProject:true,rejectionDidNotConsumeHistory:true,quarterTurnVerified:true,undoRedoVerified:true};evidence.phases.push('mixed-group collision rejection, obstacle undo/redo recovery, rigid quarter turn and rotation history');
 evidence.mixedPlanWorkflow={roomId:rejectedRoomId,items:mixedItems.map(item=>({id:item.id,type:item.type,designId:item.designId})),rejectionAndCancellationPreservedProject:true,rigidTranslationPreserved:true,undoRedoVerified:true};evidence.phases.push('mixed cabinet/design Plan clicks, boundary rejection, Escape cancellation, rigid group translation and undo/redo');await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByRole('button',{name:'3D',exact:true}).click();
 // Design history remains available across perspective and room switches.
 // Block redo from another room, then repair that room and retry the same step.
 await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByLabel('Furniture design',{exact:true}).selectOption(design.id);await page.getByRole('list',{name:'Parts',exact:true}).locator(':scope > li > button').filter({hasText:'Workflow left panel'}).click();await fieldChange('Width mm','900','Part updated');const tallerHistory=await exportProject();for(const entry of tallerHistory.rooms)for(const item of entry.room.furniture.filter(item=>item.designId===design.id))assert.equal(item.height,.9);
 await page.getByRole('button',{name:'Undo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Design edit undone'}).waitFor();const beforeBlockedRedo=await exportProject();for(const entry of beforeBlockedRedo.rooms)for(const item of entry.room.furniture.filter(item=>item.designId===design.id))assert.equal(item.height,.72);
 await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption(secondRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await fieldChange('Height','0.8');await page.getByRole('button',{name:'Furniture designer',exact:true}).click();const blockedRedoSource=await exportProject();await page.getByRole('button',{name:'Redo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Room “Workflow kitchen”'}).waitFor();assert.deepEqual(await exportProject(),blockedRedoSource);assert.equal(await page.getByRole('button',{name:'Redo design',exact:true}).isEnabled(),true);assert.equal(await page.getByLabel('Width mm',{exact:true}).inputValue(),'720');
 await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await fieldChange('Height','1');await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:'Redo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Design edit redone'}).waitFor();const retriedHistory=await exportProject();assert.deepEqual(retriedHistory,tallerHistory);assert.equal(await page.getByLabel('Width mm',{exact:true}).inputValue(),'900');
 await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption(rejectedRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:'Undo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Design edit undone'}).waitFor();for(const entry of (await exportProject()).rooms)for(const item of entry.room.furniture.filter(item=>item.designId===design.id))assert.equal(item.height,.72);await page.getByRole('button',{name:'Redo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Design edit redone'}).waitFor();const historyFinished=await exportProject();for(const entry of historyFinished.rooms)for(const item of entry.room.furniture.filter(item=>item.designId===design.id))assert.equal(item.height,.9);
 // The opposite direction must retain its cursor as well: shrink the design,
 // lower the other room, reject undo, repair and retry that exact undo step.
 await fieldChange('Width mm','720','Part updated');await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption(secondRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await fieldChange('Height','0.8');await page.getByRole('button',{name:'Furniture designer',exact:true}).click();const blockedUndoSource=await exportProject();await page.getByRole('button',{name:'Undo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Room “Workflow kitchen”'}).waitFor();assert.deepEqual(await exportProject(),blockedUndoSource);assert.equal(await page.getByRole('button',{name:'Undo design',exact:true}).isEnabled(),true);
 await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await fieldChange('Height','1');await page.getByLabel('Active room',{exact:true}).selectOption(rejectedRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByRole('button',{name:'Undo design',exact:true}).click();await page.locator('.taskbar-message').filter({hasText:'Design edit undone'}).waitFor();assert.deepEqual(await exportProject(),historyFinished);
 evidence.designHistoryWorkflow={designId:design.id,blockedRedoPreservedProjectAndCursor:true,blockedUndoPreservedProjectAndCursor:true,retryRestoredSameSnapshot:true,roomSwitchUndoRedo:true};evidence.phases.push('shared-design undo/redo across rooms, inactive-room redo rejection and same-step retry');await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();
 const saved=await clickResponse(page.getByRole('button',{name:'Save project',exact:true}),'/api/projects/'+record.id,'PUT');await page.getByText('Project saved',{exact:true}).waitFor();assert.equal(saved.project.furnitureDesigns.length,(record.project.furnitureDesigns?.length??0)+1);await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();assert.deepEqual(await exportProject(),saved.project);
 assert.deepEqual(JSON.parse(await readFile(join(dataDir,'projects',record.id+'.json'),'utf8')),saved);assert.ok(assetRequests.some(path=>/\/assets\/index-[^/]+\.js$/.test(path)));await page.evaluate(()=>document.fonts.ready);assert.equal(await page.evaluate(()=>[...document.fonts].some(face=>face.family.includes('DM Sans Variable')&&face.status==='loaded')),true,'Packaged font face is loaded');assert.ok(assetRequests.some(path=>path.endsWith('.woff2')),'Font loaded from packaged assets');
 assert.ok(assetRequests.some(path=>/DesignerWorkspace-/.test(path)),'Designer loaded from packaged lazy assets');assert.ok(!assetRequests.some(path=>path.includes('/@vite/')||path.includes('/src/')));
 evidence.phases.push('packaged UI geometry, save/load, lazy designer and JSON export');await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/package-browser-desktop.png'});
 await context.close();context=null;page=null;await stop();logs='';await start();await newPage();await page.getByLabel('Saved projects',{exact:true}).selectOption(record.id);const reopened=await clickResponse(page.getByRole('button',{name:'Open saved',exact:true}),'/api/projects/'+record.id,'GET');await page.getByText('Saved project opened',{exact:true}).waitFor();await page.getByLabel('Furniture item',{exact:true}).selectOption(placed.id);assert.equal(await page.getByLabel('Placed design name',{exact:true}).inputValue(),'Placed workflow cabinet');assert.equal(await page.getByLabel('Placed design x',{exact:true}).inputValue(),'0.5');assert.equal(await page.getByLabel('Placed design z',{exact:true}).inputValue(),'0.25');assert.equal(await page.getByLabel('Placed design rotation',{exact:true}).inputValue(),'90');assert.deepEqual(reopened,saved);const reloadedItem=reopened.project.room.furniture.find(item=>item.id===placed.id);assert.deepEqual([reloadedItem.designId,reloadedItem.depth,reloadedItem.x,reloadedItem.z,reloadedItem.rotation],[design.id,.9,.5,.25,90]);assert.equal(await page.getByLabel('Project name',{exact:true}).inputValue(),'Packaged browser studio');assert.deepEqual(await exportProject(),saved.project);assert.equal((await calculate()).area,24);
 await page.getByLabel('Active room',{exact:true}).selectOption(secondRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByLabel('Furniture item',{exact:true}).selectOption(secondPlaced.id);const restartedSecond=await exportProject();assert.equal(restartedSecond.room.furniture[0].depth,.9);assert.deepEqual([restartedSecond.room.furniture[0].x,restartedSecond.room.furniture[0].z,restartedSecond.room.furniture[0].rotation],secondTransform);await page.getByLabel('Active room',{exact:true}).selectOption(rejectedRoomId);await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();assert.deepEqual((await exportProject()).room,historyFinished.rooms.find(entry=>entry.id===rejectedRoomId).room);await page.getByLabel('Active room',{exact:true}).selectOption('room-1');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();
 await page.getByRole('button',{name:'Furniture designer',exact:true}).click();await page.getByLabel('Furniture design',{exact:true}).selectOption(design.id);assert.equal(await page.getByRole('button',{name:'Undo design',exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Redo design',exact:true}).isDisabled(),true);await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();
 evidence.phases.push('fresh browser context reloads persisted project and furniture design after process restart');await page.setViewportSize({width:390,height:844});const canvas=await page.locator('canvas').boundingBox();assert.ok(canvas&&canvas.width>0&&canvas.height>0);await page.screenshot({path:'test-results/package-browser-mobile.png',fullPage:true});
 // R02 is isolated from the earlier workflow by a new browser context and an
 // imported, versioned acceptance fixture. The second restart verifies its data.
 await context.close();context=null;await newPage();const lifecycle=await furnitureLifecycle({page,fixture:resolve('fixtures/acceptance/local-workshop-v1.json'),exportProject,clickResponse});await context.close();context=null;await stop();logs='';await start();await newPage();await page.getByLabel('Saved projects',{exact:true}).selectOption(lifecycle.saved.id);const lifecycleReload=await clickResponse(page.getByRole('button',{name:'Open saved',exact:true}),'/api/projects/'+lifecycle.saved.id,'GET');await page.getByText('Saved project opened',{exact:true}).waitFor();assert.deepEqual(lifecycleReload,lifecycle.saved);assert.deepEqual(await exportProject(),lifecycle.saved.project);await page.getByLabel('Active room',{exact:true}).selectOption('room-store');await page.locator('.taskbar-message').filter({hasText:'Room switched'}).waitFor();await page.getByLabel('Furniture item',{exact:true}).selectOption(lifecycle.placementId);assert.ok(lifecycleReload.project.furnitureDesigns.some(d=>d.id===lifecycle.copyId));assert.ok(lifecycleReload.project.furnitureDesigns.some(d=>d.id===lifecycle.existingCopyId));evidence.r02Lifecycle={projectId:lifecycle.saved.id,...lifecycle.checks,restartPersistence:true};evidence.phases.push('R02 fixture UI duplication, independent editing, all-room deletion lifecycle, narrow keyboard controls and restart persistence');await page.screenshot({path:'test-results/r02-lifecycle-reloaded.png'});
 // R03 exercises maximum-wall input through the extracted application's UI,
 // then rejects the frozen self-intersection defect without replacing it.
 await context.close();context=null;await newPage();const geometryAcceptance=await geometryBoundariesBrowser({page,exportProject,clickResponse});await context.close();context=null;await stop();logs='';await start();await newPage();await page.getByLabel('Saved projects',{exact:true}).selectOption(geometryAcceptance.saved.id);const geometryReload=await clickResponse(page.getByRole('button',{name:'Open saved',exact:true}),'/api/projects/'+geometryAcceptance.saved.id,'GET');await page.getByText('Saved project opened',{exact:true}).waitFor();assert.deepEqual(geometryReload,geometryAcceptance.saved);assert.deepEqual(await exportProject(),geometryAcceptance.saved.project);const geometryAfterRestart=await calculate();assert.ok(Math.abs(geometryAfterRestart.area-geometryAcceptance.expectedArea)<1e-8);evidence.r03Geometry={projectId:geometryAcceptance.saved.id,...geometryAcceptance.checks,restartPersistence:true};evidence.phases.push('R03 32-wall UI/native analytic metrics, atomic star import rejection and restart persistence');await page.screenshot({path:'test-results/r03-geometry-reloaded.png'});
 // R04 reconciles hand-calculated multi-room quantities, planning costs and
 // actual exported print sheets, then reloads the untouched source project.
 await context.close();context=null;await newPage();const buildingAcceptance=await buildingAcceptanceBrowser({page,exportProject,clickResponse});await context.close();context=null;await stop();logs='';await start();await newPage();await page.getByLabel('Saved projects',{exact:true}).selectOption(buildingAcceptance.saved.id);const buildingReload=await clickResponse(page.getByRole('button',{name:'Open saved',exact:true}),'/api/projects/'+buildingAcceptance.saved.id,'GET');await page.getByText('Saved project opened',{exact:true}).waitFor();assert.deepEqual(buildingReload,buildingAcceptance.saved);assert.deepEqual(await exportProject(),buildingAcceptance.saved.project);evidence.r04Building={projectId:buildingAcceptance.saved.id,...buildingAcceptance.checks,restartPersistence:true};evidence.phases.push('R04 independent building/finish/construction quantities, mixed cost inputs, blocked estimates, physical print sheets and restart persistence');await page.screenshot({path:'test-results/r04-building-reloaded.png'});
 await context.close();context=null;await newPage();evidence.r05Dxf=await buildingDxfBrowser({page,exportProject});evidence.phases.push('R05 actual DXF UI download, independent roundtrip verification, unit/geometry rejection and read-only recovery');
 assert.deepEqual(unexpectedOrigins,[]);assert.deepEqual(errors,[]);assert.ok(apiRequests.some(r=>r.path==='/api/geometry'&&r.method==='POST'));assert.ok(apiRequests.some(r=>r.path==='/api/projects/'+record.id&&r.method==='PUT'));evidence.status='passed';evidence.projectId=record.id;evidence.sameOrigin=true;evidence.furnitureDesignCount=saved.project.furnitureDesigns.length;evidence.assetRequests=assetRequests;evidence.apiRequests=apiRequests;console.log('Packaged browser passed: single-origin UI, saved design and clean-context restart persistence');
}catch(error){evidence.status=error.code==='BROWSER_UNAVAILABLE'?'blocked':'failed';evidence.error=error.message;evidence.errors=errors;evidence.unexpectedOrigins=unexpectedOrigins;console.error(error.stack??error);console.error(logs);await page?.screenshot({path:'test-results/package-browser-failure.png',fullPage:true}).catch(()=>{});process.exitCode=1;
}finally{evidence.assetRequests=assetRequests;evidence.apiRequests=apiRequests;await context?.close().catch(()=>{});await browser?.close().catch(()=>{});await stop();await rm(temporary,{recursive:true,force:true});await mkdir('test-results',{recursive:true});await writeFile('test-results/package-browser.json',JSON.stringify(evidence,null,2)+'\n');}
