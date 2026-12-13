import {createHmac,randomUUID} from 'node:crypto'

// Room membership comes exclusively from authenticated game snapshots.
export function voiceService(env,production){
 const relay=(env.TURN_URLS||'').split(',').map(s=>s.trim()).filter(s=>/^turns?:[\w.-]+:\d+(\?transport=(tcp|udp))?$/.test(s))
 const secret=env.TURN_SHARED_SECRET
 const ready=relay.length>0&&secret?.length>=32
 const scope=(!production||ready&&env.VOICE_REVIEWED==='true')&&['private','public'].includes(env.VOICE_SCOPE)?env.VOICE_SCOPE:'off'
 const members=new Map()
 function ice(){
  const iceServers=[]
  if(env.STUN_URL?.startsWith('stun:'))iceServers.push({urls:env.STUN_URL})
  if(ready){
   const username=(Math.floor(Date.now()/1000)+3600)+':'+randomUUID()
   iceServers.push({urls:relay,username,credential:createHmac('sha1',secret).update(username).digest('base64')})
  }
  return {iceServers,iceTransportPolicy:ready?'relay':'all'}
 }
 const valid=m=>m?.view&&Date.now()-m.at<6000&&m.view.voiceAvailable&&!m.view.voiceRestricted&&m.view.s.voice!=='off'
 const allowed=m=>valid(m)&&!(m.view.phase==='listen'&&m.view.s.voice!=='always')
 const sees=(a,b)=>a.view.players.some(p=>p.id===b.view.me&&!p.blocked&&!p.bot&&!p.voiceRestricted&&p.online)
 const pair=(a,b)=>a!==b&&allowed(a)&&allowed(b)&&a.view.code===b.view.code&&sees(a,b)&&sees(b,a)
 function roster(code){
  const group=[...members.values()].filter(m=>m.view.code===code)
  for(const m of group){
   const peers=group.filter(p=>pair(m,p)).map(p=>({id:p.view.me,epoch:p.epoch}))
   const key=JSON.stringify(peers)
   if(m.last!==key){m.last=key;m.socket.emit('voice:list',peers)}
  }
 }
 function bind(socket){
  let m={socket},budget=120,since=Date.now()
  function exit(reason){
   if(!m.epoch)return
   members.delete(m.view.me)
   m.epoch=null
   if(reason)socket.emit('voice:stop',reason)
   roster(m.view.code)
  }
  m.exit=exit
  socket.on('disconnect',()=>exit())
  socket.on('voice:leave',()=>exit())
  socket.on('voice:join',ack=>{
   if(typeof ack!=='function')return
   if(!valid(m))return ack(null)
   const other=members.get(m.view.me)
   if(other&&other!==m)other.exit('Voice opened in another tab')
   m.epoch??=randomUUID()
   members.set(m.view.me,m)
   m.last=null
   ack({config:ice(),epoch:m.epoch})
   roster(m.view.code)
  })
  socket.on('voice:signal',data=>{
   if(Date.now()-since>10000){since=Date.now();budget=120}
   if(!m.epoch||--budget<0||!data)return
   const dest=members.get(data.to)
   if(!dest||dest.epoch!==data.epoch||!pair(m,dest))return
   const {type,sdp,candidate}=data
   const msg={from:m.view.me,epoch:m.epoch,type}
   if(['offer','answer'].includes(type)&&typeof sdp==='string'&&sdp.length<12000&&/\nm=audio /.test(sdp)&&! /\nm=(?!audio )/.test(sdp))msg.sdp=sdp
   else if(type==='ice'&&typeof candidate==='string'&&candidate.length<1024&&(!ready||candidate.includes(' typ relay ')))msg.candidate=candidate
   else if(type!=='retry')return
   dest.socket.emit('voice:signal',msg)
  })
  return view=>{
   if(m.epoch&&(!view||view.me!==m.view.me||view.code!==m.view.code))exit('Room changed')
   m.view=view;m.at=Date.now()
   if(!m.epoch)return
   if(!valid(m))exit('Voice unavailable')
   else{
    const revision=JSON.stringify([view.s.voice,view.phase==='listen',view.players.map(p=>[p.id,p.online,p.blocked,p.voiceRestricted])])
    if(m.revision!==revision){m.revision=revision;roster(view.code)}
   }
  }
 }
 setInterval(()=>{for(const m of members.values())if(!valid(m))m.exit('Voice timed out')},2000).unref()
 return {scope,bind}
}
