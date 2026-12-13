const check=(ok,msg='Invalid move')=>{if(!ok)throw Error(msg)}
const random=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=random(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function parseLink(s){
 let u;try{u=new URL(s)}catch{}
 check(u&&['https:','http:'].includes(u.protocol),'Paste a full YouTube or Spotify track URL')
 let h=u.hostname.replace(/^(m|www|music)\./,''),p=u.pathname.split('/'),id
 if(h==='open.spotify.com'){
 id=u.pathname.match(/^\/(?:intl-\w+\/)?track\/([\w]{22})\/?$/)?.[1]
 if(id)return {provider:'Spotify',id,url:'https://open.spotify.com/track/'+id}
 }
 if(h==='youtu.be')id=p[1]
 if(h==='youtube.com')id=p[1]==='watch'?u.searchParams.get('v'):['embed','shorts','live'].includes(p[1])?p[2]:null
 if(/^[\w-]{11}$/.test(id||''))return {provider:'YouTube',id,url:'https://www.youtube.com/watch?v='+id}
 throw Error('Use a single YouTube video or Spotify track.')
}
async function remote(url,options){
 let res=await fetch(url,{...options,signal:AbortSignal.timeout(7000)}).catch(()=>null)
 check(res?.ok,'Provider unavailable or item restricted. Try another track or paste a direct link.')
 return res.json()
}
async function lookup(url){
 let t=parseLink(url),yt=t.provider==='YouTube'
 let m=await remote((yt?'https://www.youtube.com/oembed?format=json&url=':'https://open.spotify.com/oembed?url=')+encodeURIComponent(t.url))
 check(m.title,'Track unavailable')
 return {...t,title:m.title.slice(0,200),artist:m.author_name||'',art:m.thumbnail_url||''}
}
let access,expires=0
async function search(env,b){
 let q=encodeURIComponent(String(b.q).trim().slice(0,100))
 check(q,'Enter a search')
 if(b.provider==='Spotify'){
 check(env.SPOTIFY_CLIENT_ID&&env.SPOTIFY_CLIENT_SECRET,'Spotify search needs server credentials. Search on Spotify and paste a link.')
 if(Date.now()>expires){
 let auth=await remote('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:'Basic '+btoa(env.SPOTIFY_CLIENT_ID+':'+env.SPOTIFY_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'})
 access=auth.access_token;expires=Date.now()+3000000
 }
 let data=await remote('https://api.spotify.com/v1/search?type=track&limit=8&market=GB&q='+q,{headers:{Authorization:'Bearer '+access}})
 return data.tracks.items.filter(Boolean).map(t=>({title:t.name,artist:t.artists.map(a=>a.name).join(', '),art:t.album.images[0]?.url,url:t.external_urls.spotify}))
 }
 check(env.YOUTUBE_API_KEY,'YouTube search needs a server key. Search on YouTube and paste a link.')
 let data=await remote('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q='+q+'&key='+encodeURIComponent(env.YOUTUBE_API_KEY))
 return data.items.map(t=>({title:t.snippet.title,artist:t.snippet.channelTitle,art:t.snippet.thumbnails.default.url,url:'https://www.youtube.com/watch?v='+t.id.videoId}))
}
function configure(s){
 if(s?.listen===undefined)s={...s,listen:60}
 check(s&&poolNames.includes(s.pool)&&[1,2,3,5,7,10].includes(s.rounds)&&[30,60,90,120,180].includes(s.search)&&[15,30,45,60,90].includes(s.listen), 'Select a game mode and valid timers.')
 check(['always','listen','off'].includes(s.voice??'listen'),'Invalid voice setting')
 return {pool:s.pool,voice:s.voice??'listen',rounds:s.rounds,listen:s.pool==='VIBE'?60:s.listen,search:s.search,public:!!s.public,ranked:!!s.ranked}
}
const active=(p,n)=>!p.left&&n-p.seen<22000
function phase(r,name,n,duration=0){r.phase=name;r.start=n;r.end=duration?n+duration*1000:0}
function depart(r,p,n){
 p.left=true;p.ready=false
 if(p.id===r.host)r.host=r.players.find(x=>!x.bot&&active(x,n))?.id
 const remaining=r.players.filter(x=>!x.left)
 if(r.phase==='lobby')r.players=remaining
 else if(r.phase!=='final'&&remaining.length===1&&!remaining[0].bot){
 r.players=remaining
 Object.assign(remaining[0],{ready:false,vote:null,score:0,delta:0})
 Object.assign(r,{tracks:[],used:[],round:0,genre:null,index:0,match:null})
 phase(r,'lobby',n)
 }
}
function spin(r,n){
 if(r.round>0)r.players=r.players.filter(p=>!p.left)
 if(r.round===0){r.recorded=false;r.match=crypto.randomUUID();r.players.forEach(x=>{x.wins=[];x.received=0})}
 let a=pools[r.s.pool]||pools.Classic
 let choices=a.filter(g=>!r.used.includes(g))
 if(!choices.length){choices=a;r.used=[]}
 r.genre=choices[random(choices.length)];r.used.push(r.genre)
 r.slot=random(12)
 r.round++;r.tracks=[];r.index=0;r.players.forEach(p=>{p.vote=null;p.delta=0})
 phase(r,'spin',n,7)
}
function options(r,p){return r.tracks.filter(t=>t.by!==p.id)}
function finish(r,n){
 for(let t of r.tracks)t.points=0
 for(let p of r.players)for(let [i,id] of (p.vote||[]).entries()){
 let t=r.tracks.find(t=>t.key===id)
 t.points+=r.s.ranked&&r.players.length>2?3-i:1
 }
 for(let p of r.players){
 p.delta=r.tracks.find(t=>t.by===p.id)?.points||0
 p.score+=p.delta
 p.received=(p.received||0)+r.players.filter(v=>v.vote?.some(k=>r.tracks.some(t=>t.key===k&&t.by===p.id))).length
 if(p.delta>0&&p.delta===Math.max(...r.tracks.map(t=>t.points)))(p.wins??=[]).push(r.genre)
 }
 phase(r,'results',n,14)
}

