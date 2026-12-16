const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const icons={
mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M9 22h6',
sound:'M3 9h4l5-5v16l-5-5H3Z M16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3Z M16 9l6 6m0-6-6 6',
help:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M9 9a3 3 0 1 1 4 2.8Q12 12 12 14M12 17v.2',
dice:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M8 8h.1M16 16h.1M12 12h.1M16 8h.1M8 16h.1',
plus:'M12 3v18M3 12h18',join:'M13 3h7v18h-7M2 12h13M9 6l6 6-6 6',
globe:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M2 12h20M12 2q-9 10 0 20Q21 12 12 2',
refresh:'M21 10a9 9 0 1 0-1 7M21 4v6h-6',copy:'M8 8h13v13H8zM4 16H3V3h13v1'}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"><path d="'+icons[k]+'"/></svg>'
const colors=['#dfea48','#ff692c','#a9d4b8','#e5c99e','#eb926c','#eee9da']
const face=i=>'<span class="face" style="background:'+colors[i]+'"><svg viewBox="0 0 30 30" fill="none" stroke="#141218" stroke-width="2.6" stroke-linecap="round"><path d="'+['M10 8v5M20 8v5M7 17q8 13 16 0','M6 11l6-2M18 9l6 2M7 17q8 13 16 0','M4 10h22M6 11q4 11 8 0M16 11q4 11 8 0M11 20h8','M6 8l6 6m0-6-6 6M18 8l6 6m0-6-6 6M8 19q6 7 14-1','M7 12l5-2M20 8v5M8 17q8 13 15-1','M10 8v5M20 8v5M11 21a4 4 0 1 1 8 0Z'][i]+'"/></svg></span>'
let avatar=+sessionStorage.avatar||0,token=localStorage.player||(localStorage.player=crypto.randomUUID()),state,stamp='',offset=0,busy=false,ballot=[],audio,muted=sessionStorage.mute==='1',notice,pending,previous=0
function ping(hz=540,d=.09){
 if(muted||!window.AudioContext)return
 audio??=new AudioContext()
 audio.resume().catch(()=>{})
 let o=audio.createOscillator(),g=audio.createGain()
 o.frequency.value=hz;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.065,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+d);o.start();o.stop(audio.currentTime+d)
}
document.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('#sound'))ping(400,.045)})
function toast(t){if(/failed to fetch|fetch failed|networkerror|load failed|socket|aborted|timed out|unexpected token/i.test(t))t="Couldn’t connect to the game. Try again.";
clearTimeout(notice);let z=$('toast');($('modal').open?$('modal'):document.body).append(z);z.textContent=t;z.hidden=false;notice=setTimeout(()=>z.hidden=true,4200)}
function dialog(title,html){
 let m=$('modal');document.body.append($('toast'));m.innerHTML='<div class="stack"><div class="row between"><h2>'+title+'</h2><button class="plain" aria-label="Close" id="close">✕</button></div>'+html+'</div>';on('close',()=>m.close());m.showModal()
}
function sound(){$('sound').innerHTML=icon(muted?'mute':'sound')+'<span>Sound '+(muted?'off':'on')+'</span>';$('sound').setAttribute('aria-pressed',String(!muted));$('sound').title=muted?'Enable sound effects':'Mute sound effects'}
sound();on('sound',()=>{muted=!muted;sessionStorage.mute=+muted;sound();ping()})
$('help').innerHTML=icon('help')+' How to play'
function howTo(){
 const art=[
 '<path fill="#ff692c" d="M32 3 57 17V47L32 61 7 47V17Z"/><path fill="#dfea48" d="M32 32 7 17 32 3 57 47 32 61Z"/><circle cx="32" cy="32" r="10"/><path fill="#f4edd9" d="M23 1H41L32 17Z"/>',
 '<path fill="#a9d4b8" d="M6 12 48 4 57 47 14 57Z"/><circle cx="31" cy="30" r="19"/><path fill="#55554a" d="M31 30 16 19 26 12 46 41 36 48Z"/><circle fill="#ff692c" cx="31" cy="30" r="7"/><path fill="#dfea48" d="M42 33 62 45 53 48 48 57Z"/>',
 '<path stroke="#eee9da" stroke-width="7" fill="none" d="M9 40V21L21 8H43L55 21V40"/><path fill="#ff692c" d="M3 31 19 25 22 55 8 51ZM61 31 45 25 42 55 56 51Z"/><path fill="#dfea48" d="M26 40 28 29 32 37 36 21 38 42Z"/>',
 '<path fill="#dfea48" d="M9 12H55L46 36 35 42V50H46V57H18V50H29V42L18 36Z"/><path fill="#ff692c" d="M32 12H55L46 36 32 41Z"/><path stroke="#131310" stroke-width="4" fill="none" d="M22 24 29 31 42 18"/>'
 ]
 const labels=['Get a genre or vibe','Pick your best track','Listen to every track','Vote for the winner']
 const hints=['Spin the wheel or take a turn choosing.','Search or paste a link. Submit before time runs out.','Picks stay anonymous. Press play if needed.','Choose another player’s track. In duos, give an encore or pass.']
 dialog('How to play','<p>Create a room and invite friends, or join with a code. Ready up together.</p><ol class="guide">'+labels.map((label,i)=>`<li><svg viewBox="0 0 64 64" aria-hidden="true">${art[i]}</svg><div><b>${i+1}. ${label}</b><p class="sub">${hints[i]}</p></div></li>`).join('')+'</ol><button class="yellow" id="gotIt">Got it</button>')
 on('gotIt',()=>$('modal').close())
}
on('help',howTo)
$('avatar').innerHTML=face(avatar);$('name').value=sessionStorage.nickname||''
$('dice').innerHTML=icon('dice');on('dice',()=>{avatar=(avatar+1)%6;sessionStorage.avatar=avatar;$('avatar').innerHTML=face(avatar)})
$('create').innerHTML=icon('plus')+' Create Game';$('join').innerHTML=icon('join')+' Join Game'
$('browse').innerHTML=icon('globe')+' Find Game'
on('browse',()=>{
 const games=$('games')
 games.hidden=!games.hidden
 $('browse').setAttribute('aria-expanded',String(!games.hidden))
 if(!games.hidden){list();games.scrollIntoView({block:'nearest'})}
})
$('public').innerHTML=icon('globe')+' Public lobbies';$('refresh').innerHTML=icon('refresh')+' Refresh'
let roomSocket
function connectRoom(){
 if(roomSocket||!window.io)return
 roomSocket=window.io({transports:['websocket'],reconnectionDelayMax:5000})
 const refresh=()=>{if(state&&!busy)act('poll')}
 voice.bind(roomSocket)
 roomSocket.on('connect',refresh)
 roomSocket.on('changed',refresh)
}
async function api(action,data={}){
 if(action==='poll'&&roomSocket?.connected&&state){
  let view
  try{view=await roomSocket.timeout(2500).emitWithAck('snapshot',{code:state.code,token})}
  catch{/* Retry over HTTP when the connection drops. */}
  if(view?.error)throw Error(view.error)
  if(view)return view
 }
 let res
 try{res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,token,code:state?.code,round:state?.round,...data}),signal:AbortSignal.timeout(12000)})}catch{throw Error('Couldn’t connect to the game. Try again.')}
 let v=await res.json().catch(()=>({error:'Couldn’t connect to the game. Try again.'}));if(v.error)throw Error(v.error);return v
}
async function list(){
 if(state||$('games').hidden)return
 try{
 let rows=(await api('list')).filter(r=>!$('filter').value||r.pool===$('filter').value)
 $('list').innerHTML=rows.map(r=>`<div class="box row between"><div class="grow"><b>${esc(r.name)}’s game</b><p>${esc(r.pool)} · ${esc(methodNames[r.method]||'Random')}</p></div>${r.count}/12<button class="small yellow" data-room="${r.code}">Join</button></div>`).join('')||'<div class="empty center">No rooms here yet. Create one or join a friend with a code.</div>'
 }catch{$('list').innerHTML='<div class="empty center">Lobby browser offline. Refresh to reconnect.</div>'}
}
$('list').onclick=e=>{
 const code=e.target.dataset.room
 if(code)return $('name').value.trim().length>=2?enter('join',{code}):join(code)
}
$('filter').onchange=list
on('refresh',async()=>{$('refresh').disabled=true;$('refresh').textContent='Checking…';await list();setTimeout(()=>{$('refresh').innerHTML=icon('refresh')+' Refresh';$('refresh').disabled=false},400)})
function exitRoom(){stopMedia();clearTimeout(drawTimer);voice.leave();roomSocket?.disconnect();roomSocket=null;closePanel();$('modal').close();$('chat').innerHTML='';$('chat').dataset.last='';$('message').value='';state=null;stamp='';sessionStorage.removeItem('room');history.replaceState(null,'','/');$('home').hidden=false;$('games').hidden=true;$('browse').setAttribute('aria-expanded','false');$('game').hidden=true;$('stage').innerHTML='';list()}
async function act(action,data={}){
 if(busy&&['poll','create','join'].includes(action))return
 let seq=++previous
 busy=true
 try{
 const sent=Date.now();let r=await api(action,data)
 if(seq!==previous)return
 if(action==='leave'){exitRoom();return true}
 if(action==='vote'&&r.phase!=='vote')toast('Vote registered')
 if(action==='submit'&&r.phase!=='submit')toast('Track submitted!')
 if(['join','create'].includes(action)){
 $('modal').close();sessionStorage.room=r.code;history.replaceState(null,'','/?room='+r.code)
 }
 if(!panelOpen()&&(!state||state.phase!==r.phase))window.scrollTo(0,0);state=r;connectRoom();offset=r.now-(sent+Date.now())/2;render(r)
 return true
 }catch(e){
 if(action==='leave'&&['Session expired','Room not found'].includes(e.message)){exitRoom();return true}
 if(action==='poll'){
 if(['Session expired','Room not found'].includes(e.message)||e.message.startsWith('Play suspended')){exitRoom();toast(e.message)}
 else $('timer').textContent='Reconnecting…'
 }else toast(e.message)
 }finally{if(seq===previous)busy=false}
}
function enter(action,data){

 let name=info.user?.name||(($('modal').open?$('nick')?.value:null)??$('name').value).trim()
 if(!name){$('nick')?.focus();return toast('Pick a nickname first')}
 sessionStorage.nickname=name;$('name').value=name;return act(action,{...data,name,avatar})
}
const nick=()=>'<label>Nickname<input id="nick" required minlength="2" maxlength="20" placeholder="Your nickname" '+(info.user?'readonly ':'')+'value="'+esc($('name').value)+'"></label>'
function join(code=''){
 dialog(code?'Join game · '+esc(code):'Join game',`<form id="joinform" class="stack">${code||!$('name').value.trim()?nick():''}<label ${code?'hidden':''}>Room code<input required id="code" maxlength="6" placeholder="ABC123" style="text-transform:uppercase" value="${esc(code)}"></label><button class="yellow">Join Game</button></form>`)
 $('joinform').onsubmit=e=>{e.preventDefault();enter('join',{code:$('code').value.trim()})}
 if(!code&&(!$('nick')||$('nick').value))$('code').focus()
 else if($('nick'))$('nick').focus()
}
on('join',()=>join())
const methodNames={random:'Random',host:'Host Picks',turns:'Players Take Turns'}
function settings(s=defaults){
 const field=(k,label,opts,unit='')=>`<label>${label}<select id="${k}">${opts.map(v=>`<option value="${v}" ${v===s[k]?'selected':''}>${v}${unit}</option>`).join('')}</select></label>`
 dialog(state?'Game settings':'Create game',`<form id="setup" class="stack">${state||$('name').value.trim().length>=2?'':nick()}
 <fieldset class="mode"><legend>Game mode</legend><div class="grid">
 <label><input type="radio" name="mode" value="regular" ${s.pool!=='VIBE'?'checked':''}><strong>Genre</strong><span>Pick the best track from a selected music genre.</span></label>
 <label><input type="radio" name="mode" value="vibe" ${s.pool==='VIBE'?'checked':''}><strong>Vibe</strong><span>Pick the track that best matches a mood or situation.</span></label></div></fieldset>
 <label>Category selection<select id="method"><option value="random">Random</option><option value="manual" ${s.method&&s.method!=='random'?'selected':''}>Manual</option></select></label>
 <div class="grid">${field('rounds','Rounds',[1,2,3,5,7,10])}<label>Visibility<select id="visibility"><option>Private</option><option ${s.public?'selected':''}>Public</option></select></label></div>
 <details class="advanced"><summary>Advanced settings</summary>
 ${field('pool','Genre pool',['Classic','Underground'])}
 <label id="pickerField">Who picks?<select id="picker"><option value="host">Host Picks</option><option value="turns" ${s.method==='turns'?'selected':''}>Players Take Turns</option></select></label>
 <label id="voiceField">Voice chat<select id="voicePolicy">${[['listen','Listening Mute'],['always','Always Enabled'],['off','Disabled']].map(([v,label])=>`<option value="${v}" ${s.voice===v?'selected':''}>${label}</option>`).join('')}</select></label>
 ${field('listen','Per track',[15,30,45,60,90],' sec')}
 <label class="row"><input type="checkbox" id="ranked" ${s.ranked?'checked':''}> Ranked voting · 3+ players</label></details>
 <button class="yellow">${state?'Save settings':'Create Game'}</button></form>`)
 const form=$('setup'),vibe=()=>form.elements.mode.value==='vibe'
 let regularTime=$('listen').value
 function modeChange(){
  $('voiceField').hidden=!['private','public'].includes(info.voiceScope)||info.voiceScope==='private'&&$('visibility').selectedIndex===1
  $('pool').parentElement.hidden=vibe()
  $('pickerField').hidden=$('method').value!=='manual'
  $('listen').parentElement.hidden=vibe()
  if(!$('listen').disabled)regularTime=$('listen').value
  $('listen').disabled=vibe();$('listen').value=vibe()?'60':regularTime
 }
 form.onchange=modeChange;modeChange()
 form.onsubmit=async e=>{
  e.preventDefault()
  const options={method:$('method').value==='manual'?$('picker').value:'random',voice:$('voicePolicy').value,pool:vibe()?'VIBE':$('pool').value,listen:+$('listen').value,search:defaults.search,rounds:+$('rounds').value,public:$('visibility').selectedIndex===1,ranked:$('ranked').checked}
  if(state){if(await act('settings',{s:options}))$('modal').close()}else enter('create',{s:options})
 }
}
on('create',()=>settings())
function mainMenu(){
 if(!state){$('modal').close();closePanel();list();history.replaceState(null,'','/');window.scrollTo(0,0);return}
 dialog('Leave room?', '<p>You’ll give up your spot. The other players can keep going.</p><div class="grid"><button id="stay">Cancel</button><button id="yes" class="yellow">Leave room</button></div>')
 on('stay',()=>$('modal').close())
 on('yes',async()=>{ $('yes').disabled=true; if(!await act('leave')&&$('yes'))$('yes').disabled=false })
}
on('leave',mainMenu)
document.querySelectorAll('[data-home]').forEach(el=>el.onclick=mainMenu)

