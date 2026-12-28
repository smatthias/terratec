import {Source,CanvasTexture,SRGBColorSpace,MeshBasicMaterial,MeshStandardMaterial,Vector3,BoxGeometry} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {wallSegment} from '../shared/room-topology.mjs'

function landscape(){
 const el=document.createElement('canvas')
 el.width=768;el.height=512
 const c=el.getContext('2d'),sky=c.createLinearGradient(0,0,0,512)
 sky.addColorStop(0,'#83bcdf');sky.addColorStop(.52,'#fff6d8');sky.addColorStop(1,'#93b576')
 c.fillStyle=sky;c.fillRect(0,0,768,512)
 for(let i=0;i<3;i++){
  c.fillStyle=['#a6bdad','#74997a','#476e57'][i]
  c.beginPath();c.moveTo(0,512)
  for(let x=0;x<=768;x+=4)c.lineTo(x,245+51*i+34*Math.sin(x/107+i*4)+13*Math.cos(x/44))
  c.lineTo(768,512);c.fill()
 }
 for(let i=0;i<45;i++){
  const x=i*19,y=330+40*Math.sin(i),h=40+100*Math.cos(i*17)**2
  c.fillStyle=['#335947','#577962','#47725b'][i%3]
  for(let j=0;j<4;j++){
   c.beginPath();c.moveTo(x,y-h+j*h*.16);c.lineTo(x-12-j*3,y-h*.54+j*h*.19);c.lineTo(x+12+j*3,y-h*.54+j*h*.19);c.fill()
  }
 }
 const sheen=c.createLinearGradient(0,0,768,240)
 for(const [x,a] of [[0,.22],[.36,.05],[.361,.3],[.58,.08],[.581,.02],[1,.2]])sheen.addColorStop(x,'rgba(255,255,255,'+a+')')
 c.fillStyle=sheen;c.fillRect(0,0,768,512)
 const t=new CanvasTexture(el);t.colorSpace=SRGBColorSpace
 return t
}
function daylight(room,source){
 const el=document.createElement('canvas')
 el.width=source.image.width;el.height=source.image.height
 const c=el.getContext('2d')
 c.drawImage(source.image,0,0)
 const sx=source.repeat.x*el.width,sz=source.repeat.y*el.height
 for(const o of room.openings.filter(o=>o.type==='window')){
  const {a,tx,tz,nx,nz}=wallSegment(room,o.wall)
  c.save()
  c.setTransform(tx*sx,tz*sz,(nx+tx*.28)*sx,(nz+tz*.28)*sz,
   (a.x*source.repeat.x+source.offset.x)*el.width,(1-source.offset.y+a.z*source.repeat.y)*el.height)
  c.globalCompositeOperation='screen';c.fillStyle='#ffde9466'
  c.shadowBlur=22;c.shadowColor='#ffe6aa99'
  for(const start of [0,.5])c.fillRect(o.offset+o.width*start+.03,o.sill*.92,o.width*.5-.06,o.height*.92)
  c.restore()
 }
 const t=source.clone();t.source=new Source(el);t.needsUpdate=true
 return t
}
// All replacements are view-only. Keep original resources alive until the tour exits.
export function decorate({room,group}){
 const undo=[]
 let sky,cloth
 for(const m of group.children){
  const {geometry:g,material:mat,userData:data}=m
  let shape,finish
  if(data.kind==='glazing'){
   sky??=landscape()
   finish=new MeshBasicMaterial({map:sky,color:0xffffff})
  }else if(data.id==='floor'&&mat.map&&room.openings.length){
   const t=daylight(room,mat.map)
   finish=mat.clone();finish.map=t;undo.push(()=>t.dispose())
  }else if(data.upholstery!=null){
   const angle=data.upholstery*Math.PI/180
   const local=g.clone().rotateY(-angle)
   local.computeBoundingBox()
   const size=local.boundingBox.getSize(new Vector3()),centre=local.boundingBox.getCenter(new Vector3())
   local.dispose()
   shape=new RoundedBoxGeometry(size.x,size.y,size.z,4,.065)
   shape.translate(...centre.toArray()).rotateY(angle)
   if(!cloth){
    const el=document.createElement('canvas');el.width=el.height=256
    const c=el.getContext('2d')
    c.fillStyle='#285657';c.fillRect(0,0,256,256)
    for(let i=0;i<256;i+=3){
     c.fillStyle='#ffffff25';c.fillRect(i,0,1,256)
     c.fillStyle='#00000025';c.fillRect(0,i,256,1)
    }
    cloth=new CanvasTexture(el);cloth.colorSpace=SRGBColorSpace
   }
   finish=new MeshStandardMaterial({map:cloth,roughness:.98})
  }else if(data.role==='detail'&&data.furnitureId&&g instanceof BoxGeometry){
   const {width:w,height:h,depth:d}=g.parameters
   if(data.pull){
    shape=new RoundedBoxGeometry(w,h,d*.55,2,.006).translate(0,0,d*.225)
    finish=mat.clone();finish.metalness=.45;finish.roughness=.29
    for(const sign of [-1,1]){
     const post=m.clone(false)
     post.geometry=new BoxGeometry(w*.75,h*.11,d*.5)
     post.position.set(0,sign*h*.36,-d*.25);post.rotation.set(0,0,0)
     post.material=finish;m.add(post)
     undo.push(()=>{m.remove(post);post.geometry.dispose()})
    }
   }else if(undo.length<280){
    shape=new RoundedBoxGeometry(w,h,d,1,.003)
    // Keep the original panel grain scale and direction.
    const uv=shape.attributes.uv,old=g.attributes.uv
    for(let i=0;i<uv.count;i++){
     const face=4*Math.floor(i/(uv.count/6)),u=uv.getX(i),v=uv.getY(i)
     const sample=get=>get(face+2)+u*(get(face+3)-get(face+2))+v*(get(face)-get(face+2))
     uv.setXY(i,sample(j=>old.getX(j)),sample(j=>old.getY(j)))
    }
   }
  }
  if(shape)m.geometry=shape
  if(finish)m.material=finish
  if(shape||finish)undo.push(()=>{m.geometry=g;m.material=mat;shape?.dispose();finish?.dispose()})
 }
 return ()=>{undo.reverse().forEach(fn=>fn());sky?.dispose();cloth?.dispose()}
}
