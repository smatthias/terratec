import assert from 'node:assert/strict';

// R02 acceptance uses public controls and downloaded JSON, not internal Vue state.
export async function furnitureLifecycle({page,fixture,exportProject,clickResponse}) {
 const status=text=>page.locator('.taskbar-message').filter({hasText:text}).waitFor();
 const designer=async id=>{await page.getByRole('button',{name:'Furniture designer',exact:true}).click();if(id)await page.getByLabel('Furniture design',{exact:true}).selectOption(id);};
 const room=async id=>{await page.getByRole('group',{name:'Perspective',exact:true}).getByRole('button',{name:'Room',exact:true}).click();await page.getByLabel('Active room',{exact:true}).selectOption(id);await status('Room switched');};
 const removePlacement=async(roomId,itemId)=>{await room(roomId);await page.getByLabel('Furniture item',{exact:true}).selectOption(itemId);await page.getByRole('button',{name:'Delete furniture',exact:true}).click();await status('Deleted 1 item');};
 const confirmDelete=async()=>{await page.getByRole('button',{name:'Delete design',exact:true}).click();await page.getByRole('button',{name:'Confirm delete design',exact:true}).click();};
 await page.getByLabel('Import project JSON',{exact:true}).setInputFiles(fixture);await status('Project JSON imported as an unsaved copy');const initial=await exportProject();
 assert.equal(initial.rooms.length,3);assert.equal(initial.furnitureDesigns.length,2);
 const original=initial.furnitureDesigns.find(d=>d.id==='acceptance-box'),existingCopy=initial.furnitureDesigns.find(d=>d.id==='acceptance-copy');
 await designer(original.id);await page.getByRole('button',{name:'Duplicate design',exact:true}).click();await status('Design duplicated');const duplicated=await exportProject(),copy=duplicated.furnitureDesigns.find(d=>!initial.furnitureDesigns.some(old=>old.id===d.id));assert.ok(copy);assert.equal(duplicated.furnitureDesigns.length,3);
 for(const field of ['parts','layers'])assert.ok(copy[field].every(item=>!original[field].some(old=>old.id===item.id)));
 const oldFeatures=new Set(original.parts.flatMap(p=>(p.features??[]).map(f=>f.id)));assert.ok(copy.parts.flatMap(p=>p.features??[]).every(f=>!oldFeatures.has(f.id)));
 assert.deepEqual(duplicated.rooms,initial.rooms);assert.deepEqual(duplicated.furnitureDesigns.filter(d=>d.id!==copy.id),initial.furnitureDesigns);
 await page.getByRole('list',{name:'Parts',exact:true}).locator(':scope > li > button').filter({hasText:'Left side'}).click();const width=page.getByLabel('Width mm',{exact:true});await width.fill('900');await width.dispatchEvent('change');await status('Part updated');const edited=await exportProject();assert.deepEqual(edited.rooms,initial.rooms);assert.deepEqual(edited.furnitureDesigns.find(d=>d.id===original.id),original);assert.deepEqual(edited.furnitureDesigns.find(d=>d.id===existingCopy.id),existingCopy);
 await room('room-store');await designer(copy.id);await page.getByRole('button',{name:/^Place in room/}).click();await status('Placed “');const placed=await exportProject(),newPlacement=placed.room.furniture.find(item=>item.designId===copy.id);assert.ok(newPlacement);assert.equal(newPlacement.height,.9);assert.equal(placed.room.furniture.find(item=>item.designId===existingCopy.id).height,.72);
 await designer(original.id);await confirmDelete();await status('2 placements across the project');assert.deepEqual(await exportProject(),placed);
 // Switching the active design must cancel a confirmation for the previous one.
 await page.getByRole('button',{name:'Delete design',exact:true}).click();await page.getByLabel('Furniture design',{exact:true}).selectOption(copy.id);assert.equal(await page.getByRole('button',{name:'Confirm delete design',exact:true}).count(),0);await page.getByRole('button',{name:'Delete design',exact:true}).waitFor();assert.deepEqual(await exportProject(),placed);
 await removePlacement('room-1','studio-original');await designer(original.id);const oneReference=await exportProject();await confirmDelete();await status('1 placement across the project');assert.deepEqual(await exportProject(),oneReference);assert.equal(oneReference.rooms.find(r=>r.id==='room-kitchen').room.furniture[0].designId,original.id);
 await removePlacement('room-kitchen','kitchen-original');await designer(original.id);await confirmDelete();await status('Design “Acceptance cabinet” deleted');const deleted=await exportProject();assert.equal(deleted.furnitureDesigns.length,2);assert.ok(!deleted.furnitureDesigns.some(d=>d.id===original.id));assert.ok(deleted.rooms.every(r=>r.room.furniture.every(item=>item.designId!==original.id)));assert.deepEqual(deleted.furnitureDesigns.find(d=>d.id===existingCopy.id),existingCopy);assert.equal(deleted.rooms.find(r=>r.id==='room-store').room.furniture.length,2);
 // The narrow desk must expose the same selection and rename controls through
 // its taskbar, with keyboard text editing and commit on Tab.
 await page.setViewportSize({width:390,height:844});const task=page.getByRole('button',{name:'Window Designs and parts',exact:true});if(!(await task.getAttribute('title'))?.startsWith('Minimise '))await task.click();await page.getByLabel('Furniture design',{exact:true}).selectOption(copy.id);
 const name=page.getByLabel('Design name',{exact:true});await name.focus();await name.press('Control+A');await name.pressSequentially('Independent');
 await page.setViewportSize({width:388,height:844});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 assert.equal(await name.inputValue(),'Independent');
 await name.pressSequentially(' saved cabinet');await name.press('Tab');await status('Design renamed');const rect=await name.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=391,'Narrow design control stays within viewport');
 const expected=await exportProject();assert.equal(expected.furnitureDesigns.find(d=>d.id===copy.id).name,'Independent saved cabinet');assert.deepEqual(expected.furnitureDesigns.find(d=>d.id===existingCopy.id),existingCopy);
 await page.setViewportSize({width:1920,height:1080});const saved=await clickResponse(page.getByRole('button',{name:'Save project',exact:true}),'/api/projects','POST');await status('Project saved');assert.deepEqual(saved.project,expected);
 return {saved,copyId:copy.id,existingCopyId:existingCopy.id,placementId:newPlacement.id,checks:{uiDuplication:true,privateIds:true,editIsolation:true,allRoomDeletionGuard:true,inactiveRoomGuard:true,confirmationReset:true,safeDeletion:true,narrowKeyboardEditing:true}};
}
