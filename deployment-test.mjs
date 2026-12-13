import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {request,createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {io} from 'socket.io-client'

// Emulate Railway's TLS termination on a private test origin.
const volume=mkdtempSync(join(tmpdir(),'aux-test-'))
const origin='https://auxwars.io',host='auxwars.io'
const probe=createServer().listen(0,'127.0.0.1')
await once(probe,'listening')
const port=probe.address().port
probe.close()
const base='http://127.0.0.1:'+port
const clients=[]
let child,code
const env={NODE_ENV:'production',PORT:String(port),APP_ORIGIN:origin,RAILWAY_PROJECT_ID:'test',
 RAILWAY_VOLUME_MOUNT_PATH:volume,BETTER_AUTH_SECRET:crypto.randomUUID()+crypto.randomUUID(),
 VOICE_SCOPE:'private',VOICE_REVIEWED:'true',TURN_URLS:'turn:relay.invalid:3478',TURN_SHARED_SECRET:crypto.randomUUID(),
 GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:crypto.randomUUID(),
 DISCORD_CLIENT_ID:'fixture',DISCORD_CLIENT_SECRET:crypto.randomUUID()}
async function start(){
 child=spawn(process.execPath,['start.mjs'],{env,stdio:['ignore','pipe','inherit']})
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Startup failed')})])
}
async function stop(){
 for(const socket of clients)socket.disconnect()
 if(child?.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}
}
function http(path,body,headers={},method=body?'POST':'GET'){
 return new Promise((resolve,reject)=>{
  const req=request(base+path,{method,headers:{host,origin,'content-type':'application/json','x-forwarded-proto':'https',...headers}},res=>{
   let text=''
   res.setEncoding('utf8').on('data',s=>text+=s).on('end',()=>resolve({text,status:res.statusCode,headers:res.headers}))
  })
  req.on('error',reject).end(body?JSON.stringify(body):undefined)
 })
}
const tokens=[crypto.randomUUID(),crypto.randomUUID()]
env.VOICE_ACCESS_SUBJECTS=tokens.map(t=>'guest:'+createHash('sha256').update(t).digest('hex')).join(',')
async function play(i,action,data={}){
 const res=await http('/api',{action,code,token:tokens[i],name:'DJ '+i,...data})
 assert.equal(res.status,200,res.text)
 return JSON.parse(res.text)
}
async function connect(from=origin){
 const socket=io(base,{forceNew:true,transports:['websocket'],extraHeaders:{host,origin:from},reconnection:false})
 clients.push(socket)
 await new Promise((ok,fail)=>socket.once('connect',ok).once('connect_error',fail))
 return socket
}
const snapshot=(s,i)=>s.timeout(3000).emitWithAck('snapshot',{code,token:tokens[i]})
try{
 await start()
 assert.equal((await http('/healthz',null,{host:'healthcheck.railway.app'})).text,'ok')
 assert.match((await http('/')).text,/src="\/socket.io\/socket.io.js"/)
 assert.equal((await http('/socket.io/socket.io.js')).status,200)
 assert.equal((await http('/?room=ABC123',null,{host:'www.auxwars.io'})).headers.location,origin+'/?room=ABC123')
 assert.equal((await http('/api',{}, {origin:'https://example.org'})).status,403)
 assert.equal((await http('/api',null,{},'OPTIONS')).headers['access-control-allow-origin'],origin)
 await assert.rejects(connect('https://example.org'),/websocket error/)
 for(const provider of ['google','discord']){
  const res=await http('/api/auth/sign-in/social',{provider})
  assert.equal(res.status,200,res.text)
  assert.equal(new URL(JSON.parse(res.text).url).searchParams.get('redirect_uri'),origin+'/api/auth/callback/'+provider)
  assert.match(res.headers['set-cookie'].join(' '),/Secure/i)
 }
 const first=await play(0,'create',{s:{public:false,pool:'Classic',custom:[],rounds:2,search:30,listen:15}})
 code=first.code
 const a=await connect(),b=await connect()
 assert.equal((await snapshot(a,0)).me,first.me)
 assert.ok((await snapshot(b,1)).error)
 const second=await play(1,'join')
 assert.equal((await snapshot(b,1)).me,second.me)
 const voice=s=>s.timeout(3000).emitWithAck('voice:join')
 await snapshot(a,0)
 const solo=once(a,'voice:list',{signal:AbortSignal.timeout(3000)})
 const ca=await voice(a)
 assert.deepEqual((await solo)[0],[])
 assert.equal(ca.config.iceTransportPolicy,'relay')
 assert(!JSON.stringify(ca).includes(env.TURN_SHARED_SECRET))
 const roster=once(a,'voice:list',{signal:AbortSignal.timeout(3000)})
 const cb=await voice(b)
 assert.equal((await roster)[0][0].id,second.me)
 const notify=once(a,'voice:signal',{signal:AbortSignal.timeout(3000)})
 b.emit('voice:signal',{type:'retry',to:first.me,epoch:ca.epoch})
 assert.deepEqual((await notify)[0],{from:second.me,type:'retry',epoch:cb.epoch})
 const update=once(a,'changed',{signal:AbortSignal.timeout(3000)})
 await play(1,'chat',{message:'Testing'})
 assert.deepEqual(await update,[])
 assert.equal((await snapshot(a,0)).chat[0].message,'Testing')
 const stopped=once(b,'voice:stop',{signal:AbortSignal.timeout(3000)})
 await play(0,'voiceRestrict',{player:second.me,restrict:true})
 await snapshot(b,1)
 await stopped
 assert.equal(await voice(b),null)
 await play(0,'voiceRestrict',{player:second.me,restrict:false})
 await snapshot(b,1)
 const restored=once(a,'voice:list',{signal:AbortSignal.timeout(3000)})
 await voice(b)
 assert.equal((await restored)[0][0].id,second.me)
 const empty=once(a,'voice:list',{signal:AbortSignal.timeout(3000)})
 await play(1,'block',{player:first.me})
 await snapshot(b,1)
 assert.deepEqual((await empty)[0],[])
 await play(0,'voicePolicy',{policy:'off'})
 await snapshot(a,0)
 assert.equal(await voice(a),null)
 await stop()
 await start()
 assert.equal((await play(1,'poll')).chat[0].message,'Testing')
 await play(0,'leave')
 assert.equal((await snapshot(await connect(),1)).host,second.me)
 console.log('Production HTTP, WebSocket, OAuth redirects, room recovery and host transfer passed')
}finally{
 await stop()
 rmSync(volume,{recursive:true,force:true})
}
