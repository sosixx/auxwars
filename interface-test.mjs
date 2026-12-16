import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
const source=f=>readFileSync('worker/'+f,'utf8')
const page=await (await app.fetch(new Request('https://example.org/'),{})).text()
const code=page.split('<script>')[1].split('</script>')[0]
new Function(code)
assert.equal(page.match(/ data-home(?=[ >])/g).length,3)
assert(page.includes('href="#awBin"')&&page.includes('id="awBin"'))
assert(page.includes('href="#awWord"')&&page.includes('id="awWord"'))
assert(!new RegExp(['genre','clash'].join('[ _-]*'),'i').test(page))
assert(!page.includes('__BASE_URL__'))
assert(page.includes('https://example.org/share.png'))
assert.equal((await app.fetch(new Request('https://example.org/share.png'),{})).headers.get('content-type'),'image/png')
const {defaults,pools}=new Function(source('genres.js')+';return {defaults,pools}')()
const presets=new Function(code.split('\n')[0]+';return quickChat')()
assert.deepEqual(presets,new Function(source('genres.js')+';return quickChat')())
assert.equal(defaults.listen,60)
assert.equal(defaults.search,45)
assert(!page.includes('#wire')&&!page.includes('translate(46 506)'))
assert(page.includes('Pick a track. Battle your friends. Vote for the winner.'))
assert.equal(defaults.method,'random')
assert(!page.includes('adult:true')&&!page.includes('name="age"')&&!page.includes('I am at least 18'))
assert(page.includes('Players Take Turns')&&page.includes('Advanced settings'))
assert.equal(pools.Classic.length,27)
assert.equal(new Set(pools.Underground).size,pools.Underground.length)
assert(pools.Underground.length>=100)
assert.equal(new Set(pools.VIBE).size,120)
assert(!page.includes('Microhouse')&&!page.includes('4AM warehouse rave')&&!page.includes('const pools='))
assert(!page.includes('r.genre)*')&&!page.includes('r.wheel'))
const client=source('client.js')
const logic=client.slice(client.indexOf('function mainMenu()'),client.indexOf("on('leave',mainMenu)"))
for(const phase of [null,'lobby','choose','spin','submit','listen','vote','results','final']){
 let handlers={},left=0,closed=0,shown=0,home=0
 const menu=new Function('state','dialog','on','act','$','closePanel','history','window','list',logic+';return mainMenu')
 const invoke=menu(phase?{phase}:null,()=>shown++,(key,fn)=>handlers[key]=fn,async a=>{assert.equal(a,'leave');left++;return true},()=>({close(){closed++}}),()=>home++,{replaceState(){}},{scrollTo(){}},()=>{})
 invoke()
 if(!phase){assert.equal(home,1);assert.equal(shown,0);continue}
 assert.equal(shown,1)
 handlers.stay()
 assert.equal(left,0)
 assert.equal(closed,1)
 invoke()
 await handlers.yes()
 assert.equal(left,1)
}
const localStorage={mediaChoice:'reject',mediaPolicy:'test'}
const media=new Function('localStorage','state','offset','esc',"const policyVersion='test';"+source('media.js')+';return {embed,readTime,valid:optIn}')(localStorage,{s:defaults,start:Date.now()},0,String)
assert.equal(media.readTime('1:30'),90)
assert.throws(()=>media.readTime('1:61'))
let track={provider:'YouTube',offset:90,id:'aaaaaaaaaaa',url:'https://www.youtube.com/watch?v=aaaaaaaaaaa'}
assert(!media.embed(track).includes('<iframe'))
assert(!media.valid())
assert(source('media.js').includes('new YT.Player'))
localStorage.mediaChoice='reject'
assert(!media.valid())
console.log('Branding, navigation handler for all phases, consent, cue bounds and mode checks passed')
