import {startConfiguredServer} from './index.mjs';
try{await startConfiguredServer({production:true});}catch(error){console.error(error.code==='EADDRINUSE'?'Startup: PORT is already in use.':error.message);process.exitCode=1;}
