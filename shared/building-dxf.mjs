import template from './building-dxf-template.json' with {type:'json'};
import {validateProject} from './project.mjs';
import {roomEntries} from './project-rooms.mjs';
import {wallIds} from './room-topology.mjs';
import {buildingPlanDrawing} from './building-plan-svg.mjs';
export const MAX_BUILDING_DXF_BYTES=4*1024*1024;
const limit=20000,number=n=>Number(n.toFixed(6)),ascii=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[\r\n\t]+/g,' ').replace(/[^\x20-\x7e]|[%\\]/g,'?').slice(0,200);
const point=p=>({x:number(p.x*1000),y:number(-p.z*1000)});
const key=e=>JSON.stringify(Object.fromEntries(Object.entries(e.source).sort(([a],[b])=>a<b?-1:a>b?1:0)));
export function buildingDxfEntities(input){
 const project=validateProject(input),drawing=buildingPlanDrawing(project),entries=new Map(roomEntries(project).map(r=>[r.id,r])),entities=[];
 const line=(source,a,b,layer)=>entities.push({type:'LINE',layer,source,...point(a),x2:point(b).x,y2:point(b).y});
 for(const room of drawing.rooms){const ids=wallIds(entries.get(room.id).room);for(let i=0;i<ids.length;i++)line({kind:'wall',roomId:room.id,wallId:ids[i]},room.outline[i],room.outline[(i+1)%ids.length],'TT_WALLS');entities.push({type:'TEXT',layer:'TT_LABELS',source:{kind:'label',roomId:room.id},...point(room.centre),height:150,rotation:0,text:ascii(room.name)});}
 for(const o of drawing.openings){const source={kind:o.type,roomId:o.roomId,openingId:o.openingId};if(o.type==='window'){o.lines.forEach((l,i)=>line({...source,part:'glass-'+i},l.start,l.end,'TT_OPENINGS'));}else{
  line({...source,part:'leaf'},o.hinge,o.leaf,'TT_OPENINGS');const c=point(o.hinge),a=point(o.closed),b=point(o.leaf),angle=p=>number((Math.atan2(p.y-c.y,p.x-c.x)*180/Math.PI+360)%360);let start=angle(a),end=angle(b);if((end-start+360)%360>180)[start,end]=[end,start];entities.push({type:'ARC',layer:'TT_OPENINGS',source:{...source,part:'swing'},...c,radius:number(o.width*1000),start,end});
 }}
 entities.push({type:'TEXT',layer:'TT_NOTES',source:{kind:'note'},...point({x:drawing.bounds.x,z:drawing.bounds.z}),height:100,rotation:0,text:'MILLIMETRES; CAD Y = north. Independent room outlines; illustrative openings. Not BIM or CAM.'});
 if(entities.length>limit)throw Error('Building DXF exceeds 20000 entities');return entities;
}
export function exportBuildingDxf(project){
 const entities=buildingDxfEntities(project),pairs=[...template.prefix];let handle=0x10000;
 const put=(code,value)=>pairs.push([code,String(value)]);
 for(const e of entities){put(0,e.type);put(5,(handle++).toString(16).toUpperCase());put(330,template.modelSpaceHandle);put(100,'AcDbEntity');put(8,e.layer);
  put(100,e.type==='LINE'?'AcDbLine':e.type==='ARC'?'AcDbCircle':'AcDbText');put(10,e.x);put(20,e.y);put(30,0);
  if(e.type==='LINE'){put(11,e.x2);put(21,e.y2);put(31,0);}else if(e.type==='ARC'){put(40,e.radius);put(100,'AcDbArc');put(50,e.start);put(51,e.end);}else{put(40,e.height);put(1,e.text);put(7,'Standard');put(50,e.rotation);put(100,'AcDbText');put(73,0);}
  put(1001,'TERRATEC');put(1000,JSON.stringify(e.source));
 }
 pairs.push(...template.suffix);const text=pairs.map(([code,value])=>code+'\n'+value).join('\n')+'\n';if(new TextEncoder().encode(text).length>MAX_BUILDING_DXF_BYTES)throw Error('Building DXF exceeds 4 MiB');return text;
}
// Deliberately a bounded verifier for this adapter's entities, not a general DXF
// importer. It never creates or edits TerraTec rooms from foreign CAD geometry.
export function readBuildingDxf(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BUILDING_DXF_BYTES||text.includes('\0'))throw Error('Expected ASCII building DXF up to 4 MiB');
 const lines=text.replace(/\r\n/g,'\n').trimEnd().split('\n');if(lines.length%2)throw Error('DXF needs complete group-code/value pairs');const pairs=[];
 for(let i=0;i<lines.length;i+=2){if(!/^\s*\d{1,4}\s*$/.test(lines[i]))throw Error('Invalid DXF group code');pairs.push([Number(lines[i]),lines[i+1].trim()]);}
 let section='',version=null,units=null;const sections=new Set(),records=[];let record=null;
 for(let i=0;i<pairs.length;i++){const [code,value]=pairs[i];if(code===0&&value==='SECTION'){if(section)throw Error('Nested DXF section');section=pairs[++i]?.[1];if(pairs[i]?.[0]!==2||sections.has(section))throw Error('Invalid or repeated DXF section');sections.add(section);continue;}if(code===0&&value==='ENDSEC'){if(!section)throw Error('Unexpected DXF section end');if(record){records.push(record);record=null;}section='';continue;}
  if(section==='HEADER'&&code===9){if(value==='$ACADVER'){if(version!==null||pairs[i+1]?.[0]!==1)throw Error('Invalid DXF version header');version=pairs[i+1][1];}if(value==='$INSUNITS'){if(units!==null||pairs[i+1]?.[0]!==70)throw Error('Invalid DXF units header');units=Number(pairs[i+1][1]);}}
  if(section==='ENTITIES'){if(code===0){if(record)records.push(record);record={type:value,pairs:[]};}else if(record)record.pairs.push([code,value]);}
 }
 if(section||record||pairs.at(-1)?.[0]!==0||pairs.at(-1)?.[1]!=='EOF'||version!=='AC1015'||units!==4)throw Error('Expected complete R2000 DXF with explicit millimetre units');
 if(records.length>limit)throw Error('Building DXF exceeds 20000 entities');
 return records.map(r=>{if(!['LINE','ARC','TEXT'].includes(r.type))throw Error('Unsupported building DXF entity: '+r.type);const values=code=>r.pairs.filter(p=>p[0]===code).map(p=>p[1]),one=code=>{const v=values(code);if(v.length!==1)throw Error('Missing or repeated DXF field '+code);return v[0];},num=code=>{const raw=one(code),v=Number(raw);if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)||!Number.isFinite(v)||Math.abs(v)>1e8)throw Error('Invalid DXF number');return v;},optional=(code,value)=>values(code).length?num(code):value;
  let app='',metadata=[];for(const [code,value] of r.pairs){if(code===1001)app=value;else if(app==='TERRATEC'&&code===1000)metadata.push(value);}
  if(metadata.length!==1)throw Error('Missing or ambiguous TerraTec DXF identifiers');let source;try{source=JSON.parse(metadata[0]);}catch{throw Error('Invalid TerraTec DXF identifiers');}if(!source||typeof source!=='object'||Array.isArray(source)||Object.entries(source).some(([k,v])=>!['kind','roomId','wallId','openingId','part'].includes(k)||typeof v!=='string'||v.length>200))throw Error('Invalid TerraTec DXF identifiers');
  if(optional(30,0)!==0||optional(39,0)!==0||optional(67,0)!==0||(values(210).length&&num(210)!==0)||(values(220).length&&num(220)!==0)||(values(230).length&&num(230)!==1))throw Error('Building DXF must remain planar with default extrusion');
  const entity={type:r.type,layer:one(8),source,x:num(10),y:num(20)};
  if(r.type==='LINE'){if(optional(31,0)!==0)throw Error('Building DXF line is not planar');Object.assign(entity,{x2:num(11),y2:num(21)});}else if(r.type==='ARC')Object.assign(entity,{radius:num(40),start:num(50),end:num(51)});else {if(optional(41,1)!==1||optional(51,0)!==0||optional(72,0)!==0||optional(73,0)!==0)throw Error('Unsupported DXF text transformation');Object.assign(entity,{height:num(40),rotation:optional(50,0),text:one(1)});}return entity;
 });
}
export function verifyBuildingDxf(project,text){
 const expected=buildingDxfEntities(project),actual=readBuildingDxf(text),byId=new Map();for(const e of actual){const id=key(e);if(byId.has(id))throw Error('Duplicate TerraTec DXF identifiers');byId.set(id,e);}
 if(expected.length!==actual.length)throw Error('DXF entity count does not match the current building');
 for(const e of expected){const a=byId.get(key(e));if(!a||Object.keys(e).some(field=>field!=='source'&&(typeof e[field]==='number'?Math.abs(a[field]-e[field])>1e-5:a[field]!==e[field])))throw Error('DXF geometry or labels do not match the current building');}
 return {format:'terratec-building-dxf-verification',version:1,status:'consistent',units:'mm',dxfVersion:'AC1015',entityCount:actual.length,roomCount:(project.rooms??[project.room]).length,scope:'Read-only comparison of this adapter’s planar reference drawing. No model import, BIM reconstruction or authenticity claim.'};
}
