import assert from 'node:assert/strict'
import {database} from './scripts/db.mjs'
import {encode} from 'fast-png'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
const origin='https://example.org',DB=database(),env={APP_ORIGIN:origin,BETTER_AUTH_SECRET:crypto.randomUUID()+crypto.randomUUID(),DB}
function client(){
 let jar=new Map(),token=crypto.randomUUID()
 return async function call(action,data={},bad=false){
 if(action instanceof URL)return app.fetch(new Request(action,{headers:{'cf-connecting-ip':'127.0.0.1',cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}}),env)
 const auth=action.startsWith('/'),url=auth?'/api/auth'+action:'/api'
 let r=await app.fetch(new Request(origin+url,{method:'POST',headers:{origin,'content-type':'application/json',cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),'cf-connecting-ip':'127.0.0.1'},body:JSON.stringify(auth?data:{action,token,...data})}),env)
 let v=await r.json()
 assert.equal(r.ok,!bad,action+' '+(v.error||''))
 for(let c of r.headers.getSetCookie()){
 let [k,val]=c.split(';')[0].split('=')
 if(val)jar.set(k,val);else jar.delete(k)
 }
 return v
 }
}
const user=client(),guest=client(),credentials={email:'example@example.org',password:crypto.randomUUID()},policy={terms:'2026-12-13.2',privacy:'2026-12-13.2'}
await user('/sign-up/email',{...credentials,name:'Player'},true)
await user('/sign-up/email',{...credentials,name:'Player',terms:policy.terms},true)
await user('/sign-up/email',{...credentials,name:'Player',privacy:policy.privacy},true)
await user('/sign-in/social',{provider:'google',requestSignUp:true,terms:policy.terms},true)
await user('/sign-up/email',{...credentials,name:'Player',...policy})
let me=await user('me')
assert.equal(me.user?.name,'Player')
assert.equal(me.user.terms,policy.terms)
assert.equal((await guest('me')).user,undefined)
await user('/sign-out')
assert(!(await user('me')).user)
await user('/sign-in/email',credentials)
const png=Buffer.from(encode({width:192,height:192,data:new Uint8Array(192*192*4).fill(175),channels:4})).toString('base64')
await user('profile',{name:'DJ One',image:'upload',png:'oops'},true)
await user('profile',{name:'DJ One',image:'upload',png})
me=await user('me')
assert.equal(me.user.name,'DJ One')
assert(me.user.picture.startsWith('/portrait/'))
assert.equal((await app.fetch(new Request(origin+me.user.picture),env)).status,404)
assert.equal((await user(new URL(me.user.picture,origin))).status,200)
console.log('Account and portrait passed')

