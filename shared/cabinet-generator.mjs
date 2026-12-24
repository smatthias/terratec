import {cornerProfile} from './cabinet-profile.mjs';
import {defaultLayers,validateDesign} from './furniture-design-edit.mjs';
import {isWood} from './materials.mjs';
import {packPanels} from './nesting.mjs';
import {camPlan} from './design-cam.mjs';

export const rateLabels={sheet:'Sheet',edge:'Edging per metre',hinge:'Hinge',slide:'Slide pair',pull:'Pull or knob',pin:'Shelf pin'};
export function cabinetRecipe(){
  return {name:'Storage cabinet',width:1000,height:840,depth:540,thickness:18,material:'birch',
    edge:1,pitch:96,clearance:13,stockLengthMm:2440,stockWidthMm:1220,
    bays:[{kind:'single',count:2,weight:1},{kind:'drawers',count:3,weight:1}],
    rates:{sheet:65,edge:1.5,hinge:4,slide:22,pull:6,pin:0.25}};
}
function range(n,min,max,label){
  if(!Number.isFinite(n)||n<min||n>max)throw Error(label+' must be '+min+'–'+max);
}
function requireFields(value,keys){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
      !keys.every(key=>Object.hasOwn(value,key)))throw Error('Missing or unknown cabinet plan fields');
}
export function generateCabinet(recipe,id='preview'){
  requireFields(recipe,Object.keys(cabinetRecipe()));
  const {name,width:w,height:h,depth:d,thickness:t,edge,pitch,clearance,bays,rates,material,stockLengthMm,stockWidthMm}=recipe;
  range(w,250,3000,'Width');range(h,300,2800,'Height');range(d,220,1100,'Depth');
  range(t,15,25,'Thickness');range(edge,0,3,'Edging');range(clearance,5,30,'Slide space per side');
  if(![0,96,128,160].includes(pitch)||!isWood(material))throw Error('Choose a supported pull and panel material');
  if(!Array.isArray(bays)||!bays.length||bays.length>6)throw Error('Choose 1–6 bays');
  for(const bay of bays){
    const {opening=0,vents=0,lower=0,run=0,hinge=0,corner,rail=false,...basic}=bay??{};
    requireFields(basic,['kind','weight','count']);
    if(typeof rail!=='boolean'||rail&&bay.kind==='drawers')throw Error('Check hanging rail bay');
    if(corner!==undefined){
      requireFields(corner,['kind','size']);
      if(bay.kind==='open')throw Error('Open bays have no front corners');
    }
    range(lower,0,2800,'Bottom drawer front');
    range(run,0,d-2*t-15,'Drawer depth');
    range(hinge,0,h/2,'Hinge inset');
    if((lower||run)&&bay.kind!=='drawers'||lower&&bay.count<2||run&&run<100)
      throw Error('Check drawer depth and bottom front height');
    if(hinge&&(!['single','double'].includes(bay.kind)||hinge<40))
      throw Error('Choose a door and at least 40 mm hinge inset');
    range(opening,0,2800,'Lower opening');
    if(![0,4,8].includes(vents)||bay.kind==='drawers'&&(opening||vents)||opening&&!bay.count)
      throw Error('Check vent count and lower opening for this bay');
    if(!['open','single','double','drawers'].includes(bay.kind)||!Number.isInteger(bay.count))
      throw Error('Choose a bay type and whole shelf or drawer count');
    range(bay.count,bay.kind==='drawers'?1:0,bay.kind==='drawers'?6:10,'Bay count');
    range(bay.weight,1,10,'Relative width');
  }
  requireFields(rates,Object.keys(rateLabels));
  for(const key of Object.keys(rateLabels))range(rates[key],0,100000,rateLabels[key]);
  let serial=0;
  const makeId=()=>'g'+(++serial);
  const layers=defaultLayers(makeId),parts=[],edges=[],fronts=[],profiles=[],rails=[];
  const qty={sheet:0,edge:0,hinge:0,slide:0,pull:0,pin:0};
  const panel=(name,orientation,x,y,z,length,width)=>{
    const part={id:makeId(),name,shape:'panel',orientation,x,y,z,length,width,thickness:t,
      material,layer:layers.find(l=>l.operation==='profile').id,features:[]};
    parts.push(part);
    return part;
  };
  const hole=(p,face,u,v,depth)=>p.features.push({id:makeId(),type:'drill',face,
    layer:layers.find(l=>l.operation==='drill').id,u,v,diameter:5,depth});
  function front(label,x,y,width,height,hand,hinge,corner){
    const a=width-2*edge,b=height-2*edge;
    if(Math.min(a,b)<60||(hand?b:a)<pitch+32)throw Error(label+' is too small for this pull spacing');
    const p=panel(label,'front',x+edge,y+edge,d-t,a,b);
    fronts.push({x,y,width,height});
    if(edge){
      qty.edge+=2*(width+height)/1000;
      edges.push({panel:p.id,finishedWidth:width,finishedHeight:height,edges:4});
    }
    const u=hand?(hand==='left'?a-30:30):a/2;
    for(const delta of pitch?[-pitch/2,pitch/2]:[0])hole(p,'A',u+(hand?0:delta),b/2+(hand?delta:0),t);
    if(hinge){
      if(b-2*hinge<48)throw Error(label+' hinge pairs overlap');
      for(const centre of [hinge,b-hinge])for(const offset of [-16,16])
        hole(p,'B',hand==='left'?28:a-28,centre+offset,10);
    }
    if(corner)profiles.push({panel:p.id,name:p.name,...cornerProfile(p,corner.kind,corner.size)});
    qty.pull++;
    if(hand)qty.hinge+=2;
  }
  const inner=h-2*t,usable=w-t*(bays.length+1),total=bays.reduce((n,b)=>n+b.weight,0);
  const bayWidths=bays.map(b=>usable*b.weight/total);
  if(bayWidths.some(v=>v<160))throw Error('Each bay needs 160 mm clear width');
  const sides=[panel('Left side','side',0,0,0,d,h)];
  let x=t;
  for(let i=0;i<bays.length-1;i++){
    x+=bayWidths[i];
    sides.push(panel('Divider '+(i+1),'side',x,t,t,d-2*t,inner));
    x+=t;
  }
  sides.push(panel('Right side','side',w-t,0,0,d,h));
  panel('Bottom','horizontal',t,0,0,w-2*t,d);
  panel('Top','horizontal',t,h-t,0,w-2*t,d);
  const back=panel('Back','front',t,t,0,w-2*t,inner);
  x=t;
  const layout=[];
  bays.forEach(({kind,count,opening=0,vents=0,lower=0,run=0,hinge=0,corner},i)=>{
    const width=bayWidths[i],label='Bay '+(i+1)+' ';
    layout.push({x,width});
    if(kind==='drawers'){
      const first=lower?lower+4:inner/count,rest=lower?(inner-first)/(count-1):first;
      const box=width-2*clearance;
      run=run||d-2*t-15;
      const rear=d-t-run;
      if(Math.min(first,rest)<2*t+55||box-2*t<60)throw Error(label+'has insufficient drawer clearance');
      for(let j=0;j<count;j++){
        const step=j?rest:first;
        const prefix=label+'drawer '+(j+1)+' ',y=t+(j?first+(j-1)*rest:0),left=x+clearance;
        const wall=step-t-24;
        front(prefix+'front',x+2,y+2,width-4,step-4,null,0,corner);
        panel(prefix+'base','horizontal',left,y+10,rear,box,run);
        for(const [side,offset] of [['left',0],['right',box-t]])
          panel(prefix+side,'side',left+offset,y+10+t,rear,run,wall);
        panel(prefix+'back','front',left+t,y+10+t,rear,box-2*t,wall);
        qty.slide++;
      }
    }else{
      const clear=inner-count*t;
      const bottom=opening||clear/(count+1),gap=opening?(clear-bottom)/count:bottom;
      if(bays[i].rail){
        if(bottom<150)throw Error(label+'needs 150 mm clear height for a rail');
        rails.push({bay:i+1,span:width,centre:t+bottom-75,depth:d/2});
      }
      if(vents){
        // Keep the drill perimeter at least 10 mm inside the lower compartment.
        const radius=Math.min(60,Math.min(width,bottom)/2-12.5);
        if(radius<15)throw Error(label+'needs a taller lower opening for vents');
        for(let k=0;k<vents;k++){
          const a=2*Math.PI*k/vents;
          hole(back,'A',x-t+width/2+radius*Math.cos(a),bottom/2+radius*Math.sin(a),t);
        }
      }
      if(Math.min(bottom,gap)<45)throw Error(label+'has insufficient shelf clearance');
      for(let j=0;j<count;j++){
        const y=t+bottom+j*(gap+t);
        panel(label+'shelf '+(j+1),'horizontal',x+1,y,t+2,width-2,d-2*t-4);
        for(const [side,face] of [[sides[i],'A'],[sides[i+1],'B']])
          for(const z of [t+40,d-t-40]){
            hole(side,face,z-side.z,y-2.5-side.y,Math.floor((t-3)/2));
            qty.pin++;
          }
      }
      const leaves=kind==='open'?0:kind==='single'?1:2;
      for(let n=0;n<leaves;n++)front(label+'door '+(n+1),x+2+n*width/leaves,t+2,width/leaves-4,inner-4,n?'right':'left',hinge,corner);
    }
    x+=width+t;
  });
  const design=validateDesign({id,name,parts,layers,stock:{stockLengthMm,stockWidthMm}});
  const nesting=packPanels(design.parts,design.stock);
  if(nesting.unplaced.length)throw Error(nesting.unplaced[0].name+' exceeds sheet stock');
  // The legacy CAM planner only supports rectangular outer profiles.
  const cam=profiles.length?null:camPlan(design);
  if(cam&&!cam.ready)throw Error(cam.issues.find(i=>i.severity==='error')?.message??'CAM checks failed');
  qty.sheet=nesting.sheets.length;
  const costs=Object.keys(rateLabels).map(key=>({key,quantity:qty[key],cents:Math.round(qty[key]*Math.round(rates[key]*100))}));
  return {design:cam?design:null,panels:design.parts,layout,fronts,edges,profiles,rails,costs,totalCents:costs.reduce((sum,c)=>sum+c.cents,0),
    holes:parts.reduce((sum,p)=>sum+p.features.length,0),warnings:cam?cam.issues.map(i=>i.message):[]};
}

export function cabinetPlanText(recipe,preview){
  const {costs,totalCents,edges,holes,profiles}=preview;
  return JSON.stringify({format:'terratec-cabinet-plan',version:profiles.length?2:1,recipe,
    estimate:{currency:'EUR',costs,totalCents,edges,holes}},null,2);
}

export function parseCabinetPlan(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>32768)throw Error('Cabinet plan exceeds 32 KiB');
  const data=JSON.parse(text);
  if(data?.format!=='terratec-cabinet-plan'||![1,2].includes(data.version))throw Error('Unsupported cabinet plan');
  // Only accept the inputs. Always regenerate the estimate and geometry.
  const result=generateCabinet(data.recipe);
  if(data.version!==(result.profiles.length?2:1))throw Error('Unsupported cabinet plan version for these fronts');
  return data.recipe;
}
