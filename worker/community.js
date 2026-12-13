async function expire(db){
 const now=Date.now()
 await db.batch([
 query(db,'DELETE FROM rooms WHERE updated<?',now-day),
 query(db,'DELETE FROM cases WHERE COALESCE(changed,made)<?',now-180*day),
 query(db,'DELETE FROM limits WHERE expires<?',now),
 query(db,'DELETE FROM sanctions WHERE untilTime<?',now),
 query(db,"DELETE FROM blocks WHERE owner LIKE 'guest:%' AND made<?",now-90*day),
 query(db,'DELETE FROM rateLimit WHERE lastRequest<?',now-day),
 query(db,'DELETE FROM session WHERE julianday(expiresAt)<julianday(?)',new Date(now).toISOString()),
 query(db,'DELETE FROM verification WHERE julianday(expiresAt)<julianday(?)',new Date(now).toISOString())
 ])
}
async function reviseRooms(db,id,erase){
 for(const {code} of await rows(db,'SELECT code FROM rooms WHERE instr(data,?)>0',id)){
 for(let i=0;i<10;i++){
 let row=await one(db,'SELECT ver,data FROM rooms WHERE code=?',code)
 if(!row)break
 const r=JSON.parse(row.data),p=r.players.find(p=>p.subject===id)
 r.chat=r.chat.filter(m=>m.subject!==id)
 if(p){
 p.pic=null
 if(erase){depart(r,p,Date.now());p.name='Former player';delete p.subject;delete p.uid;delete p.token}
 }
 const done=await run(db,'UPDATE rooms SET data=?,ver=ver+1,listed=? WHERE code=? AND ver=?',JSON.stringify(r),+(r.s.public&&r.phase==='lobby'&&r.players.some(p=>!p.bot&&!p.left)),code,row.ver)
 if(done.meta.changes)break
 }
 }
}
async function eraseFootprint(db,id){
 await run(db,'DELETE FROM blocks WHERE owner=? OR subject=?',id,id)
 await run(db,'DELETE FROM verification WHERE value=?',id)
 await reviseRooms(db,id,true)
 await run(db,'UPDATE cases SET reporter=? WHERE reporter=?','deleted',id)
 await run(db,'UPDATE cases SET subject=NULL WHERE subject=?',id)
}
async function profileImage(db,user){
 if(!user?.image)return ''
 if(user.image.startsWith('provider:'))return (await one(db,'SELECT url FROM providers WHERE uid=? AND provider=?',user.id,user.image.slice(9)))?.url||''
 return user.image.startsWith('/portrait/')?user.image:''
}
async function normalisePNG(data){
 check(typeof data==='string'&&data.length<=380000,'Image too large')
 try{
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const header=new DataView(bytes.buffer)
 check(header.getUint32(0)===0x89504e47&&header.getUint32(8)===13&&header.getUint32(16)===192&&header.getUint32(20)===192&&bytes[24]===8&&[2,6].includes(bytes[25])&&!bytes[28])
 let parts=[],size=0
 for(let at=8;at<bytes.length;){
 const length=header.getUint32(at),type=String.fromCharCode(...bytes.slice(at+4,at+8))
 check(length<=bytes.length-at-12)
 if(['IHDR','IDAT','IEND'].includes(type)){if(type==='IHDR')check(at===8);parts.push(bytes.subarray(at,at+12+length));size+=length+12}
 at+=length+12
 }
 let clean=new Uint8Array(8+size);clean.set(bytes.slice(0,8))
 let pos=8;for(const part of parts){clean.set(part,pos);pos+=part.length}
 const payload=parts.filter(x=>x[4]===73&&x[5]===68).map(x=>x.slice(8,-4))
 const reader=new Blob(payload).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
 let count=0
 while(true){
 const part=await reader.read()
 if(part.done)break
 count+=part.value.length
 if(count>192*(1+192*4)){await reader.cancel();throw Error()}
 }
 check(count===192*(1+192*(bytes[25]===2?3:4)))
 const bitmap=decode(clean,{checkCrc:true})
 check(bitmap.width===192&&bitmap.height===192&&bitmap.data.length===192*192*bitmap.channels)
 return btoa(Array.from(encode(bitmap),n=>String.fromCharCode(n)).join(''))
 }catch{throw Error('Invalid profile picture')}
}
function voiceEligible(env,subject){
 return !env.PRODUCTION_VOICE_GATE||String(env.VOICE_ACCESS_SUBJECTS||'').split(',').map(s=>s.trim()).includes(subject)
}
async function identity(req,env,b){
 check(typeof b.token==='string'&&/^[a-f0-9-]{36}$/.test(b.token),'Invalid player')
 let session=await sessionFor(req,env),u=session?.user
 const subject=u?.id||'guest:'+await hash(b.token)
 return {session,u,subject,staff:isStaff(env,u)}
}
async function accountInfo(env,who,full=false){
 const {u,subject,staff,session}=who,db=env.DB
 const blocks=await rows(db,'SELECT subject,label,made FROM blocks WHERE owner=?',subject)
 const base={blocks,staff,voiceScope:voiceEligible(env,subject)&&env.SOCKET_IO_ENABLED===true?env.VOICE_SCOPE:'off',auth:authReady(env),mail:mailReady(env),providers:authReady(env)?providers(env):[],spotify:env.SPOTIFY_GAME_APPROVED==='true',operator:env.OPERATOR_NAME||'',address:env.OPERATOR_ADDRESS||'',contact:env.CONTACT_EMAIL||''}
 if(u){
 const accounts=await rows(db,'SELECT a.providerId AS provider,a.id,p.url FROM account a LEFT JOIN providers p ON p.uid=a.userId AND p.provider=a.providerId WHERE a.userId=?',u.id)
 const games=await rows(db,'SELECT mode,won,votes,genres,finished FROM outcomes WHERE uid=? ORDER BY finished DESC',u.id)
 base.user={name:u.name,email:u.email,verified:u.emailVerified,fresh:fresh(session),picture:await profileImage(db,u),choice:u.image,accounts,games,terms:u.termsVersion,privacy:u.privacyVersion,termsAt:u.termsAt,privacyAt:u.privacyAt,created:u.createdAt}
 }
 if(full){
 base.reports=await rows(db,'SELECT id,kind,detail,made,status,decision FROM cases WHERE reporter=?',subject)
 base.rooms=[]
 for(const {code,data} of await rows(db,'SELECT code,data FROM rooms WHERE instr(data,?)>0',subject)){
 const room=JSON.parse(data),p=room.players.find(x=>x.subject===subject)
 base.rooms.push({code,name:p?.name,avatar:p?.avatar,score:p?.score,messages:room.chat.filter(m=>m.subject===subject).map(m=>m.message),ownTracks:room.tracks.filter(t=>t.by===p?.id).map(t=>t.url)})
 }
 if(u){
 base.sessions=await rows(db,'SELECT createdAt,expiresAt,ipAddress,userAgent FROM session WHERE userId=?',u.id)
 base.upload=(await one(db,'SELECT png FROM portraits WHERE uid=?',u.id))?.png
 }
 }
 return base
}
async function community(req,env,b,who){
 const db=env.DB,{u,subject,staff}=who,a=b.action,now=Date.now()
 if(a==='me'||a==='export')return accountInfo(env,who,a==='export')
 await limit(db,subject+':'+a,20)
 if(a==='profile'){
 check(u,'Sign in first')
 check(handle(b.name)&&safeText(b.name),'Use 2–20 letters, numbers, spaces, dots, dashes or underscores.')
 check(!await one(db,'SELECT id FROM user WHERE name=? COLLATE NOCASE AND id<>?',b.name,u.id),'Name in use.')
 const edits=[]
 let image=u.image
 if(b.image==='upload'){
 image='/portrait/'+crypto.randomUUID()
 edits.push(query(db,'INSERT OR REPLACE INTO portraits VALUES(?,?,?)',image.slice(10),u.id,await normalisePNG(b.png)))
 }else if(b.image!=='keep'){
 if(b.image==='reset')image=null
 else if(/^avatar:[0-5]$/.test(b.image))image=b.image
 else{
 check(await one(db,'SELECT url FROM providers WHERE uid=? AND provider=?',u.id,b.image),'Link this provider first.')
 image='provider:'+b.image
 }
 edits.push(query(db,'DELETE FROM portraits WHERE uid=?',u.id))
 }
 edits.push(query(db,'UPDATE user SET name=?,image=?,updatedAt=? WHERE id=?',b.name,image,new Date().toISOString(),u.id))
 await db.batch(edits)
 }else if(a==='unblock'){
 await run(db,'DELETE FROM blocks WHERE owner=? AND subject=?',subject,b.subject)
 }else if(a==='block'||a==='report'){
 let target
 if(b.player){
 const data=await one(db,'SELECT data FROM rooms WHERE code=?',String(b.code))
 check(data,'Room not found')
 const room=JSON.parse(data.data)
 check(room.players.some(p=>p.token===b.token&&p.subject===subject&&!p.left))
 target=room.players.find(p=>p.id===b.player&&!p.bot&&p.subject!==subject)
 check(target?.subject,'Player not found')
 }
 if(a==='block'){
 check(target)
 await run(db,'INSERT OR REPLACE INTO blocks VALUES(?,?,?,?)',subject,target.subject,target.name,now)
 }else{
 check(['Safety','Illegal content','Copyright','Privacy','Appeal','Conduct'].includes(b.kind)&&typeof b.detail==='string'&&b.detail.trim().length>=5&&b.detail.length<=2500,'Add details to your report.')
 const id=crypto.randomUUID()
 await run(db,'INSERT INTO cases(id,reporter,subject,kind,detail,room,made) VALUES(?,?,?,?,?,?,?)',id,subject,target?.subject||null,b.kind,b.detail,String(b.code||'').slice(0,6),now)
 return {id}
 }
 }else if(a==='reports')return rows(db,'SELECT id,kind,detail,status,decision,made FROM cases WHERE reporter=? ORDER BY made DESC',subject)
 else if(a==='queue'||a==='moderate'){
 check(staff,'Moderator access required')
 if(a==='queue')return rows(db,"SELECT id,kind,detail,room,made,status,subject IS NOT NULL AS targeted FROM cases WHERE status='open' ORDER BY made LIMIT 100")
 const item=await one(db,'SELECT * FROM cases WHERE id=?',b.id)
 check(item&&['Close','Suspend','Remove','Restore'].includes(b.decision)&&typeof b.note==='string'&&b.note.trim().length>2&&b.note.length<=600)
 if(b.decision!=='Close'){
 check(item.subject&&item.subject!==subject)
 if(b.decision==='Suspend'){
 await run(db,'INSERT OR REPLACE INTO sanctions VALUES(?,?,?)',item.subject,now+7*day,b.note)
 await reviseRooms(db,item.subject,true)
 }else if(b.decision==='Restore')await run(db,'DELETE FROM sanctions WHERE subject=?',item.subject)
 else{
 await run(db,'DELETE FROM portraits WHERE uid=?',item.subject)
 await run(db,'UPDATE user SET image=NULL WHERE id=?',item.subject)
 await reviseRooms(db,item.subject,false)
 }
 }
 await run(db,"UPDATE cases SET status='closed',decision=?,changed=? WHERE id=?",b.decision+' — '+b.note,now,b.id)
 }else throw Error('Invalid action')
 return {ok:true}
}
