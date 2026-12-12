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
 check(s&&poolNames.includes(s.pool)&&[1,2,3,5,7,10].includes(s.rounds)&&[30,60,90,120,180].includes(s.search)&&[15,30,45,60,90].includes(s.listen)&&Array.isArray(s.custom)&&s.custom.every(g=>pools['All Genres'].includes(g))&&(s.pool!==poolNames.at(-1)||s.custom.length),'Check settings and select at least one custom genre.')
 return {pool:s.pool,rounds:s.rounds,listen:s.listen,search:s.search,public:!!s.public,ranked:!!s.ranked,custom:[...new Set(s.custom)]}
}
const active=(p,n)=>!p.left&&n-p.seen<22000
function phase(r,name,n,duration=0){r.phase=name;r.start=n;r.end=duration?n+duration*1000:0}
function spin(r,n){
 let a=pools[r.s.pool]||r.s.custom
 let choices=a.filter(g=>!r.used.includes(g))
 if(!choices.length){choices=a;r.used=[]}
 r.genre=choices[random(choices.length)];r.used.push(r.genre)
 r.wheel=shuffle([r.genre,...shuffle(a.filter(g=>g!==r.genre)).slice(0,9)])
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
function update(r,b,n,track){
 let a=b.action,P=r.players
 if(r.phase==='lobby')r.players=P=P.filter(p=>!p.left&&(p.bot||p.token===b.token||n-p.seen<90000))
 let p=P.find(x=>x.token===b.token&&!x.left)
 if(!p&&['create','join'].includes(a)){
 P.forEach(x=>x.ready=!!x.bot)
 check(r.phase==='lobby','Game already started')
 check(P.length<12,'Room full')
 let name=String(b.name||'').trim()
 check(name&&name.length<=20&&!P.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Choose a unique name up to 20 characters')
 P.push(p={token:b.token,id:crypto.randomUUID(),name,avatar:Number.isInteger(b.avatar)&&b.avatar>=0&&b.avatar<6?b.avatar:0,ready:false,score:0,seen:n})
 }
 check(p,'Session expired')
 if(n-p.seen>6000)p.seen=n
 if(!P.some(x=>x.id===r.host&&active(x,n)))r.host=P.find(x=>!x.bot&&active(x,n))?.id
 advance(r,n)
 const host=p.id===r.host,lobby=r.phase==='lobby'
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
 p.left=true;p.ready=false
 if(host)r.host=P.find(x=>!x.bot&&active(x,n))?.id
 }else if(a==='chat'){
 let message=String(b.message||'').trim()
 check(message&&message.length<=240&&n-(p.last||0)>500,'Wait a moment or shorten your message')
 p.last=n;r.chat=[...r.chat,{name:p.name,message}].slice(-50)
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
 Object.assign(r,{round:0,tracks:[],used:[],genre:null})
 P.forEach(x=>Object.assign(x,{score:0,ready:!!x.bot,vote:null,delta:0}))
 phase(r,'lobby',n)
 }
 advance(r,n)
 let reveal=['results','final'].includes(r.phase)
 return {now:n,me:p.id,code:r.code,host:r.host,s:r.s,round:r.round,phase:r.phase,start:r.start,end:r.end,genre:r.genre,wheel:r.wheel,index:r.index,chat:r.chat,count:r.tracks.length,voted:!!p.vote,submitted:r.tracks.some(t=>t.by===p.id),
 players:P.filter(x=>!lobby||!x.left).map(({id,name,score,avatar,ready,delta,...rest})=>({id,name,avatar,score,ready,delta,bot:!!rest.bot,online:!!rest.bot||active(rest,n)})),
 tracks:r.tracks.filter((t,i)=>reveal||r.phase==='vote'||r.phase==='listen'&&i<=r.index||t.by===p.id&&r.phase==='submit').map(({by,...t})=>({...t,mine:by===p.id,by:reveal?by:undefined}))}
}
async function api(b,env){
 let db=env.DB,a=b.action,n=Date.now()
 if(a==='list'){
 let rows=await db.prepare('SELECT data FROM rooms WHERE listed=1 AND updated>? ORDER BY updated DESC LIMIT 60').bind(n-25000).all()
 return rows.results.map(row=>JSON.parse(row.data)).filter(r=>r.players.some(p=>active(p,n))&&r.players.length<12).map(r=>({code:r.code,name:r.players.find(p=>p.id===r.host)?.name,pool:r.s.pool,count:r.players.length}))
 }
 check(/^[a-f0-9-]{36}$/.test(b.token),'Invalid player')
 let create=a==='create',code=create?Array.from({length:6},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random(32)]).join(''):String(b.code).toUpperCase()
 let track
 if(create)await db.prepare('DELETE FROM rooms WHERE updated<?').bind(n-86400000).run()
 for(let i=0;i<12;i++){
 let row=create?null:await db.prepare('SELECT data,ver FROM rooms WHERE code=?').bind(code).first()
 check(create||row,'Room not found')
 let r=create?{code,players:[],chat:[],s:configure(b.s),phase:'lobby',round:0,used:[],tracks:[]}:JSON.parse(row.data)
 n=Date.now()
 advance(r,n)
 if(['preview','search','submit'].includes(a)&&!track){
 let p=r.players.find(x=>x.token===b.token&&!x.left)
 check(p&&r.phase==='submit'&&r.end>n,'Submissions closed')
 if(a==='search'||a==='preview'){
 check(n-(p.query||0)>1000,'Wait a second between searches')
 p.query=n
 }else{track=await lookup(b.url);continue}
 }
 let view=update(r,b,n,track),json=JSON.stringify(r),listed=+(r.s.public&&r.phase==='lobby')
 if(json!==row?.data){
 let result=await (create?db.prepare('INSERT INTO rooms VALUES(?,1,?,?,?)').bind(code,n,listed,json):db.prepare('UPDATE rooms SET data=?,updated=?,listed=?,ver=ver+1 WHERE code=? AND ver=?').bind(json,n,listed,code,row.ver)).run()
 if(!result.meta.changes)continue
 }
 if(a==='preview')return lookup(b.url)
 if(a==='search')return search(env,b)
 return view
 }
 throw Error('Room busy. Try again.')
}
export default {async fetch(req,env){
 if(req.method==='GET')return new Response(page,{headers:{'content-type':'text/html;charset=utf-8','referrer-policy':'strict-origin-when-cross-origin'}})
 try{
 check(req.method==='POST'&&req.headers.get('content-type')==='application/json')
 let raw=await req.text();check(raw.length<12000)
 return Response.json(await api(JSON.parse(raw),env))
 }catch(e){return Response.json({error:e.message.length<125&&!/D1|SQL|fetch|token/i.test(e.message)?e.message:'Request failed. Try again.'},{status:400})}
}}


