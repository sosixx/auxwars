// Audio travels between RTCPeerConnections. Socket.IO carries signalling only.
const voice=(()=>{
 const peers=new Map(),prefs=new Map()
 let socket,ctx,config,joined=false,wanted=false,joining=false,muting=false
 let stream,source,meter,sending=false,held=false,hang=0,input='',sensitivity=65
 let mode='ptt',key='KeyV',volume=.8,error='',layout='',epoch=0,request=0,renew,joiningAt=0
 const pref=id=>{if(!prefs.has(id))prefs.set(id,{volume:1,mute:false});return prefs.get(id)}
 const allowed=()=>state?.voiceAvailable&&!state.voiceRestricted&&state.s.voice!=='off'
 const paused=()=>state?.phase==='listen'&&state.s.voice!=='always'
 const speak=(id,on)=>document.querySelector('[data-seat="'+id+'"]')?.classList.toggle('speaking',!!on)
 function analyse(node){
  const a=ctx.createAnalyser()
  a.fftSize=512;node.connect(a)
  const buf=new Float32Array(a.fftSize)
  return ()=>{a.getFloatTimeDomainData(buf);let sum=0;for(const v of buf)sum+=v*v;return Math.sqrt(sum/buf.length)}
 }
 function mix(p){
  const setting=pref(p.id)
  if(p.gain)p.gain.gain.value=setting.mute||paused()?0:volume*setting.volume
 }
 function drop(id){
  const p=peers.get(id)
  if(!p)return
  peers.delete(id);clearTimeout(p.retry)
  p.pc.close();p.gain?.disconnect();p.src?.disconnect()
  if(p.audio)p.audio.srcObject=null
  speak(id,false)
 }
 function signal(p,data){
  if(peers.get(p.id)===p&&socket.connected&&joined)
   socket.emit('voice:signal',{to:p.id,epoch:p.epoch,...data})
 }
 function retry(p){
  if(p.retry||peers.get(p.id)!==p)return
  p.retry=setTimeout(()=>{
   if(peers.get(p.id)!==p)return
   if(p.lead)openPeer(p)
   else{signal(p,{type:'retry'});openPeer(p)}
  },2500)
 }
 function openPeer({id,epoch}){
  drop(id)
  if(!joined||paused()||!allowed())return
  const pc=new RTCPeerConnection(config)
  const p={id,epoch,pc,lead:state.me<id,candidates:[],chain:Promise.resolve()}
  peers.set(id,p)
  pc.onicecandidate=({candidate})=>{if(candidate)signal(p,{type:'ice',candidate:candidate.candidate})}
  pc.onconnectionstatechange=()=>{
   if(pc.connectionState==='connected'){clearTimeout(p.retry);p.retry=null}
   if(['failed','disconnected'].includes(pc.connectionState))retry(p)
   status()
  }
  pc.ontrack=e=>{
   if(e.track.kind!=='audio'||p.src||peers.get(id)!==p)return
   const incoming=new MediaStream([e.track])
   // Attach to a muted element for Chromium's remote MediaStream audio pipeline.
   p.audio=new Audio();p.audio.muted=true;p.audio.srcObject=incoming;p.audio.play().catch(()=>{})
   p.src=ctx.createMediaStreamSource(incoming)
   p.level=analyse(p.src);p.gain=ctx.createGain()
   mix(p);p.src.connect(p.gain).connect(ctx.destination)
  }
  if(p.lead){
   p.sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender
   p.chain=negotiate(p,'offer').catch(()=>retry(p))
  }
  return p
 }
 async function negotiate(p,type){
  const pc=p.pc
  if(type==='answer'){
   const t=pc.getTransceivers()[0]
   t.direction='sendrecv';p.sender=t.sender
  }
  if(sending)await p.sender.replaceTrack(stream.getAudioTracks()[0])
  const desc=type==='offer'?await pc.createOffer():await pc.createAnswer()
  await pc.setLocalDescription(desc)
  signal(p,{type,sdp:pc.localDescription.sdp})
 }
 function receive(msg){
  let p=peers.get(msg.from)
  if(!joined||paused()||!p||p.epoch!==msg.epoch)return
  if(msg.type==='retry'){if(p.lead)retry(p);return}
  if(msg.type==='offer'&&!p.lead&&p.pc.remoteDescription)p=openPeer(p)
  if(!p)return
  p.chain=p.chain.then(async()=>{
   const pc=p.pc
   if(peers.get(p.id)!==p)return
   if(msg.type==='ice'){
    const ice={candidate:msg.candidate,sdpMLineIndex:0}
    if(pc.remoteDescription)await pc.addIceCandidate(ice)
    else p.candidates.push(ice)
   }else{
    if(msg.type!==(p.lead?'answer':'offer'))return
    await pc.setRemoteDescription({type:msg.type,sdp:msg.sdp})
    for(const c of p.candidates.splice(0))await pc.addIceCandidate(c)
    if(!p.lead)await negotiate(p,'answer')
   }
  }).catch(()=>retry(p))
 }
 let lastList=[]
 function roster(list){
  lastList=list
  for(const id of peers.keys())if(!list.some(v=>v.id===id))drop(id)
  if(!joined||paused())return
  for(const p of list)if(peers.get(p.id)?.epoch!==p.epoch)openPeer(p)
  status()
 }
 function transmit(on){
  if(on===sending)return
  sending=on
  const track=on?stream.getAudioTracks()[0]:null
  for(const p of peers.values())p.sender?.replaceTrack(track).catch(()=>retry(p))
  status()
 }
 function release(){
  held=false;hang=0
  if(mode==='ptt')transmit(false)
 }
 function mute(){
  request++;release();transmit(false)
  stream?.getTracks().forEach(t=>t.stop());source?.disconnect()
  stream=source=meter=null;status()
 }
 async function enable(){
  if(!joined||paused()||!allowed())return
  mute()
  const ticket=request
  error='Allow microphone access'
  status()
  try{
   await ctx.resume()
   if(ticket!==request)return
   const mic=await navigator.mediaDevices.getUserMedia({video:false,audio:{
    echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,
    ...(input?{deviceId:{exact:input}}:{})}})
   if(ticket!==request||!joined||paused()||!allowed()){mic.getTracks().forEach(t=>t.stop());return}
   stream=mic;error=''
   source=ctx.createMediaStreamSource(mic);meter=analyse(source)
   mic.getAudioTracks()[0].onended=()=>{if(stream===mic){mute();error='Mic disconnected';status()}}
  }catch(e){
   if(ticket!==request)return
   mute();error=e.name==='NotAllowedError'?'Mic blocked · Check browser permissions':'Mic unavailable · Check input'
  }
  status()
 }
 function tick(){
  if(!joined||!state)return
  const now=performance.now()
  const loud=meter&&meter()>Math.pow(10,(-15-sensitivity*.5)/20)
  if(loud)hang=now+210
  transmit(!!stream&&!paused()&&allowed()&&!document.hidden&&ctx.state==='running'&&(mode==='open'||held)&&(sensitivity===100||now<hang))
  speak(state.me,sending)
  for(const p of peers.values())speak(p.id,p.gain?.gain.value>0&&p.level()>.012)
 }
 function disconnect(){
  epoch++;joining=joined=false;clearTimeout(renew);mute()
  for(const id of peers.keys())drop(id)
  config=null;lastList=[]
 }
 function leave(){
  if(socket?.connected&&wanted)socket.emit('voice:leave')
  wanted=false;disconnect();ctx?.close().catch(()=>{});ctx=null
  prefs.clear();error='';layout='';status()
 }
 function join(){
  if(!wanted||joining||!socket?.connected||!allowed()||Date.now()<joiningAt)return
  joiningAt=Date.now()+1200
  joining=true
  const generation=epoch
  socket.timeout(6000).emit('voice:join',(err,data)=>{
   if(epoch!==generation)return
   joining=false
   if(err||!data){error='Connecting…';return}
   config=data.config;joined=true;error=''
   for(const p of peers.values())p.pc.setConfiguration(config)
   clearTimeout(renew);renew=setTimeout(join,45*60000)
   status()
  })
 }
 function bind(s){
  socket=s
  s.on('voice:list',roster);s.on('voice:signal',receive)
  s.on('disconnect',()=>{disconnect();status()})
  s.on('voice:stop',reason=>{leave();error=reason;status()})
 }
 function status(){
  if(!$('voiceStatus'))return
  const active=[...peers.values()].filter(p=>p.pc.connectionState==='connected').length
  const note=state?.voiceRestricted?'Host restricted':!state?.voiceAvailable?'Voice offline':state.s.voice==='off'?'Voice disabled':error||(!wanted?'Voice off':!joined?'Connecting…':paused()?'Listening mute':ctx?.state!=='running'?'Tap to resume':peers.size===0?'Joined · Solo':active+'/'+peers.size+' connected')
  if($('voiceStatus').dataset.note!==note){$('voiceStatus').dataset.note=note;$('voiceStatus').innerHTML=icon(wanted?'sound':'mute')+esc(note)}
  const mic=$('mic'),hold=$('hold')
  mic.hidden=!allowed()
  mic.disabled=!joined||paused()&&!stream
  const label=stream?(sending?'Live':'Mic on'):'Mic off'
  if(mic.textContent!==label)mic.innerHTML=icon('mic')+label
  mic.classList.toggle('armed',!!stream)
  mic.classList.toggle('live',sending)
  mic.setAttribute('aria-pressed',String(!!stream))
  mic.title=stream?'Mute and release microphone':joined?'Enable microphone':'Join voice first using the speaker button'
  $('voiceStatus').title='Voice settings, microphone and volume'
  hold.hidden=!stream||mode!=='ptt'||paused()
  hold.textContent='Hold · '+key.slice(3)
 }
 function sync(r){
  const box=$('voice')
  if(!allowed()&&wanted)leave()
  if(!r.voiceAvailable){box.hidden=true;layout='';return}
  if(wanted&&!joined)join()
  if(stream)stream.getAudioTracks()[0].enabled=!paused()
  if(paused()){
   release();transmit(false)
   for(const id of peers.keys())drop(id)
   muting=true
  }else if(muting){
   muting=false
   if(joined)roster(lastList)
  }
  for(const id of peers.keys())if(!r.players.some(p=>p.id===id&&!p.blocked&&p.online&&!p.voiceRestricted))drop(id)
  const next=[r.code,r.s.voice,r.voiceAvailable,r.voiceRestricted,wanted,r.host===r.me].join('/')
  if(layout!==next){
   layout=next
   box.hidden=false
   box.innerHTML='<div class="row wrap"><button class="small plain" id="voiceStatus"></button><button class="small" id="mic"></button><button class="small yellow" id="hold" hidden></button></div>'
   on('voiceStatus',settings)
   on('mic',()=>stream?mute():enable())
   const h=$('hold')
   h.onpointerdown=e=>{h.setPointerCapture(e.pointerId);held=true;tick()}
   h.onpointerup=h.onpointercancel=h.onlostpointercapture=release
   h.oncontextmenu=e=>e.preventDefault()
  }
  status()
 }
 function settings(){
  if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
  const host=state.host===state.me
  dialog('Voice chat',`<div class="stack">
  ${host?'<label>Room voice<select id="roomVoice"><option value="always">Always Enabled</option><option value="listen">Listening Mute</option><option value="off">Disabled</option></select></label>':''}
  <p class="sub">${!state.voiceAvailable?'Voice is unavailable on this server or in this room.':state.voiceRestricted?'The host has restricted your voice access.':state.s.voice==='off'?'Disabled by host.':'Join muted. Room members can hear you when live. Wear headphones to avoid music bleed. Voice is relayed over WebRTC in production. AUX WARS does not record audio. Use ••• to mute, block or report.'}</p>
  ${allowed()?`<button id="joinVoice" class="yellow">${icon('sound')}${wanted?'Disconnect voice':'Join voice · Mic off'}</button>
  <label>Master voice volume<input type="range" id="masterVoice" value="${volume*100}"></label>
  <div class="grid"><label>Microphone<select id="talkMode"><option value="ptt">Push to talk</option><option value="open">Open mic</option></select></label>
  <label>Talk key<select id="talkKey">${Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').map(c=>'<option value="Key'+c+'">'+c+'</option>').join('')}</select></label></div>
  <label>Input<select id="voiceInput"><option value="">System microphone</option></select></label>
  <label>Sensitivity · higher picks up quieter sounds<input type="range" id="sensitivity" value="${sensitivity}"></label>
  <p class="sub">Enable your mic in the room to see device names. Switching input or mode turns the mic off. Hold the talk button on mobile.</p>`:''}</div>`)
  if(host){
   $('roomVoice').value=state.s.voice||'listen'
   $('roomVoice').onchange=async e=>{if(await act('voicePolicy',{policy:e.target.value}))$('modal').close()}
  }
  if(!allowed())return
  on('joinVoice',()=>{
   if(wanted)leave()
   else{
    if(!window.RTCPeerConnection||!window.AudioContext||!navigator.mediaDevices||!window.isSecureContext)return toast('Voice requires HTTPS and a WebRTC browser.')
    ctx=new AudioContext();ctx.resume().catch(()=>{})
    wanted=true;joiningAt=0;join()
   }
   $('modal').close();sync(state)
  })
  $('masterVoice').oninput=e=>{volume=e.target.value/100;peers.forEach(mix)}
  $('sensitivity').oninput=e=>sensitivity=+e.target.value
  $('talkMode').value=mode;$('talkKey').value=key
  $('talkMode').onchange=e=>{mute();mode=e.target.value}
  $('talkKey').onchange=e=>{release();key=e.target.value;status()}
  const select=$('voiceInput')
  select.onchange=()=>{mute();input=select.value}
  navigator.mediaDevices?.enumerateDevices().then(devices=>{
   for(const d of devices)if(d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default')
    select.add(new Option(d.label||'Input '+select.length,d.deviceId,false,input===d.deviceId))
  }).catch(()=>{})
 }
 function controls(p){
  if(!state.voiceAvailable||p.blocked)return ''
  return `<div class="stack"><label>Player volume<input id="playerGain" type="range" value="${pref(p.id).volume*100}"></label><button class="small" id="quiet"></button>
  ${state.host===state.me?'<button id="restrict" class="small">'+(p.voiceRestricted?'Restore room voice':'Restrict room voice')+'</button>':''}</div>`
 }
 function playerActions(p){
  if(!$('quiet'))return
  const x=pref(p.id),apply=()=>{
   $('quiet').innerHTML=icon(x.mute?'mute':'sound')+(x.mute?'Unmute player':'Mute player')
   if(peers.has(p.id))mix(peers.get(p.id))
  }
  on('quiet',()=>{x.mute=!x.mute;apply()})
  $('playerGain').oninput=e=>{x.volume=e.target.value/100;apply()}
  if($('restrict'))on('restrict',async()=>{if(await act('voiceRestrict',{player:p.id,restrict:!p.voiceRestricted}))$('modal').close()})
  apply()
 }
 window.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.code!==key||!stream||mode!=='ptt'||paused()||$('modal').open||e.target.closest('input,textarea,select,[contenteditable]'))return
  held=true;tick()
 })
 window.addEventListener('keyup',e=>{if(e.code===key)release()})
 window.addEventListener('blur',release)
 document.addEventListener('focusin',e=>{if(e.target.closest('input,textarea,select,[contenteditable]'))release()})
 window.addEventListener('pagehide',leave)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)mute()})
 setInterval(tick,50)
 return {bind,leave,sync,controls,playerActions}
})()