const oldFetch=globalThis.fetch,original=Date.now
let now=Date.now()
Date.now=()=>now
globalThis.fetch=async url=>Response.json({title:'Track '+url.slice(-2),author_name:'Example'})
for(const pool of ['Classic','Underground','VIBE']){
 const s={public:true,pool,rounds:1,search:60,listen:60,ranked:false}
 const {code}=await user('create',{s})
 const call=(who,a,data={})=>who(a,{code,round:1,...data})
 const other=await call(guest,'join',{name:'Guest'})
 assert.equal(other.players.length,2)
 assert(!other.players.some(p=>p.pic))
 assert.equal((await guest('list')).find(r=>r.code===code).pool,pool)
 await call(user,'ready');await call(guest,'ready')
 const spinning=await call(user,'start')
 assert.equal(spinning.phase,'spin')
 assert(!('genre' in spinning)&&!('wheel' in spinning))
 now+=6999
 const late=await call(guest,'poll')
 assert.deepEqual(spinning.shortlist,late.shortlist);assert(!("slot" in late));assert.equal(spinning.end,late.end)
 assert(!('genre' in late)&&!('wheel' in late))
 now++
 const draw=await call(guest,'poll')
 assert(draw.genre&&draw.genre===(await call(user,'poll')).genre)
 now-=7000
 await guest('settings',{code,s},true)
 now+=9201
 await call(user,'submit',{url:'https://youtu.be/aaaaaaaaaaa',start:90})
 assert.equal((await call(guest,'poll')).tracks.length,0)
 let state=await call(guest,'submit',{url:'https://youtu.be/bbbbbbbbbbb',start:0})
 for(let i=0;i<2;i++){
 const same=await call(user,'poll')
 assert.equal(same.start,state.start);assert.equal(same.end,state.end)
 assert.equal(state.end-state.start,60000)
 assert.equal(state.phase,'listen');assert.equal(state.index,i)
 assert.equal(state.start-now,5000);now+=64999
 assert.equal((await call(guest,'poll')).phase,'listen')
 now++
 state=await call(guest,'poll')
 }
 assert.equal(state.phase,'vote')
 assert.equal(state.tracks.find(t=>!t.mine).offset,90)
 assert(!state.tracks.some(t=>t.by))
 await call(guest,'vote',{ids:[state.tracks.find(t=>!t.mine).key]})
 await call(user,'vote',{ids:[]})
 now+=14000
 assert.equal((await call(user,'poll')).phase,'final')
 await call(user,'leave')
 const after=await call(guest,'poll')
 assert.equal(after.me,after.host);assert.equal(after.players.length,1)
 await call(guest,'leave');await user('poll',{code},true)
}
let record=await user('export')
assert.deepEqual(record.user.games.map(g=>g.mode).sort(),['Classic','Underground','VIBE'])
assert(record.user.games.every(g=>g.won===1&&g.votes===1&&JSON.parse(g.genres).length===1))
assert(!Object.keys(record.user).includes('password'))
Date.now=original;globalThis.fetch=oldFetch
console.log('Guest and registered games, clocks, cue points, host transfer and statistics passed')
let msg
env.SEND_MAIL=async mail=>{msg=mail}
env.GOOGLE_CLIENT_ID='fixture';env.GOOGLE_CLIENT_SECRET=crypto.randomUUID()
const google=await guest('/sign-in/social',{provider:'google'})
assert.equal(new URL(google.url).hostname,'accounts.google.com')
assert.equal(new URL(google.url).searchParams.get('redirect_uri'),origin+'/api/auth/callback/google')
await guest('/sign-in/social',{provider:'google',requestSignUp:true},true)
env.DISCORD_CLIENT_ID='fixture';env.DISCORD_CLIENT_SECRET=crypto.randomUUID()
await user('/link-social',{provider:'discord'},true)
await user('/send-verification-email',{email:credentials.email})
const verification=msg.text.split('\n\n')[1]
const verify=await app.fetch(new Request(verification,{headers:{'cf-connecting-ip':'127.0.0.1'}}),env)
assert(verify.status===302||verify.status===200)
assert.equal((await user('me')).user.verified,true)
env.MODERATOR_EMAILS=credentials.email
const moderator=await user('me')
assert(moderator.staff)
const room=await user('create',{s:{public:true,pool:'Classic',rounds:3,listen:60,search:60}})
const joined=await guest('join',{code:room.code,name:'Testguest'})
await guest('chat',{code:room.code,message:'Hello!'})
const {id}=await user('report',{code:room.code,player:joined.me,kind:'Safety',detail:'Test case for moderation'})
await user('block',{code:room.code,player:joined.me})
assert.equal((await user('poll',{code:room.code})).chat.length,0)
assert.equal((await guest('list')).length,0)
await user('unblock',{subject:(await user('me')).blocks[0].subject})
assert.equal((await user('poll',{code:room.code})).chat.length,1)
await guest('queue',{},true)
assert.equal((await user('queue'))[0].id,id)
await user('moderate',{id,decision:'Suspend',note:'Test restriction'})
await guest('poll',{code:room.code},true)
assert.equal((await user('reports'))[0].status,'closed')
await user('leave',{code:room.code})
console.log('Verification, reports, block, unblock and moderation passed')
const link=await user('/link-social',{provider:'discord'})
const loginURL=new URL(link.url)
assert.equal(loginURL.hostname,'discord.com')
const callback=new URL(loginURL.searchParams.get('redirect_uri'))
callback.searchParams.set('state',loginURL.searchParams.get('state'))
callback.searchParams.set('code','fixture')
globalThis.fetch=async req=>{
 let url=String(req.url||req)
 if(url.includes('oauth2/token'))return Response.json({access_token:'fixture-only',token_type:'Bearer',expires_in:3600,scope:'identify email'})
 if(decodeURI(url).replace('%40','@').endsWith('users/@me'))return Response.json({id:'123456789011',email:credentials.email,verified:true,avatar:'example',username:'fixture'})
 throw Error('Unexpected provider route '+new URL(url).pathname)
}
const linked=await user(callback)
globalThis.fetch=oldFetch
assert.equal(linked.status,302)
const discord=(await user('me')).user.accounts.find(a=>a.provider==='discord')
assert(discord?.url,'Discord callback must retain provider photo')
await user('/unlink-account',{accountId:discord.id})
assert.equal((await user('me')).user.accounts.length,1)
console.log('Discord linking and unlinking passed using a provider fixture')
await user('/request-password-reset',{email:credentials.email})
const reset=await app.fetch(new Request(msg.text.split('\n\n')[1],{headers:{'cf-connecting-ip':'127.0.0.1'}}),env)
const resetToken=new URL(reset.headers.get('location')).searchParams.get('token')
credentials.password=crypto.randomUUID()
await user('/reset-password',{token:resetToken,newPassword:credentials.password})
assert(!(await user('me')).user)
await user('/sign-in/email',credentials)
await user('/delete-user',{password:credentials.password})
assert.equal((await user('me')).user,undefined)
for(const t of ['portraits','account','outcomes','user','session','providers'])assert.equal(DB.prepare('SELECT count(*) AS n FROM '+t).first().n,0,t)
console.log('Password recovery, revocation, account deletion and associated records passed')