async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copied!')}catch{prompt('Copy this invitation',t)}}
on('copy',()=>copy(state.code));on('invite',()=>copy(location.origin+'/?room='+state.code))
$('send').onsubmit=async e=>{e.preventDefault();if(await act('chat',{message:$('message').value}))$('message').value=''}
function clock(){
 if(!state)return
 if(state.phase==='listen'&&Date.now()+offset<state.start){$('timer').textContent='Loading…';return}
 if(state.phase==='submit'&&Date.now()+offset<state.start){$('timer').textContent='Draw';return}
 const bar=$('playProgress')
 if(bar&&state.phase==='listen')bar.value=Math.max(0,Date.now()+offset-state.start)
 let t=Math.max(0,state.end-Date.now()-offset)
 $('timer').textContent=state.end?Math.ceil(t/1000)+'s':state.phase==='final'?'Game over':state.s.public?'Public':'Private'
}

let drawTimer
function sliceText(label){
 const ctx=document.createElement('canvas').getContext('2d')
 for(let size=17;size>=8;size--){
  ctx.font='bold '+size+'px Arial'
  const lines=['']
  for(const word of label.split(' ')){
   const i=lines.length-1,line=(lines[i]+' '+word).trim()
   if(ctx.measureText(line).width>122&&lines[i])lines.push(word)
   else lines[i]=line
  }
  if(lines.length*(size+1)>56||lines.some(line=>ctx.measureText(line).width>122))continue
  return '<text transform="translate(0 -124) rotate(-90)" font-family="Arial,sans-serif" font-size="'+size+'" font-weight="bold" fill="#151410" text-anchor="middle">'+lines.map((line,i)=>'<tspan x="0" y="'+((i-(lines.length-1)/2)*(size+1)+size*.34)+'">'+esc(line)+'</tspan>').join('')+'</text>'
 }
 return '<text y="-121" text-anchor="middle" textLength="82" lengthAdjust="spacingAndGlyphs">'+esc(label)+'</text>'
}
function wheel(r){
 if(!r.shortlist?.length){$('stage').textContent='Drawing…';return}
 const facets=r.shortlist.map((label,i)=>'<g transform="rotate('+i*45+')"><path d="M0 0L-76 -184L0 -201L76 -184Z" stroke="#141411" stroke-width="3" fill="'+colors[i%6]+'"/><path d="M0 0L0 -201L76 -184Z" opacity=".11"/><path d="M-62 -172L0 -201L62 -172L0 -188Z" fill="#fff" opacity=".35"/>'+sliceText(label)+'</g>').join('')
 $('stage').innerHTML=`<span class="label">${r.s.pool==='VIBE'?'VIBE':'Genre'} / Round ${r.round}</span>
 <svg id="disc" role="img" aria-label="Spinning wheel" viewBox="-215 -230 430 450">
 <g id="rotor">${facets}</g><circle r="43" fill="#131310"/><g fill="none" stroke="#6f6d60"><circle r="39"/><circle r="34"/><circle r="29"/></g>
 <path d="M0 -23L21 -11V11L0 23L-21 11V-11Z" fill="#ff692c"/><circle r="5"/>
 <path d="M-20-222H20L0-190Z" stroke="#131310" stroke-width="5" fill="#eee8d7"/></svg>
 <b id="wheelStatus" class="label">Spinning…</b>`
 const rotor=$('rotor'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let tick=0
 function frame(){
  if(!rotor.isConnected||state?.phase!=='spin')return
  const t=Math.max(0,(Date.now()+offset-r.start)/1000)
  const angle=t<1?180*t*t:360*(t-.5)
  rotor.setAttribute('transform','rotate('+angle+')')
  const v=Math.floor((angle+22.5)/45)
  if(v!==tick){tick=v;ping(310,.035)}
  requestAnimationFrame(frame)
 }
 if(!reduced)frame()
 const checkDraw=()=>{
 if(!rotor.isConnected||state?.phase!=='spin')return
 const left=r.end-Date.now()-offset
 if(left<=0&&!busy)act('poll')
 drawTimer=setTimeout(checkDraw,Math.max(120,left))
 }
 clearTimeout(drawTimer);checkDraw()
}
function land(r){
 const rotor=$('rotor'),slot=r.shortlist?.indexOf(r.genre)??-1
 if(!rotor||slot<0){
  const delay=r.start-Date.now()-offset
  if(delay>0){$('stage').innerHTML='<h2>'+esc(r.genre)+'</h2>';drawTimer=setTimeout(()=>{if(state?.phase==='submit'&&!state.submitted)find()},delay)}
  else{ping(880,.25);find()}
  return
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const target=360*8-slot*45,begin=360*6.5
 let tick=-1
 function settle(){
  if(!rotor.isConnected||state?.phase!=='submit')return
  const t=reduced?1:Math.min(1,Math.max(0,(Date.now()+offset-r.start+2200)/1600))
  const angle=begin+(target-begin)*(1-(1-t)**2)
  rotor.setAttribute('transform','rotate('+angle+')')
  const v=Math.floor((angle+22.5)/45)
  if(!reduced&&v!==tick){tick=v;ping(310,.035)}
  if(t<1){requestAnimationFrame(settle);return}
  const winner=rotor.children[slot]
  winner.firstElementChild.setAttribute('fill','#dfea48')
  winner.firstElementChild.setAttribute('stroke-width','6')
  for(const g of rotor.children)if(g!==winner)g.setAttribute('opacity','.53')
  if(!reduced)winner.animate([{opacity:.45},{opacity:1}],{duration:420})
  $('wheelStatus').textContent=r.genre;ping(880,.25)
  drawTimer=setTimeout(()=>{if(rotor.isConnected&&state?.phase==='submit')find()},Math.max(0,r.start-Date.now()-offset))
 }
 clearTimeout(drawTimer);settle()
}
function adminPanel(){
 const current=state?.players.filter(p=>p.bot).length||0
 dialog('Admin tools',`<form class="stack" id="practice">
 ${state?'':nick()}
 <label>Practice players<select id="bots">
 ${state?'<option value="0">No bots</option>':''}
 <option value="1" ${current===1?'selected':''}>1 bot · DJ Echo</option>
 <option value="2" ${current!==1?'selected':''}>2 bots · DJ Echo & MC Orbit</option></select></label>
 <p>Practice bots pick from a sample playlist and vote randomly. Their picks may miss the theme.</p>
 <p class="sub">Only the host can use these tools in a private room. Skip a timer or try a sample track during the game.</p>
 ${state?'':'<p class="sub">1 round · 45s to pick · 60s per track</p>'}
 <button class="yellow">${state?'Apply & reset ready status':'Create practice room'}</button></form>`)
 if(!state&&!$('nick').value)$('nick').value='DJ Test'
 $('practice').onsubmit=async e=>{
 e.preventDefault()
 const bots=+$('bots').value
 if(!state)return enter('create',{bots,s:{...defaults,rounds:1,listen:60,search:defaults.search}})
 if(await act('bots',{bots}))$('modal').close()
 }
}
on('admin',adminPanel)
function adminControls(r,host){
 const tools=$('tools'),practice=r.players.some(x=>x.bot)
 tools.innerHTML=''
 if(r.s.public)return
 if(r.phase==='lobby'&&host){
 tools.innerHTML='<button class="small plain" id="manage">Practice bots</button>'
 on('manage',adminPanel)
 }else if(practice){
 if(r.phase==='results')return
 if(!host||!r.end)return
 if(r.phase==='submit'&&!r.submitted){
 tools.insertAdjacentHTML('beforeend','<button class="small" id="sample">Use sample track</button>')
 on('sample',()=>act('sample'))
 }
 const label={choose:'Use random',spin:'Skip spin',submit:'End picks',listen:'Skip track',vote:'Close voting',results:'Continue'}
 tools.insertAdjacentHTML('beforeend','<button class="small" id="skip">'+label[r.phase]+'</button>')
 on('skip',()=>act('skip',{phase:r.phase,start:r.start}))
 }
}
