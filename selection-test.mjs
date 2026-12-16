import assert from 'node:assert/strict'
import {database} from './scripts/db.mjs'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
const origin='https://auxwars.io',DB=database(),env={DB,APP_ORIGIN:origin,SOCKET_IO_ENABLED:true,VOICE_SCOPE:'public',PRODUCTION_VOICE_GATE:true}
let now=Date.now(),code
Date.now=()=>now
const ids=Array.from({length:4},()=>crypto.randomUUID())
async function call(i,action,data={},fail=false){
 const body=JSON.stringify({action,code,token:ids[i],name:'Guest '+i,...data})
 const res=await app.fetch(new Request(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},body}),env)
 const v=await res.json()
 assert.equal(res.ok,!fail,action+' '+(v.error||''))
 return v
}
async function start(pool,method){
 const s={pool,method,rounds:5,search:30,listen:60,public:false}
 const r=await call(0,'create',{s})
 code=r.code
 assert.equal(r.voiceAvailable,false)
 assert(!r.choices)
 for(const i of [1,2])await call(i,'join')
 for(const i of [0,1,2])await call(i,'ready')
 return call(0,'start')
}
async function tick(ms){
 let views
 while(ms>0){
  let step=Math.min(8000,ms)
  now+=step;ms-=step
  views=[]
  for(const i of [0,1,2])views.push(await call(i,'poll'))
 }
 return views
}
for(const pool of ['Classic','Underground','VIBE']){
 for(const method of ['random','host','turns']){
  const first=await start(pool,method)
  const second=await call(1,'poll')
  assert(!first.genre&&!second.genre&&!second.choices)
  if(method==='random'){
   assert.equal(first.phase,'spin');assert.deepEqual(first.shortlist,second.shortlist);assert.equal(new Set(first.shortlist).size,8);assert(!('slot' in first));assert(!first.choices)
   assert(!(await tick(6999))[0].genre)
   const all=await tick(1)
   assert(first.shortlist.includes(all[0].genre));assert(all.every(v=>v.genre&&v.genre===all[0].genre))
   continue
  }
  assert.equal(first.chooser,first.me)
  assert(first.choices.includes({Classic:'Jazz',Underground:'Deep House',VIBE:'Late-night driving'}[pool]))
  const category=pool==='VIBE'?'Last bus to Brixton':'90s Jungle'
  const choice={round:1,start:first.start,category}
  await call(1,'choose',choice,true)
  for(const invalid of ['','a','X'.repeat(49),'https://bad.example','S H I T','Send nudes','07900 234567','<script>','@user','DM me']){
   await call(0,'choose',{...choice,category:invalid},true)
  }
  const live=await call(0,'choose',choice)
  assert.equal(live.genre,category);assert.equal(live.phase,'submit')
  assert(!live.choices)
  assert.equal((await call(2,'poll')).start,live.start)
  await call(0,'choose',choice,true)
  const turn=method==='host'?0:1
  const next=(await tick(59000))[turn]
  assert.equal(next.round,2)
  assert.equal(next.me,next.chooser)
  assert(next.choices)
  await call(turn,'choose',{round:2,start:next.start,category:category.toUpperCase()},true)
  await call(turn,'choose',{round:2,start:next.start,category:next.choices[0]})
  const third=await tick(59000)
  assert(third[method==='host'?0:2].choices)
  assert.equal((await tick(30000))[0].phase,'spin')
  const [after]=await tick(7000)
  assert(after.genre!==category&&after.genre!==next.choices[0])
 }
}
await start('VIBE','turns')
await call(0,'leave')
const fallback=await call(1,'poll')
assert.equal(fallback.phase,'spin')
assert(!fallback.genre&&!fallback.choices)
assert.equal(fallback.host,fallback.me)
await start('Classic','host')
for(let i=0;i<3;i++){now+=8000;await call(1,'poll');await call(2,'poll')}
assert.equal((await call(1,'poll')).phase,'spin')
await call(1,'chat',{message:'Send pics'},true)
await call(1,'chat',{message:'Nice track!'})
await call(1,'voicePolicy',{policy:'always'})
assert.equal((await call(1,'poll')).voiceAvailable,false)
now+=9200
globalThis.fetch=async()=>Response.json({title:'Demo (Explicit)'})
await call(1,'submit',{round:1,url:'https://youtu.be/aaaaaaaaaaa'},true)
await call(1,'settings',{s:{method:'invalid'}},true)
console.log('Selection privacy, rotation, validation, timeouts, host loss, chat, media and voice safeguards passed')
const settings={pool:'Classic',rounds:3,search:30,listen:60,public:true}
code=(await call(3,'create',{s:settings})).code
await call(3,'chat',{message:'Nice track!'},true)
assert.equal((await call(3,'chat',{message:'Nice pick!'})).chat[0].message,'Nice pick!')
await call(3,'settings',{s:{...settings,public:false}})
now+=1000
await call(3,'chat',{message:'Nice track!'},true)
// Simulate a reconnect and a missed pick at the exact server deadline.
globalThis.fetch=async url=>Response.json({title:'Record '+String(url).slice(-1),author_name:'Test'})
const spin=await start('Classic','random')
const [draw]=await tick(7000)
assert.equal(draw.start,spin.end+2200)
assert.equal(draw.s.search,45)
assert.equal(draw.end-draw.start,45000)
await call(0,'submit',{round:1,url:'https://youtu.be/aaaaaaaaaaa'},true)
await tick(2200)
await call(0,'submit',{round:1,url:'https://youtu.be/aaaaaaaaaaa'})
await call(1,'submit',{round:1,url:'https://youtu.be/aaaaaaaaaab'})
for(let i=0;i<5;i++){now+=8000;await call(0,'poll');await call(1,'poll')}
now+=4999
const returning=await call(2,'poll')
assert.equal(returning.phase,'submit')
assert.equal(returning.end-now,1)
now++
await call(2,'submit',{round:1,url:'https://youtu.be/aaaaaaaaaac'},true)
const listening=await call(2,'poll')
assert.equal(listening.phase,'listen')
assert.equal(listening.end-listening.start,60000)
assert.equal(listening.players.filter(p=>p.missed).length,1)
assert(listening.players.find(p=>p.id===returning.me).missed)
const ballots=await tick(130000)
for(const [i,v] of ballots.entries()){
 assert.equal(v.phase,'vote')
 assert(!v.tracks.some(t=>'votes' in t))
 await call(i,'vote',{round:1,ids:[v.tracks.find(t=>!t.mine).key]})
}
const result=await call(0,'poll')
assert.equal(result.phase,'results')
assert.equal(result.tracks.reduce((n,t)=>n+t.votes,0),3)
const turn={round:1,start:result.start}
await call(1,'next',turn,true)
assert.equal((await call(0,'next',turn)).round,2)
await call(0,'next',turn,true)
console.log('45-second deadline, rejoin, missed pick, vote reveal and host advancement passed')
DB.close()
