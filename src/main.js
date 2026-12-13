import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
async function start(){
  const props={}
  const demo=new URLSearchParams(location.search).get('demo')
  if(['studio','kitchen','living','office'].includes(demo)){
    try {
      const file=await fetch(demo==='studio'?'/showroom.json':'/gallery/'+demo+'.json')
      if(!file.ok)throw Error()
      props.sample=await file.json()
    } catch {
      document.querySelector('#app').textContent='The showroom could not load. Reload to try again or return to your original tab.'
      return
    }
  }
  createApp(App,props).mount('#app')
}
start()
