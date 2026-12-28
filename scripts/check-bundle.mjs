import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
const root=resolve('dist'),manifest=JSON.parse(await readFile(resolve(root,'.vite/manifest.json'),'utf8'));
const entry=manifest['index.html'];assert.ok(entry?.isEntry,'Production entry missing');
const initial=new Set();
function visit(key){if(initial.has(key))return;const chunk=manifest[key];assert.ok(chunk,'Missing imported chunk '+key);initial.add(key);for(const imported of chunk.imports??[])visit(imported);}
visit('index.html');
const chunks=[],assets=[];
for(const [key,chunk] of Object.entries(manifest)){
 const file=resolve(root,chunk.file);assert.ok(file.startsWith(root+'/'),'Asset outside dist');
 const bytes=await readFile(file);assert.ok(bytes.length<=400000,`${chunk.file} exceeds 400 kB chunk budget`);
 for(const css of chunk.css??[])assert.ok((await stat(resolve(root,css))).size<=15000,'CSS exceeds 15 kB budget');
 for(const imported of [...chunk.imports??[],...chunk.dynamicImports??[]])assert.ok(manifest[imported],'Missing manifest dependency '+imported);
 const record={file:chunk.file,bytes:bytes.length,gzipBytes:gzipSync(bytes).length,initial:initial.has(key)};if(/\.m?js$/.test(chunk.file))chunks.push(record);else assets.push(record);
}
// The furniture designer perspective is budgeted on its own: it must stay lazy and
// within 85 kB (82.5 kB before machine-specific CAM checks), and the rest of the
// application keeps the 1000 kB total (950 kB until CAM posts, holding tabs and design
// manufacturing, 975 kB until furniture snapping and auto-arrange, 990 kB until the desk).
const designerKey='src/DesignerWorkspace.vue',designer=manifest[designerKey];
assert.ok(designer?.isDynamicEntry&&!initial.has(designerKey),designerKey+' must stay lazy');
const designerBytes=chunks.find(c=>c.file===designer.file).bytes;
assert.ok(designerBytes<=85000,'Furniture designer exceeds 85 kB budget');
// The version-history panel likewise: lazy and within 12 kB (recording versions is part of the entry).
const teamKey='src/TeamReview.vue',team=manifest[teamKey];
assert.ok(team?.isDynamicEntry&&!initial.has(teamKey),'Team reviews must stay lazy');
const teamBytes=chunks.find(c=>c.file===team.file).bytes;
assert.ok(teamBytes<=6000,'Team reviews exceed 6 kB budget');
const historyKey='src/TimelinePanel.vue',historyPanel=manifest[historyKey];
assert.ok(historyPanel?.isDynamicEntry&&!initial.has(historyKey),historyKey+' must stay lazy');
const historyBytes=chunks.find(c=>c.file===historyPanel.file).bytes;
assert.ok(historyBytes<=12000,'Version history panel exceeds 12 kB budget');
// The workshop benches (designer tools) likewise: the drilling and cutting
// benches, the workbench, the CNC machine and the chunks only they import must
// stay lazy and within 165 kB (150 kB until the CNC machine's visualisations, 100 kB before it).
const benchKeys=new Set(['src/DrillingBench.vue','src/CuttingBench.vue','src/Workbench.vue','src/CncMachine.vue']);
for(const key of benchKeys) assert.ok(manifest[key]?.isDynamicEntry&&!initial.has(key),key+' must stay lazy');
const importers=new Map();
for(const [key,chunk] of Object.entries(manifest)) for(const imported of chunk.imports??[]) importers.set(imported,[...(importers.get(imported)??[]),key]);
// The designer's own chunk (the CNC machine imports the CAM modules bundled there) keeps its own budget.
for(let grew=true;grew;) {grew=false;for(const [key,list] of importers) if(!benchKeys.has(key)&&key!==designerKey&&key!==historyKey&&list.every(k=>benchKeys.has(k))) {benchKeys.add(key);grew=true;}}
const benchFiles=new Set([...benchKeys].map(k=>manifest[k].file)),benchBytes=chunks.filter(c=>benchFiles.has(c.file)).reduce((n,c)=>n+c.bytes,0);
assert.ok(benchBytes<=165000,'Workshop benches exceed 165 kB budget');
// Initial JavaScript allows 886 kB for persisted fixture validation (885 kB before); entry stays 198 kB.
// Total allows 1305 kB for the lazy billing-store backup replay verifier (1300 kB before).
// Per-chunk and lazy workspace limits remain unchanged.
const dxf=manifest['src/BuildingDxfExchange.vue'];assert.ok(dxf?.isDynamicEntry&&!initial.has('src/BuildingDxfExchange.vue'),'Building DXF exchange must stay lazy');
const dxfBytes=chunks.find(c=>c.file===dxf.file).bytes;assert.ok(dxfBytes<=35000,'Building DXF adapter exceeds 35 kB lazy budget');
const constraintsKey='src/RoomConstraints.vue',constraints=manifest[constraintsKey];
assert.ok(constraints?.isDynamicEntry&&!initial.has(constraintsKey),'Room constraints must stay lazy');
assert.ok(!Object.values(manifest).some(chunk=>chunk.imports?.includes(constraintsKey)),'Room constraints must have no eager imports');
const constraintsBytes=chunks.find(c=>c.file===constraints.file).bytes;
assert.ok(constraintsBytes<=19000,'Room constraints panel exceeds 19 kB lazy budget');
const profitKey='src/ProfitPanel.vue',profit=manifest[profitKey];
assert.ok(profit?.isDynamicEntry&&!initial.has(profitKey),'Profitability must stay lazy');
assert.ok(!Object.values(manifest).some(chunk=>chunk.imports?.includes(profitKey)),'Profitability must have no eager imports');
const profitBytes=chunks.find(c=>c.file===profit.file).bytes;
assert.ok(profitBytes<=10000,'Profitability exceeds 10 kB lazy budget');
const salesKey='src/SalesDesk.vue',sales=manifest[salesKey];
assert.ok(sales?.isDynamicEntry&&!initial.has(salesKey),'Customer sales must stay lazy');
assert.ok(!Object.values(manifest).some(chunk=>chunk.imports?.includes(salesKey)),'Customer sales must have no eager imports');
const salesBytes=chunks.find(c=>c.file===sales.file).bytes;
assert.ok(salesBytes<=11000,'Customer sales exceeds 11 kB lazy budget');
const optimizerKey='src/CuttingOptimizer.vue',optimizer=manifest[optimizerKey];
assert.ok(optimizer?.isDynamicEntry&&!initial.has(optimizerKey),'Cutting optimizer must stay lazy');
assert.ok(!Object.values(manifest).some(chunk=>chunk.imports?.includes(optimizerKey)),
  'Cutting optimizer must have no eager imports');
