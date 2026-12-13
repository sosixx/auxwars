import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
import {database} from './scripts/db.mjs'
const DB=database()
let now=Date.now(),code
Date.now=()=>now
globalThis.fetch=async url=>Response.json({title:'Song '+url.slice(-2),author_name:'Artist'})
const users=Array.from({length:13},()=>crypto.randomUUID())
async function call(i,action,data={},bad=false){
 let req=new Request('https://example.org/api',{method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:JSON.stringify({action,name:'Player '+i,token:users[i],round:1,code,...data})})
 let res=await app.fetch(req,{DB}),r=await res.json()
 assert.equal(res.ok,!bad,action+' '+(r.error||''))
 return r
}
let s={public:true,pool:'Classic',custom:[],rounds:2,search:30,listen:15,ranked:true}
code=(await call(0,'create',{s})).code
assert.equal((await call(1,'list'))[0].code,code)
await Promise.all([1,2].map(i=>call(i,'join')))
await call(1,'settings',{s},true)
await call(1,'voicePolicy',{policy:'off'},true)
await call(1,'voiceRestrict',{player:(await call(0,'poll')).me,restrict:true},true)
await call(0,'start',{},true)
await call(2,'chat',{message:'Private free text'},true)
await call(2,'chat',{message:'Hello!'})
assert.equal((await call(1,'poll')).chat[0].message,'Hello!')
for(let i=0;i<3;i++)await call(i,'ready')
let spin=await call(0,'start');assert(!('genre' in spin)&&!('wheel' in spin))
now+=7100
let firstDraw=(await call(1,'poll')).genre
for(let i=0;i<3;i++){
 let url='https://youtu.be/aaaaaaaaaa'+i
 await call(i,'submit',{url})
 if(!i){
 assert.equal((await call(1,'poll')).tracks.length,0)
 await call(1,'submit',{url},true)
 }
}
now+=45000
for(let i=0;i<3;i++){
 let v=await call(i,'poll')
 assert.equal(v.phase,'vote')
 assert(!v.tracks.some(t=>t.by||t.points))
 let ids=v.tracks.filter(t=>!t.mine).map(t=>t.key)
 await call(i,'vote',{ids:v.tracks.slice(0,3).filter(t=>t.mine).map(t=>t.key).concat(ids[0])},true)
 let result=await call(i,'vote',{ids})
 await call(i,'vote',{ids},true)
 if(i===2)assert.equal(result.players.reduce((n,x)=>n+x.score,0),15)
}
now+=23000
let next=await call(1,'poll')
assert(next.genre&&next.genre!==firstDraw)
assert.equal(next.host,next.me)
now+=60000
assert.equal((await call(0,'poll')).phase,'final')
code=(await call(0,'create',{s:{...s,public:false}})).code
assert.equal((await call(0,'list')).length,0)
await call(1,'join')
await call(0,'ready');await call(1,'ready');await call(0,'start')
now+=8000
for(let i=0;i<2;i++)await call(i,'submit',{url:'https://youtu.be/bbbbbbbbbb'+i})
now+=30000
let v=await call(0,'poll')
await call(0,'vote',{ids:[v.tracks.find(t=>!t.mine).key]})
assert.equal((await call(1,'vote',{ids:[]})).players[1].score,1)
code=(await call(0,'create',{s})).code
for(let i=1;i<12;i++)await call(i,'join')
await call(12,'join',{},true)
console.log('Multiplayer checks passed')


// Practice rooms use the same server phases and scoring as ordinary games.
await call(0,'create',{s,bots:2},true)
const practice={...s,public:false,rounds:1,ranked:false}
let room=await call(0,'create',{s:practice,bots:2})
code=room.code
assert.equal(room.players.filter(p=>p.bot&&p.ready).length,2)
await call(1,'join')
await call(1,'bots',{bots:0},true)
await call(0,'settings',{s},true)
await call(1,'leave')
await call(0,'ready')
room=await call(0,'start')
async function skip(r){return call(0,'skip',{phase:r.phase,start:r.start})}
room=await skip(room)
assert.equal(room.phase,'submit')
room=await call(0,'sample')
now+=5000
room=await call(0,'poll')
assert.equal(room.phase,'listen')
assert.equal(room.count,3)
for(let i=0;i<3;i++){
 assert.equal(room.index,i)
 assert(!room.tracks.some(t=>t.by))
 now+=1000
 room=await skip(room)
}
assert.equal(room.phase,'vote')
room=await call(0,'vote',{ids:[room.tracks.find(t=>!t.mine).key]})
now+=4500
room=await call(0,'poll')
assert.equal(room.phase,'results')
assert.equal(room.players.reduce((sum,p)=>sum+p.score,0),3)
assert.equal((await skip(room)).phase,'final')
room=await call(0,'reset')
assert.equal(room.players.filter(p=>p.bot&&p.ready).length,2)
room=await call(0,'bots',{bots:1})
assert.equal(room.players.length,2)
await call(0,'ready');room=await call(0,'start')
now+=8000
room=await call(0,'sample')
now+=4000
room=await call(0,'poll')
assert.equal(room.count,2)
now+=31000
room=await call(0,'vote',{ids:[]})
now+=5000
room=await call(0,'poll')
assert.equal(room.phase,'results')
console.log('Practice rooms passed')
s={public:false,pool:'Underground',rounds:2,search:30,ranked:false}
for(const phase of ['lobby','spin','submit','listen','vote','results']){
 let room=await call(0,'create',{s})
 code=room.code
 assert.equal(room.s.listen,60)
 for(const i of [1,2])await call(i,'join')
 if(phase!=='lobby'){
 for(let i=0;i<3;i++)await call(i,'ready')
 await call(0,'start')
 if(phase!=='spin')now+=8000
 if(['listen','vote','results'].includes(phase)){
 for(let i=0;i<3;i++)await call(i,'submit',{url:'https://youtu.be/dddddddddd'+i})
 if(phase!=='listen')now+=180000
 if(phase==='results')now+=40000
 }
 }
 assert.equal((await call(0,'poll')).phase,phase)
 await call(1,'poll')
 await call(0,'leave')
 let peer=await call(1,'poll')
 assert.equal(peer.phase,phase)
 assert.equal(peer.host,peer.me)
 assert.equal(peer.players.length,2)
 assert.equal((await call(2,'poll')).players.length,2)
 await call(0,'poll',{},true)
 await call(1,'leave')
 assert.equal((await call(2,'poll')).phase,'lobby')
 await call(2,'leave')
}
console.log('Explicit exits and host migration in lobby and all timed phases passed')

// The practice host can accelerate time but sees no upcoming draws.
let vibe=await call(0,'create',{s:{...practice,pool:'VIBE',rounds:10,listen:15},bots:1})
code=vibe.code
assert.equal(vibe.s.listen,60)
await call(0,'ready')
vibe=await call(0,'start')
const drawn=new Set()
for(let round=1;round<=10;round++){
 assert.equal(vibe.phase,'spin')
 assert(!('genre' in vibe)&&!('wheel' in vibe))
 vibe=await skip(vibe)
 assert.equal(vibe.phase,'submit')
 assert(!drawn.has(vibe.genre))
 drawn.add(vibe.genre)
 while(vibe.phase!=='spin'&&vibe.phase!=='final')vibe=await skip(vibe)
}
assert.equal(drawn.size,10)
console.log('Ten distinct VIBE prompts with hidden draws and 60-second playback passed')
