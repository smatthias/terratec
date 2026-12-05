// Match the existing source-browser harness: reserve room below Chromium's
// download-burst threshold while continuing to click real application exports.
const downloads=new WeakMap();
export function trackDownloads(page){if(!downloads.has(page)){const times=[];downloads.set(page,times);page.on('download',()=>times.push(performance.now()));}return downloads.get(page);}
export async function downloadSlot(page){const times=trackDownloads(page);for(;;){const now=performance.now();while(times.length&&now-times[0]>1100)times.shift();if(times.length<5)return;await new Promise(resolve=>setTimeout(resolve,Math.max(1,1101-(now-times[0]))));}}
