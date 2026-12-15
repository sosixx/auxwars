import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=readFileSync('worker/server.js','utf8')
const {search,parseLink}=new Function(src.slice(0,src.indexOf('function configure'))+';return {search,parseLink}')()
const id='aaaaaaaaaaa',b={q:'Artist title remix',provider:'YouTube'}
assert.equal(parseLink('https://youtu.be/'+id+'?t=1m23s').offset,83)
assert.equal(parseLink('https://www.youtube.com/watch?v='+id+'&start=30').offset,30)
await assert.rejects(search({},b),/not configured/)
const original=globalThis.fetch
let calls=0
const env={YOUTUBE_API_KEY:'local-test'}
globalThis.fetch=async(url,options)=>{
 calls++
 assert(!url.includes(env.YOUTUBE_API_KEY))
 assert.equal(options.headers['X-Goog-Api-Key'],env.YOUTUBE_API_KEY)
 const ids=[id,'bbbbbbbbbbb','ccccccccccc','ddddddddddd']
 if(url.includes('/search?')){
  assert(url.includes('videoEmbeddable=true')&&url.includes('safeSearch=strict'))
  return Response.json({items:ids.map(videoId=>({id:{videoId}}))})
 }
 return Response.json({items:ids.map((id,i)=>({id,snippet:{title:'Example',channelTitle:'Channel'},status:{embeddable:i!==1,privacyStatus:i===2?'private':'public',uploadStatus:'processed'},contentDetails:{duration:'PT1H3M4S',contentRating:i===3?{ytRating:'ytAgeRestricted'}:{}}}))})
}
const [rows,same]=await Promise.all([search(env,b),search(env,b)])
assert.equal(rows.length,1);assert.equal(rows[0].duration,3784);assert.deepEqual(rows,same)
await search(env,{...b,q:b.q.toUpperCase()});assert.equal(calls,2)
for(const [reason,msg] of [['keyInvalid',/credentials/],['quotaExceeded',/limit reached/]]){
 globalThis.fetch=async()=>Response.json({error:{errors:[{reason}]}},{status:403})
 await assert.rejects(search(env,{...b,q:reason}),msg)
}
globalThis.fetch=original
console.log('Search fixtures passed: filtering, duration, caching, duplicate calls, credentials, quota, link timestamps')

const media=readFileSync('worker/media.js','utf8')
const ui={ytMount:{isConnected:true},enableAudio:{},playStatus:{},trackLink:{}}
let events,instance,plays=0,stops=0,destroyed=0,bounds
class Player{
 constructor(el,conf){events=conf.events;instance=this}
 loadVideoById(v){bounds=v}
 playVideo(){plays++}
 stopVideo(){stops++}
 destroy(){destroyed++}
 seekTo(){}
 unMute(){}
 getVolume(){return 100}
}
const localStorage={mediaChoice:'accept',mediaPolicy:'test'}
const api=new Function('window','location','$','state','localStorage','policyVersion','esc',media+';return {embed,stopMedia}')({YT:{Player}},{origin:'https://auxwars.io'},id=>ui[id],{s:{listen:60}},localStorage,'test',String)
api.embed({provider:'YouTube',offset:83,id,url:'https://youtu.be/'+id})
await new Promise(done=>setImmediate(done))
const event={target:instance}
events.onReady(event)
assert.deepEqual(bounds,{videoId:id,startSeconds:83,endSeconds:143})
events.onAutoplayBlocked(event)
assert.equal(ui.enableAudio.hidden,false)
ui.enableAudio.onclick();assert.equal(plays,1)
events.onError({...event,data:150});assert.match(ui.playStatus.textContent,/restricted/)
api.stopMedia()
assert.equal(stops,1);assert.equal(destroyed,1)
console.log('Player fixtures passed: blocked autoplay, audio recovery, errors, preview bounds, disposal')