// The comparison logic is now shared by two lazy screens. Keep its bytes
// inside the original optimizer budget and count the shared chunk only once.
const comparison=optimizer.imports.find(k=>manifest[k].name==='cutting-optimizer');
assert.ok(comparison&&!initial.has(comparison)&&manifest['src/CabinetRun.vue']?.imports?.includes(comparison),
  'Cut comparison must stay lazy and shared with cabinet planning');
const optimizerBytes=[optimizer,manifest[comparison]].reduce((n,m)=>n+chunks.find(c=>c.file===m.file).bytes,0);
assert.ok(optimizerBytes<=15000,'Cutting optimizer exceeds 15 kB lazy budget');
const generatorKey='src/CabinetGenerator.vue',generator=manifest[generatorKey];
assert.ok(generator?.isDynamicEntry&&!initial.has(generatorKey),'Cabinet generator must stay lazy');
assert.ok(!Object.values(manifest).some(chunk=>chunk.imports?.includes(generatorKey)),
  'Cabinet generator must have no eager imports');
const generatorBytes=chunks.find(c=>c.file===generator.file).bytes;
assert.ok(generatorBytes<=12500,'Cabinet generator exceeds 12.5 kB lazy budget');
let cabinetToolsBytes=0;
for(const [key,limit] of [['src/CabinetBays.vue',3500],['src/CabinetAssembly.vue',8500],['src/CabinetDetails.vue',6500],['src/CabinetStudio.vue',8500],['src/FrontWorkshop.vue',10000],['src/CabinetRun.vue',11000],['src/WorkshopTwin.vue',12000],['src/Procurement.vue',13000],['src/CabinetAdvisor.vue',9500]]){
  const tool=manifest[key];
  assert.ok(tool?.isDynamicEntry&&!initial.has(key)&&!Object.values(manifest).some(c=>c.imports?.includes(key)),key+' must stay lazy');
  const bytes=chunks.find(c=>c.file===tool.file).bytes;
  assert.ok(bytes<=limit,key+' exceeds lazy budget');
  cabinetToolsBytes+=bytes;
}
// The dashboard is loaded only when opened inside WorkshopJobs.
const routerReviewKey='src/RouterReview.vue',routerReview=manifest[routerReviewKey];
assert.ok(routerReview?.isDynamicEntry&&!initial.has(routerReviewKey),'Router review must stay lazy');
assert.ok(!Object.entries(manifest).some(([,chunk])=>chunk.imports?.includes(routerReviewKey)),
  'Router review must have no eager imports');
