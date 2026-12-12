import {readFileSync} from 'node:fs'
const read=f=>readFileSync('worker/'+f,'utf8')
let seed=1957
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function dots(){
 let d=''
 for(let j=-31;j<=31;j++)for(let i=-31;i<=31;i++){
 let x=320+i*10+(j&1)*5,y=274+j*8.5
 let distance=Math.hypot(x-320,(y-275)*1.08)
 if(distance>294||distance<144)continue
 let radius=(Math.min(1,(294-distance)/62)*(3.2+rand()*.9)).toFixed(1)
 d+='M'+x+' '+y+'a'+radius+' '+radius+' 0 1 1 -0.01 0Z'
 }
 return '<path fill="#ed4d1b" d="'+d+'"/>'
}
function specs(count,w,h){
 let d=''
 for(let i=0;i<count;i++){
 const x=Math.floor(w*rand()),y=Math.floor(h*rand()),a=(.3+rand()**4*3.6).toFixed(1),b=(.5+rand()**4*2).toFixed(1)
 d+='M'+x+' '+y+'h'+a+'l-.4 '+b+'Z'
 }
 return '<path d="'+d+'"/>'
}
export const art=read('art.svg').replace('__HALF__',dots)
export const mark=read('mark.svg').replace('__FLECKS__',specs(1950,545,229))
const texture='<svg xmlns="http://www.w3.org/2000/svg" width="178" height="178" fill="#f7f1d9" opacity=".11">'+specs(970,178,178)+'</svg>'
export const css='/* '+read('fonts/barlow-condensed.txt')+'\n'+read('fonts/ibm-plex-mono.txt')+' */\n'+read('style.css').replace('__GRAIN__',Buffer.from(texture).toString('base64')).replace(/__(barlow-condensed|ibm-plex-mono)__/g,(_,f)=>readFileSync('worker/fonts/'+f+'.woff2').toString('base64'))

