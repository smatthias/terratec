import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

export async function geometryBoundariesBrowser({page,exportProject,clickResponse}) {
 const fixture=resolve('fixtures/geometry-boundaries/maximum-room-v1.json');
 await page.getByLabel('Import project JSON',{exact:true}).setInputFiles(fixture);await page.locator('.taskbar-message').filter({hasText:'Project JSON imported as an unsaved copy'}).waitFor();
 const before=await exportProject();assert.equal(before.room.outline.length,32);assert.equal(before.room.walls.length,32);
 const expectedArea=32*100*Math.sin(2*Math.PI/32)/2;
 const result=await clickResponse(page.getByRole('button',{name:/^Calculate geometry/}),'/api/geometry','POST');assert.ok(Math.abs(result.area-expectedArea)<1e-8);assert.ok(Math.abs(result.volume-expectedArea*3)<3e-8);
 const vectors=JSON.parse(await readFile(resolve('fixtures/geometry-boundaries/vectors-v1.json'),'utf8')),star=vectors.cases.find(row=>row.id==='self-intersecting-star').outline;
 const invalid={...before,room:{...before.room,outline:star,walls:star.map((_,i)=>({id:`wall-${i}`}))}};
 await page.getByLabel('Import project JSON',{exact:true}).setInputFiles({name:'invalid-star.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});await page.locator('.taskbar-message').filter({hasText:'Import failed:'}).waitFor();assert.deepEqual(await exportProject(),before,'Rejected star import preserves the full current project');
 const saved=await clickResponse(page.getByRole('button',{name:'Save project',exact:true}),'/api/projects','POST');await page.getByText('Project saved',{exact:true}).waitFor();assert.deepEqual(saved.project,before);
 return {saved,expectedArea,checks:{maximumWallCount:32,analyticAreaMatched:true,selfIntersectingImportRejected:true,rejectionPreservedProject:true}};
}