const routerReviewBytes=chunks.find(c=>c.file===routerReview.file).bytes;
assert.ok(routerReviewBytes<=10500,'Router review exceeds 10.5 kB lazy budget');
const dispatchKey='src/WorkshopDispatch.vue',dispatch=manifest[dispatchKey];
assert.ok(dispatch?.isDynamicEntry&&!initial.has(dispatchKey),'Workshop dispatch must stay lazy');
assert.ok(!Object.entries(manifest).some(([,chunk])=>chunk.imports?.includes(dispatchKey)),
  'Workshop dispatch must have no eager imports');
const dispatchBytes=chunks.find(c=>c.file===dispatch.file).bytes;
assert.ok(dispatchBytes<=14500,'Workshop dispatch exceeds 14.5 kB lazy budget');
const qualityKey='src/QualityPanel.vue',quality=manifest[qualityKey];
assert.ok(quality?.isDynamicEntry&&!initial.has(qualityKey),'Quality panel must stay lazy');
assert.ok(!Object.entries(manifest).some(([,chunk])=>chunk.imports?.includes(qualityKey)),
  'Quality panel must have no eager imports');
const qualityBytes=chunks.find(c=>c.file===quality.file).bytes;
assert.ok(qualityBytes<=10500,'Quality panel exceeds 10.5 kB lazy budget');
const managementKey='src/ManagementDashboard.vue',management=manifest[managementKey];
assert.ok(management?.isDynamicEntry&&!initial.has(managementKey),'Management dashboard must stay lazy');
const managementBytes=chunks.find(c=>c.file===management.file).bytes;
assert.ok(managementBytes<=6000,'Management dashboard exceeds 6 kB lazy budget');
const productionKey='src/ProductionBoard.vue',production=manifest[productionKey];
assert.ok(production?.isDynamicEntry&&!initial.has(productionKey),'Production dashboard must stay lazy');
assert.ok(!Object.entries(manifest).some(([,chunk])=>chunk.imports?.includes(productionKey)),
  'Production dashboard must have no eager imports');
