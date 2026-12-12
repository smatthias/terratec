// Regenerate editable example projects from the standard cabinet and panel models.
import {readFileSync,writeFileSync} from 'node:fs'
import {validateProject} from '../shared/project.mjs'
import {placedDesignItem} from '../shared/design-placement.mjs'
import {createDesign} from '../shared/furniture-design-edit.mjs'
const source=JSON.parse(readFileSync('public/showroom.json'))
let serial=0
const makeId=()=>'sample-'+(++serial)
function build(key,name,layout){
 const project=structuredClone(source)
 project.name=name
 project.furnitureDesigns=[]
 const items=project.room.furniture=[]
 function cabinet(name,x,z,width,height,material,fronts=['double'],shelves=1,depth=.55){
   items.push({...source.room.furniture[1],id:makeId(),name,x,z,width,height,material,columns:fronts.length,columnFronts:fronts,shelves,depth})
 }
 function piece(name,x,z,parts){
  const design=createDesign({id:makeId(),name,makeId})
  design.parts=parts.map(([name,x,y,z,length,width,thickness,material,color,orientation='horizontal'])=>({
   id:makeId(),name,x,y,z,length,width,thickness,material,color,orientation,features:[],shape:'panel',layer:design.layers[3].id
  }))
  project.furnitureDesigns.push(design)
  items.push(placedDesignItem(design,{id:makeId(),x,z}))
 }
 layout(cabinet,piece)
 writeFileSync('public/gallery/'+key+'.json',JSON.stringify(validateProject(project),null,2)+'\n')
}
const walnut=['walnut','#704632'],oak=['oak','#bd905e'],stone=['white','#e8e4d9'],ink=['white','#25494a']
function table(w,d,h,finish){
 return [['Top',0,h-40,0,w,d,40,...finish],...[50,w-100].flatMap(x=>[50,d-100].map(z=>['Leg',x,0,z,50,h-40,50,...walnut,'front']))]
}
build('kitchen','Kitchen · Oak and porcelain',(cab,piece)=>{
 cab('Island',0,.35,2,.92,'oak',['open','double','open'],1,.85)

 piece('Counter and upper cabinets',0,-1.62,[
  ...Array.from({length:10},(_,i)=>['Base front '+i,i*412,0,640,407,890,22,...stone,'front']),
  ...Array.from({length:10},(_,i)=>['Oak pull '+i,i*412+118,796,662,164,26,27,...oak,'front']),
  ...Array.from({length:6},(_,i)=>['Divider '+i,i*818,0,0,640,900,20,...oak,'side']),
  ['Counter',0,900,0,4120,700,48,...walnut],
  ...[0,1,2,3,4].flatMap(i=>[['Upper shelf '+i,i*824,1550,0,816,355,30,...oak],['Door '+i,i*824,1550,355,816,700,20,...ink,'front']])
 ])
})
build('living','Living room · Reading lounge',(cab,piece)=>{
 piece('Media console',0,-1.65,[
  ['Base',0,0,0,2100,550,60,...walnut],['Top',0,460,0,2100,550,60,...walnut],
  ...[0,690,1380,2070].map(x=>['Side',x,60,0,550,400,30,...walnut,'side']),
  ...[30,1410].map(x=>['Front',x,60,510,660,400,35,...walnut,'front']),
  ['Stand',970,520,160,160,130,80,...ink,'front'],['Screen surround',325,650,160,1450,820,48,...walnut,'front'],
  ['Screen',348,673,208,1404,774,10,...ink,'front']])
 for(const x of [-1.6,1.6])cab('Bookcase',x,-1.65,.85,2.1,'oak',['open'],5)
 piece('Coffee table',0,-.22,table(1150,600,410,oak))
 piece('Lounge bench',0,1.05,[
 ['Plinth',0,0,0,2100,810,200,...walnut],['Seat',100,200,0,1900,670,200,...ink],
 ['Back',100,200,670,1900,650,140,...ink,'front'],
 ...[0,2000].map(x=>['Arm',x,200,0,810,390,100,...ink,'side'])])
})
build('office','Office · Writing studio',(cab,piece)=>{
 piece('Writing desk',0,.15,[...table(1850,820,760,walnut),
 ['Monitor foot',745,760,45,360,240,20,...ink],['Upright',890,780,105,70,200,40,...ink,'front'],
 ['Monitor',555,940,145,740,420,32,...ink,'front'],['Keyboard',680,760,430,490,165,18,...stone]])
 for(let i=0;i<4;i++)cab('Archive '+(i+1),(i-1.5)*.99,-1.65,.98,i===0||i===3?2.12:.9,i===0||i===3?'walnut':'white',i===0||i===3?['open','open']:['double'],3)
 piece('Desk chair',0,.94,[...table(480,480,455,ink),['Back',0,455,430,480,450,50,...ink,'front']])
})
