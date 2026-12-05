import {designCapabilities} from '../shared/design-capabilities.mjs';
const args=process.argv.slice(2);
if(args.length===0)console.log(JSON.stringify(designCapabilities(),null,2));
else if(args.length===1&&args[0]==='--help')console.log(JSON.stringify({usage:'npm run design:capabilities',exitCodes:{success:0,usageError:2}},null,2));
else{console.error(JSON.stringify({status:'error',message:'Usage: npm run design:capabilities (no project or provider connection required)'},null,2));process.exitCode=2;}