const productionBytes=chunks.find(c=>c.file===production.file).bytes;
assert.ok(productionBytes<=13500,'Production dashboard exceeds 13.5 kB lazy budget');
const schedulePreview=manifest['src/WorkshopSchedulePreview.vue'];
assert.ok(schedulePreview?.isDynamicEntry&&!initial.has('src/WorkshopSchedulePreview.vue'),'Resource schedule preview must stay lazy');
const schedulePreviewBytes=chunks.find(c=>c.file===schedulePreview.file).bytes;
assert.ok(schedulePreviewBytes<=7500,'Resource schedule preview exceeds 7.5 kB lazy budget');
const scheduleEditor=manifest['src/WorkshopScheduleEditor.vue'];
assert.ok(scheduleEditor?.isDynamicEntry&&!initial.has('src/WorkshopScheduleEditor.vue'),'Resource schedule editor must stay lazy');
const scheduleEditorBytes=chunks.find(c=>c.file===scheduleEditor.file).bytes;
assert.ok(scheduleEditorBytes<=6000,'Resource schedule editor exceeds 6 kB lazy budget');
// Keep the workspace budget separate from the on-demand guide, as for the designer.
// Move the former 8.5 kB quantities allowance from the workspace to the building budget.
const guideKey='src/StudioHelp.vue'
assert.ok(manifest[guideKey]?.isDynamicEntry&&!initial.has(guideKey),'Studio help must stay lazy')
const guideBytes=chunks.find(c=>c.file===manifest[guideKey].file).bytes
assert.ok(guideBytes<=10000,'Studio help exceeds 10 kB')
// Keep the walkthrough and presentation geometry outside the editing path.
const showcaseKey='src/Showcase.vue'
assert.ok(manifest[showcaseKey]?.isDynamicEntry&&!initial.has(showcaseKey),'Showcase must load on presentation only')
const showcaseBytes=chunks.find(c=>c.file===manifest[showcaseKey].file).bytes
assert.ok(showcaseBytes<=9000,'Presentation renderer exceeds 9 kB')
// Both building screens are loaded on demand, with the study behind a second click.
const buildingKey='src/BuildingQuantities.vue',studyKey='src/BuildingStudy.vue';
assert.ok(manifest[buildingKey]?.dynamicImports?.includes(studyKey),'Study must load from building quantities');
const installationKey='src/InstallationPlan.vue';
assert.ok(manifest[studyKey].dynamicImports.includes(installationKey),'Installation planner must load on demand');
const buildingBytes=[buildingKey,studyKey,installationKey].reduce((sum,k)=>{
  assert.ok(manifest[k]?.isDynamicEntry&&!initial.has(k),k+' must stay lazy');
  return sum+chunks.find(c=>c.file===manifest[k].file).bytes;
},0);
assert.ok(buildingBytes<=36000,'Building and installation tools exceed 36 kB lazy budget');
const entryBytes=chunks.find(c=>c.file===entry.file).bytes,initialBytes=chunks.filter(c=>c.initial).reduce((n,c)=>n+c.bytes,0),totalBytes=chunks.reduce((n,c)=>n+c.bytes,0)-designerBytes-teamBytes-historyBytes-benchBytes-dxfBytes-schedulePreviewBytes-scheduleEditorBytes-routerReviewBytes-dispatchBytes-qualityBytes-productionBytes-managementBytes-generatorBytes-cabinetToolsBytes-buildingBytes-optimizerBytes-profitBytes-salesBytes-constraintsBytes;
assert.ok(entryBytes<=198000,'Entry exceeds 198 kB budget');assert.ok(initialBytes<=886000,'Initial JavaScript exceeds 886 kB budget');assert.ok(totalBytes-guideBytes-showcaseBytes<=1289500,'Workspace JavaScript exceeds 1289.5 kB budget');
assert.ok(manifest['shared/machine-setup-sheets.mjs']?.isDynamicEntry&&!initial.has('shared/machine-setup-sheets.mjs'),'Printable machine setup sheets must stay lazy');
assert.ok(manifest['src/BillingStoreBackup.vue']?.isDynamicEntry&&!initial.has('src/BillingStoreBackup.vue'),'Billing backup verifier must stay lazy');
assert.ok(manifest['src/BillingImportAdapter.vue']?.isDynamicEntry&&!initial.has('src/BillingImportAdapter.vue'),'Billing reference receiver must stay lazy');
assert.ok(manifest['src/AllocationArchiveFiles.vue']?.isDynamicEntry&&!initial.has('src/AllocationArchiveFiles.vue'),'Portable allocation archive must stay lazy');
assert.ok(manifest['src/WorkshopAllocationArchive.vue']?.isDynamicEntry&&!initial.has('src/WorkshopAllocationArchive.vue'),'Allocation archive must stay lazy');
assert.ok(manifest['src/MachineSetupReport.vue']?.isDynamicEntry&&!initial.has('src/MachineSetupReport.vue'),'Machine setup report must stay lazy');
assert.ok(manifest['src/MachineFixturePreview.vue']?.isDynamicEntry&&!initial.has('src/MachineFixturePreview.vue'),'Fixture preview must stay lazy');
assert.ok(manifest['src/NativeMeasurementComparison.vue']?.isDynamicEntry&&!initial.has('src/NativeMeasurementComparison.vue'),'Native measurement comparison must stay lazy');
assert.ok(manifest['src/NativeGeometryPreview.vue']?.isDynamicEntry&&!initial.has('src/NativeGeometryPreview.vue'),'Native source preview must stay lazy');
for(const key of ['src/ManufacturingPanel.vue','src/WorkshopJobs.vue'])assert.ok(manifest[key]?.isDynamicEntry&&!initial.has(key),key+' must stay lazy');
const fontBytes=assets.filter(asset=>asset.file.endsWith('.woff2')).reduce((n,asset)=>n+asset.bytes,0);assert.ok(fontBytes>0&&fontBytes<=60000,'Local fonts exceed 60 kB budget or are missing');assert.match(await readFile(resolve(root,'fonts/DM-Sans-OFL.txt'),'utf8'),/SIL OPEN FONT LICENSE/);
await mkdir('test-results',{recursive:true});await writeFile('test-results/bundle-report.json',JSON.stringify({entryBytes,initialBytes,totalBytes,teamBytes,buildingBytes,cabinetToolsBytes,guideBytes,showcaseBytes,designerBytes,historyBytes,benchBytes,dxfBytes,schedulePreviewBytes,scheduleEditorBytes,routerReviewBytes,dispatchBytes,qualityBytes,productionBytes,managementBytes,generatorBytes,optimizerBytes,profitBytes,salesBytes,constraintsBytes,fontBytes,chunks,assets},null,2)+'\n');
console.log(`Bundle budgets passed: entry ${(entryBytes/1000).toFixed(1)} kB, initial ${(initialBytes/1000).toFixed(1)} kB, total ${(totalBytes/1000).toFixed(1)} kB including guide ${(guideBytes/1000).toFixed(1)} kB and presentation ${(showcaseBytes/1000).toFixed(1)} kB plus designer ${(designerBytes/1000).toFixed(1)} kB team review ${(teamBytes/1000).toFixed(1)} kB, history panel ${(historyBytes/1000).toFixed(1)} kB, router review ${(routerReviewBytes/1000).toFixed(1)} kB, workshop dispatch ${(dispatchBytes/1000).toFixed(1)} kB, quality panel ${(qualityBytes/1000).toFixed(1)} kB, management ${(managementBytes/1000).toFixed(1)} kB, production dashboard ${(productionBytes/1000).toFixed(1)} kB, cabinet generator ${(generatorBytes/1000).toFixed(1)} kB, cabinet tools ${(cabinetToolsBytes/1000).toFixed(1)} kB, building tools ${(buildingBytes/1000).toFixed(1)} kB, cutting optimizer ${(optimizerBytes/1000).toFixed(1)} kB, profitability ${(profitBytes/1000).toFixed(1)} kB, sales ${(salesBytes/1000).toFixed(1)} kB, room constraints ${(constraintsBytes/1000).toFixed(1)} kB and workshop benches ${(benchBytes/1000).toFixed(1)} kB; ${chunks.length} JS chunks; ${(fontBytes/1000).toFixed(1)} kB local fonts.`);
