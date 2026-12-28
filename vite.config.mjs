import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
const proxy={ '/api': 'http://127.0.0.1:3001' };
export default defineConfig({
 define:{__VUE_OPTIONS_API__:false},
 plugins:[vue()],server:{proxy},preview:{host:'127.0.0.1',proxy},
 build:{manifest:true,rolldownOptions:{output:{// Keep diagnostic names on the main lazy workspaces. Shorter paths
  // reduce the preload tables embedded in dynamically imported modules.
  chunkFileNames:({name})=>['DesignerWorkspace','ManufacturingPanel','WorkshopJobs'].includes(name)
    ? 'assets/[name]-[hash].js' : 'assets/[hash].js',
  codeSplitting:{groups:[
  {name:'dimensions',test:/src[\\/](?:dimensions|placement-preview)\.js$/,priority:5},
  {name:'three-core',test:/node_modules[\\/]three[\\/]build[\\/]three\.core\.js$/,priority:30},
  {name:'three-renderer',test:/node_modules[\\/]three[\\/]build[\\/]three\.module\.js$/,priority:20},
  {name:'three-addons',test:/node_modules[\\/]three[\\/]examples[\\/](?!.*RoundedBoxGeometry)/,priority:10},
  {name:'vue-runtime',test:/node_modules[\\/](?:@vue|vue)[\\/]/,priority:10}
 ]}}}}
});