const samples=[
 ['FGBhQbmPwH8','One More Time','Daft Punk'],
 ['5NV6Rdv1a3I','Get Lucky','Daft Punk feat. Pharrell Williams & Nile Rodgers'],
 ['y6120QOlsfU','Sandstorm','Darude'],
 ['9EcjWd-O4jI','Pump Up The Jam','Technotronic'],
 ['4JkIs37a2JE','Virtual Insanity','Jamiroquai'],
 ['etviGf1uWlg','Groove Is In The Heart','Deee-Lite'],
 ['0J2QdDbelmY','Seven Nation Army','The White Stripes'],
 ['L_jWHffIx5E','All Star','Smash Mouth'],
 ['dQw4w9WgXcQ','Never Gonna Give You Up','Rick Astley']
]
function samplePick(r,p){
 const available=samples.filter(([id])=>!r.tracks.some(t=>t.id===id))
 if(!available.length)return
 const [id,title,artist]=available[random(available.length)]
 r.tracks.push({provider:'YouTube',id,title,artist,art:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',url:'https://www.youtube.com/watch?v='+id,key:crypto.randomUUID(),by:p.id})
}
function bots(r,count){
 const people=r.players.filter(p=>!p.bot&&!p.left)
 check(!r.s.public&&[0,1,2].includes(count)&&people.length+count<=12,'Bots require a private room with enough seats.')
 r.players=people
 for(const p of people)p.ready=false
 for(let i=0;i<count;i++){
 let name=['DJ Echo','MC Orbit'][i]
 while(r.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))name+='!'
 r.players.push({bot:true,id:crypto.randomUUID(),name,ready:true,avatar:i+2,score:0})
 }
}
function botTurns(r,n){
 let i=0
 for(const p of r.players.filter(x=>x.bot)){
 if(n-r.start<1800+1400*i++&&n<r.end)continue
 if(r.phase==='submit'&&!r.tracks.some(t=>t.by===p.id))samplePick(r,p)
 if(r.phase==='vote'&&!p.vote){
 const count=r.players.length===2?random(2):r.s.ranked?3:1
 p.vote=shuffle(options(r,p)).slice(0,count).map(t=>t.key)
 }
 }
}
function advance(r,n){
 for(let i=0;i<200;i++){
 botTurns(r,n)
 let due=r.end&&n>=r.end,at=due?r.end:n
 if(r.phase==='spin'&&due)phase(r,'submit',at,r.s.search)
 else if(r.phase==='submit'&&(due||r.players.every(p=>p.left||r.tracks.some(t=>t.by===p.id)))){
 shuffle(r.tracks)
 if(r.tracks.length)phase(r,'listen',at,r.s.listen)
 else finish(r,at)
 }else if(r.phase==='listen'&&due){
 if(++r.index<r.tracks.length)phase(r,'listen',at,r.s.listen)
 else phase(r,'vote',at,40)
 }else if(r.phase==='vote'&&(due||r.players.every(p=>p.left||p.vote||!options(r,p).length)))finish(r,at)
 else if(r.phase==='results'&&due){
 if(r.round===r.s.rounds)phase(r,'final',at)
 else spin(r,at)
 }else break
 }
}
function update(r,b,n,track,who,blocked){
 let a=b.action,P=r.players
 if(r.phase==='lobby')r.players=P=P.filter(p=>!p.left&&(p.bot||p.token===b.token||n-p.seen<90000))
 let p=P.find(x=>x.token===b.token&&!x.left)
 if(p)check(!p.subject||p.subject===who.subject,'Session expired')
 if(!p&&['create','join'].includes(a)){
 P.forEach(x=>x.ready=!!x.bot)
 check(r.phase==='lobby','Game already started')
 check(P.length<12,'Room full')
 check(b.adult===true,'Confirm you are 18 or older to play.')
 check(!P.some(x=>x.subject===who.subject||blocked.has(x.subject)),'Room unavailable for this profile.')
 let name=who.u?.name||String(b.name||'').trim()
 check(name&&name.length<=20&&!P.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Choose a unique name up to 20 characters')
 P.push(p={uid:who.u?.id,subject:who.subject,pic:who.pic,token:b.token,id:crypto.randomUUID(),name,avatar:who.u?Number(who.u.image?.split(':')[1])||0:Number.isInteger(b.avatar)&&b.avatar>=0&&b.avatar<6?b.avatar:0,ready:false,score:0,seen:n})
 }
 check(p,'Session expired')
 if(n-p.seen>6000)p.seen=n
 if(!P.some(x=>x.id===r.host&&active(x,n)))r.host=P.find(x=>!x.bot&&active(x,n))?.id
 advance(r,n)
 P=r.players;const host=p.id===r.host,lobby=r.phase==='lobby'
 const practice=P.some(x=>x.bot)
 if(a==='bots'||(a==='create'&&b.bots)){
 check(lobby&&host)
 bots(r,b.bots);P=r.players
 }else if(a==='sample'){
 check(host&&practice&&r.phase==='submit'&&r.round===b.round&&!r.tracks.some(t=>t.by===p.id))
 samplePick(r,p)
 }else if(a==='skip'){
 check(host&&practice&&r.end&&r.start===b.start&&r.phase===b.phase,'This stage has already changed.')
 r.end=n
 }else if(a==='leave'){
 depart(r,p,n);P=r.players
 }else if(a==='chat'){
 let message=String(b.message||'').trim()
 check(!/https?:|www\.|discord\.gg|\S+@\S+/.test(message.toLowerCase()),"Keep links and contact details out of chat.")
 check(message&&message.length<=240&&n-(p.last||0)>500,'Wait a moment or shorten your message')
 p.last=n;r.chat=[...r.chat,{name:p.name,message,player:p.id,registered:!!p.uid,subject:p.subject,avatar:p.avatar,pic:p.pic}].slice(-50)
 }else if(a==='voicePolicy'){
 check(host&&['always','listen','off'].includes(b.policy))
 r.s.voice=b.policy
 }else if(a==='voiceRestrict'){
 const target=P.find(x=>x.id===b.player&&!x.bot&&!x.left&&x!==p)
 check(host&&target&&typeof b.restrict==='boolean')
 target.voiceRestricted=b.restrict
 }else if(a==='settings'){
 check(lobby&&host);r.s=configure(b.s);check(!practice||!r.s.public,"Remove bots before making this room public.");P.forEach(x=>x.ready=!!x.bot)
 }else if(a==='ready'){
 check(lobby);p.ready=!p.ready
 }else if(a==='start'){
 check(host&&lobby&&P.length>=2&&P.every(x=>x.ready&&(x.bot||active(x,n))),'All players must be ready')
 spin(r,n)
 }else if(a==='submit'){
 check(r.phase==='submit'&&b.round===r.round&&!r.tracks.some(t=>t.by===p.id))
 check(!r.tracks.some(t=>t.url===track.url||t.title.trim().toLowerCase()===track.title.trim().toLowerCase()&&t.artist===track.artist),'Already submitted. Pick another track.')
 r.tracks.push({...track,by:p.id,key:crypto.randomUUID()})
 }else if(a==='vote'){
 let ids=b.ids,o=options(r,p),duo=P.length===2
 check(r.phase==='vote'&&b.round===r.round&&!p.vote&&Array.isArray(ids)&&o.length&&new Set(ids).size===ids.length&&ids.every(id=>o.some(t=>t.key===id))&&(duo?ids.length<=1:ids.length===Math.min(o.length,r.s.ranked?3:1)))
 p.vote=ids
 }else if(a==='reset'){
 check(host&&r.phase==='final')
 r.players=P=P.filter(p=>!p.left);Object.assign(r,{round:0,tracks:[],used:[],genre:null})
 P.forEach(x=>Object.assign(x,{score:0,ready:!!x.bot,vote:null,delta:0}))
 phase(r,'lobby',n)
 }
 advance(r,n)
 P=r.players
 let reveal=['results','final'].includes(r.phase)
 return {now:n,voiceRestricted:!!p.voiceRestricted,me:p.id,code:r.code,host:r.host,s:r.s,round:r.round,phase:r.phase,start:r.start,end:r.end,...(r.phase==='spin'?{slot:r.slot??0}:{genre:r.genre}),index:r.index,chat:r.chat.filter(m=>!blocked.has(m.subject)).map(({subject,...m})=>m),count:r.tracks.length,voted:!!p.vote,submitted:r.tracks.some(t=>t.by===p.id),
 duo:P.length===2,players:P.filter(x=>!x.left).map(({id,name,score,avatar,ready,delta,...rest})=>({id,name:blocked.has(rest.subject)?'Blocked player':name,voiceRestricted:!!rest.voiceRestricted,blocked:blocked.has(rest.subject),pic:blocked.has(rest.subject)?'':rest.pic,avatar,score,ready,delta,registered:!!rest.uid,bot:!!rest.bot,online:!!rest.bot||active(rest,n)})),
 tracks:r.tracks.filter((t,i)=>reveal||r.phase==='vote'||r.phase==='listen'&&i<=r.index||t.by===p.id&&r.phase==='submit').map(({by,...t})=>({...t,mine:by===p.id,by:reveal?by:undefined}))}
}
async function api(b,env,who){
 let db=env.DB,a=b.action,n=Date.now()
 const blocked=new Set((await rows(db,"SELECT CASE WHEN owner=? THEN subject ELSE owner END AS other FROM blocks WHERE owner=? OR subject=?",who.subject,who.subject,who.subject)).map(x=>x.other))
 if(a==='list'){
 let rows=await db.prepare('SELECT data FROM rooms WHERE listed=1 AND updated>? ORDER BY updated DESC LIMIT 60').bind(n-25000).all()
 return rows.results.map(row=>JSON.parse(row.data)).filter(r=>r.players.some(p=>active(p,n))&&r.players.length<12&&!r.players.some(p=>blocked.has(p.subject))).map(r=>({code:r.code,name:r.players.find(p=>p.id===r.host)?.name,pool:r.s.pool,count:r.players.length}))
 }
 check(/^[a-f0-9-]{36}$/.test(b.token),'Invalid player')
 let create=a==='create',code=create?Array.from({length:6},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random(32)]).join(''):String(b.code).toUpperCase()
 let track
 if(['create','join'].includes(a)){
 await limit(db,who.subject+':rooms',25)
 if(create)await expire(db)
 who.pic=await profileImage(db,who.u)
 }
 for(let i=0;i<12;i++){
 let row=create?null:await db.prepare('SELECT data,ver,updated FROM rooms WHERE code=?').bind(code).first()
 check(create||row&&n-row.updated<day,'Room not found')
 let r=create?{code,players:[],chat:[],s:configure(b.s),phase:'lobby',round:0,used:[],tracks:[]}:JSON.parse(row.data)
 n=Date.now()
 if(!poolNames.includes(r.s.pool))r.s.pool=['Mainstream','All Genres'].includes(r.s.pool)?'Classic':'Underground'
 advance(r,n)
 if(['preview','search','submit'].includes(a)&&!track){
 let p=r.players.find(x=>x.token===b.token&&!x.left)
 check(p&&(!p.subject||p.subject===who.subject)&&r.phase==='submit'&&r.end>n,'Submissions closed')
 if(a==='search'?b.provider==='Spotify':parseLink(b.url).provider==='Spotify')check(env.SPOTIFY_GAME_APPROVED==='true','This game needs a compatible YouTube link.')
 if(a==='search'||a==='preview'){
 check(n-(p.query||0)>1000,'Wait a second between searches')
 p.query=n
 }else{track=await lookup(b.url)
 const start=b.start??0
 check(Number.isInteger(start)&&start>=0&&start<=43200&&(track.provider==='YouTube'||start===0),'Choose a valid start time up to 12 hours.')
 track.offset=start;continue}
 }
 let view=update(r,b,n,track,who,blocked),json=JSON.stringify(r),listed=+(r.s.public&&r.phase==='lobby'&&r.players.some(p=>!p.left&&!p.bot))
 if(a==='leave'&&!r.players.some(p=>!p.bot&&!p.left)){
 if(!(await run(db,'DELETE FROM rooms WHERE code=? AND ver=?',code,row.ver)).meta.changes)continue
 return {left:true}
 }
 if(json!==row?.data){
 if(r.phase==='final'&&r.match&&!r.recorded&&!r.players.some(p=>p.bot)){r.recorded=true;json=JSON.stringify(r)}
 let save=(create?db.prepare('INSERT INTO rooms VALUES(?,1,?,?,?)').bind(code,n,listed,json):db.prepare('UPDATE rooms SET data=?,updated=?,listed=?,ver=ver+1 WHERE code=? AND ver=?').bind(json,n,listed,code,row.ver))
 const writes=[save]
 if(r.phase==='final'&&r.match&&r.recorded&&!JSON.parse(row.data).recorded&&!r.players.some(p=>p.bot)){
 const best=Math.max(...r.players.filter(p=>!p.left).map(p=>p.score))
 for(const p of r.players.filter(p=>p.uid)){
 writes.push(query(db,"INSERT OR IGNORE INTO outcomes SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM user WHERE id=?) AND EXISTS (SELECT 1 FROM rooms WHERE code=? AND data=?)",p.uid,r.match,r.s.pool,+(!p.left&&p.score===best),p.received||0,JSON.stringify(p.wins||[]),n,p.uid,code,json))
 }
 }
 let [result]=await db.batch(writes)
 if(!result.meta.changes)continue
 }
 view.voiceAvailable=env.SOCKET_IO_ENABLED===true&&(env.VOICE_SCOPE==='public'||env.VOICE_SCOPE==='private'&&!r.s.public)
 if(a==='preview')return lookup(b.url)
 if(a==='search')return search(env,b)
 return view
 }
 throw Error('Room busy. Try again.')
}

const bytesOf=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const changes=new Set(['profile','me','export','report','block','unblock','reports','queue','moderate'])
export default {async fetch(req,env){
 try{
 const url=new URL(req.url),path=url.pathname
 if(path.startsWith('/api/auth/'))return await authRoute(req,env,url)
 if(req.method==='GET'){
 if(path==='/share.png')return new Response(bytesOf(share),{headers:{'content-type':'image/png'}})
 if(path.startsWith('/portrait/')){
 const img=await one(env.DB,'SELECT png FROM portraits WHERE id=?',path.slice(10))
 return img?new Response(bytesOf(img.png),{headers:{'content-type':'image/png','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404})
 }
 return new Response(page.replaceAll('__BASE_URL__',originOf(req,env)).replace('<script>',env.SOCKET_IO_ENABLED===true?'<script src="/socket.io/socket.io.js"></script><script>':'<script>'),{headers:{'content-type':'text/html;charset=utf-8','referrer-policy':'strict-origin-when-cross-origin','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}})
 }
 check(path==='/api'&&req.method==='POST'&&req.headers.get('content-type')==='application/json'&&req.headers.get('origin')===originOf(req,env),'Invalid request origin')
 let raw=await req.text();check(raw.length<400000)
 let b=JSON.parse(raw)
 check(b.action==='profile'||raw.length<12000)
 let who=await identity(req,env,b)
 if(changes.has(b.action))return json(await community(req,env,b,who))
 if(!['leave','list'].includes(b.action))check(!await one(env.DB,'SELECT 1 FROM sanctions WHERE subject=? AND untilTime>?',who.subject,Date.now()),'Play suspended. Use Reports to appeal.')
 return json(await api(b,env,who))
 }catch(e){
 if(env.TEST_LOG)console.error(e.message)
 return json({error:e.message.length<125&&!/D1|SQL|fetch|token|undefined|constraint|syntax|internal/i.test(e.message)?e.message:'Request failed. Try again.'},400)
 }
}}
