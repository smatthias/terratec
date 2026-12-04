// User-entered planning limits, in mm and mm/min. No hardware certification.
export const MACHINE_LIMIT_DEFAULTS=Object.freeze({travelX:2500,travelY:1300,offsetX:40,offsetY:40,maxDepth:50,maxSafeZ:100,maxFeed:6000,maxRpm:24000,maxToolDiameter:20});
export function validateMachineLimits(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Machine limits must be an object');
  const out={};
  for(const key of Object.keys(MACHINE_LIMIT_DEFAULTS)) {
    const n=value[key];if(typeof n!=='number'||!Number.isFinite(n)||n<(key.startsWith('offset')?0:.01)||n>1000000)throw Error('Machine '+key+' must be a finite '+(key.startsWith('offset')?'nonnegative':'positive')+' number up to 1000000');
    out[key]=n;
  }
  if(out.offsetX>=out.travelX||out.offsetY>=out.travelY)throw Error('Machine work offsets must lie inside its travel');
  if(value.fixtures!==undefined){
    if(!Array.isArray(value.fixtures)||value.fixtures.length>32)throw Error('Machine fixture limit: 32 rectangles');
    const ids=new Set();out.fixtures=value.fixtures.map(f=>{
      const keys=['id','x','y','width','height','topZ'];
      if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!keys.includes(k)&&k!=='face'&&k!=='partId')||typeof f.id!=='string'||!f.id.trim()||f.id!==f.id.trim()||f.id.length>64||ids.has(f.id))throw Error('Machine fixture ID or fields invalid');
      if(f.face!==undefined&&!['A','B'].includes(f.face))throw Error('Machine fixture face invalid');
      if(f.partId!==undefined&&(typeof f.partId!=='string'||! /^[a-zA-Z0-9_-]{1,64}$/.test(f.partId)))throw Error('Machine fixture panel invalid');
      ids.add(f.id);const rect={id:f.id,...(f.face?{face:f.face}:{}),...(f.partId?{partId:f.partId}:{})};for(const key of keys.slice(1)){const n=f[key];if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1000000||(['width','height','topZ'].includes(key)&&n<=0))throw Error('Machine fixture '+key+' invalid');rect[key]=n;}
      if(rect.x+out.offsetX<0||rect.y+out.offsetY<0||rect.x+rect.width+out.offsetX>out.travelX||rect.y+rect.height+out.offsetY>out.travelY)throw Error('Machine fixture outside XY travel');
      return rect;
    });
  }
  return out;
}

export const fixtureApplies=(fixture,program)=>(!fixture.face||fixture.face===program.face)&&(!fixture.partId||fixture.partId===program.partId);
