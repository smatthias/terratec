import {validateMachineLimits,fixtureApplies} from './machine-limits.mjs';
export function machineLimitIssues(programs,input,safeZ) {
  if(!input)return [];
  const m=validateMachineLimits(input),issues=[];
  for(const program of programs) {
    const codes=new Map(),add=(code,message)=>codes.set(code,{code:'MACHINE_'+code,severity:'error',partId:program.partId,face:program.face,message:program.name+' face '+program.face+': '+message});
    if(program.sheet.lengthMm+m.offsetX>m.travelX||program.sheet.widthMm+m.offsetY>m.travelY)add('STOCK','panel extends beyond machine XY travel');
    let previous=Number.isFinite(safeZ)?{x:0,y:0,z:safeZ}:undefined;
    for(const block of program.blocks) {
      const tool=block.tool,r=tool.diameter/2;
      if(tool.diameter>m.maxToolDiameter)add('TOOL','tool diameter exceeds the machine limit');
      if(tool.rpm>m.maxRpm)add('RPM','spindle speed exceeds the machine limit');
      if(Math.max(tool.feed,tool.plunge)>m.maxFeed)add('FEED','tool feed or plunge exceeds the machine limit');

      for(const move of block.moves) {
        if(move.z>m.maxSafeZ+1e-7||move.z< -m.maxDepth-1e-7)add('Z','toolpath exceeds work-relative Z limits');
        if(move.f>m.maxFeed)add('FEED','toolpath feed exceeds the machine limit');
        let minX=move.x,maxX=move.x,minY=move.y,maxY=move.y;
        // Full-circle bounds are conservative for partial arcs and include helices.
        if((move.g===2||move.g===3)&&previous) {
          const x=previous.x+move.i,y=previous.y+move.j,radius=Math.hypot(move.i,move.j);
          minX=x-radius;maxX=x+radius;minY=y-radius;maxY=y+radius;
        }
        if(minX-r+m.offsetX< -1e-7||maxX+r+m.offsetX>m.travelX+1e-7||minY-r+m.offsetY< -1e-7||maxY+r+m.offsetY>m.travelY+1e-7)add('XY','cutter envelope exceeds machine XY travel at the configured work offset');
        // Straight/rapid swept boxes include the preceding point, not just endpoints.
        // Arc boxes use the full circle; low/high Z transitions are conservative.
        const lowX=Math.min(minX,previous?.x??minX)-r,highX=Math.max(maxX,previous?.x??maxX)+r,lowY=Math.min(minY,previous?.y??minY)-r,highY=Math.max(maxY,previous?.y??maxY)+r;
        for(const fixture of m.fixtures??[])if(fixtureApplies(fixture,program)&&Math.min(move.z,previous?.z??move.z)<=fixture.topZ+1e-7&&lowX<=fixture.x+fixture.width+1e-7&&highX>=fixture.x-1e-7&&lowY<=fixture.y+fixture.height+1e-7&&highY>=fixture.y-1e-7){
          codes.set('FIXTURE:'+fixture.id,{code:'MACHINE_FIXTURE',severity:'error',partId:program.partId,face:program.face,fixtureId:fixture.id,message:program.name+' face '+program.face+': cutter envelope intersects fixture '+fixture.id});
        }
        previous=move;
      }
    }
    issues.push(...codes.values());
  }
  return issues;
}
