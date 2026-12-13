// Isolated manual browser integration suite. No live accounts, devices or provider traffic.
import {readFileSync} from 'node:fs'
Object.assign(process.env,{PORT:'3872',HOST:'127.0.0.1',APP_ORIGIN:'http://localhost:3872',
 DATABASE:':memory:',VOICE_SCOPE:'private',TURN_URLS:'',STUN_URL:'',BETTER_AUTH_SECRET:''})
if(process.env.NODE_ENV==='production'||process.env.RAILWAY_PROJECT_ID||process.env.RAILWAY_ENVIRONMENT_ID)throw Error('Local test only')
const {server}=await import('./start.mjs')
globalThis.fetch=async url=>{
 if(!String(url).startsWith('https://www.youtube.com/oembed?'))throw Error('Unexpected external request in local test')
 return Response.json({title:'Fixture '+String(url).slice(-2),author_name:'Local test'})
}
const handlers=server.listeners('request')
server.removeAllListeners('request')
server.on('request',(req,res)=>{
 if(req.url==='/test'){
  res.setHeader('Content-Type','text/html')
  res.end(readFileSync('browser-test.html'))
 }else for(const fn of handlers)fn.call(server,req,res)
})
console.log('Open http://localhost:3872/test and press Run')
