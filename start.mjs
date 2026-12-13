import {createServer} from 'node:http'
import {isIP} from 'node:net'
import {isAbsolute,join,dirname,resolve} from 'node:path'
import {voiceService} from './scripts/voice.mjs'
import {Server} from 'socket.io'
import {database} from './scripts/db.mjs'

const env=process.env
const railway=!!(env.RAILWAY_PROJECT_ID||env.RAILWAY_ENVIRONMENT_ID)
const production=railway||env.NODE_ENV==='production'
const port=Number(env.PORT||(!production&&3847))
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Set a valid PORT')
const site=new URL(env.APP_ORIGIN||(production?'https://auxwars.io':'http://localhost:'+port))
const {origin}=site
if(site.href!==origin+'/'||(production&&origin!=='https://auxwars.io'))
 throw Error('Use APP_ORIGIN=https://auxwars.io in production')
const mount=env.RAILWAY_VOLUME_MOUNT_PATH
if(railway&&(!mount||!isAbsolute(mount)))throw Error('Attach a Railway volume at /data before starting')
const file=env.DATABASE||join(mount||'.','game.sqlite')
if(railway&&dirname(resolve(file))!==resolve(mount))throw Error('Remove DATABASE to use the Railway volume')
if(!production)await import('./scripts/build.mjs')
const {default:app}=await import('./dist/server/index.js')
const DB=database(file)
const voices=voiceService(env,production)
const runtime={...env,PRODUCTION_VOICE_GATE:production,VOICE_SCOPE:voices.scope,APP_ORIGIN:origin,DB,SOCKET_IO_ENABLED:true}
function headersFor(req){
 const headers=new Headers(req.headers)
 const ip=railway&&isIP(req.headers['x-real-ip'])?req.headers['x-real-ip']:req.socket.remoteAddress
 for(const key of ['forwarded','x-real-ip','x-forwarded-host','x-forwarded-proto','x-forwarded-for'])headers.delete(key)
 headers.set('cf-connecting-ip',ip)
 headers.set('host',site.host)
 return headers
}
const hostOK=req=>req.headers.host===site.host
export const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/healthz'&&['GET','HEAD'].includes(req.method)){
   try{DB.prepare('SELECT 1 FROM rooms LIMIT 1').first();res.end('ok')}
   catch{res.writeHead(503);res.end()}
   return
  }
  if(!req.url.startsWith('/')||!hostOK(req)){
   if(production&&req.method==='GET'&&req.headers.host==='www.auxwars.io'&&req.url.startsWith('/'))
    res.writeHead(308,{Location:origin+req.url})
   else res.writeHead(421)
   return res.end()
  }
  if(!['GET','HEAD'].includes(req.method)){
   if(req.headers.origin!==origin){res.writeHead(403);return res.end()}
   res.setHeader('Vary','Origin')
   res.setHeader('Access-Control-Allow-Origin',origin)
   res.setHeader('Access-Control-Allow-Credentials','true')
   if(req.method==='OPTIONS'){
    res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'})
    return res.end()
   }
  }
  req.setEncoding('utf8')
  let body=''
  for await(const chunk of req){body+=chunk;if(body.length>500000)throw Error()}
  const r=await app.fetch(new Request(origin+req.url,{method:req.method,headers:headersFor(req),body:body||undefined}),runtime)
  const bytes=Buffer.from(await r.arrayBuffer())
  if(r.ok&&req.method==='POST'&&req.url==='/api'){
   const {action,code}=JSON.parse(body)
   if(typeof code==='string'&&/^[A-Z2-9]{6}$/i.test(code)&&!['poll','preview','search','list'].includes(action))
    io.to('room:'+code.toUpperCase()).emit('changed')
  }
  const head=Object.fromEntries(r.headers)
  head['set-cookie']=r.headers.getSetCookie()
  res.writeHead(r.status,head)
  res.end(bytes)
 }catch{res.writeHead(400);res.end()}
})

// Only a notification is shared. Each socket gets its own authenticated view.
const io=new Server(server,{
 maxHttpBufferSize:16384,
 cors:{origin,credentials:true},
 allowRequest:(req,done)=>done(null,hostOK(req)&&req.headers.origin===origin)
})
io.on('connection',socket=>{
 const syncVoice=voices.bind(socket)
 let pending=false,room
 socket.on('snapshot',async(data,reply)=>{
  if(typeof reply!=='function'||pending)return
  pending=true
  try{
   const headers=headersFor(socket.request)
   headers.delete('content-length')
   headers.set('content-type','application/json')
   const body=JSON.stringify({action:'poll',token:data?.token,code:data?.code})
   const response=await app.fetch(new Request(origin+'/api',{method:'POST',headers,body}),runtime)
   const view=await response.json()
   const next=response.ok&&view.code?'room:'+view.code:null
   if(room&&room!==next)socket.leave(room)
   if(next&&room!==next&&socket.connected)socket.join(next)
   syncVoice(next?view:null)
   room=next
   reply(view)
  }catch{syncVoice(null);reply(null)}finally{pending=false}
 })
})
server.listen(port,production?'0.0.0.0':env.HOST||'127.0.0.1',()=>console.log('AUX WARS ready at '+origin))
process.once('SIGTERM',()=>io.close(()=>DB.close()))
