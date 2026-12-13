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
function toast(t){clearTimeout(notice);let z=$('toast');($('modal').open?$('modal'):document.body).append(z);z.textContent=t;z.hidden=false;notice=setTimeout(()=>z.hidden=true,4200)}
function dialog(title,html){
 let m=$('modal');document.body.append($('toast'));m.innerHTML='<div class="stack"><div class="row between"><h2>'+title+'</h2><button class="plain" aria-label="Close" id="close">✕</button></div>'+html+'</div>';on('close',()=>m.close());m.showModal()
}
function sound(){$('sound').innerHTML=icon(muted?'mute':'sound')+'<span>Sound '+(muted?'off':'on')+'</span>';$('sound').setAttribute('aria-pressed',String(!muted));$('sound').title=muted?'Enable sound effects':'Mute sound effects'}
sound();on('sound',()=>{muted=!muted;sessionStorage.mute=+muted;sound();ping()})
$('help').innerHTML=icon('help')+' How to play'
on('help',()=>dialog('How to play',`<p><b>Get 2–12 players together.</b> Pick a nickname, create a room or join with a code. Everyone readies up, then the host starts.</p><p><b>Spin & dig.</b> Match the genre or, in VIBE, the mood before time runs out. Submit a compatible track link. Miss the timer and you can still vote.</p><p><b>Listen blind.</b> The room hears the same anonymous lineup in random order. Press play if prompted.</p><p><b>Vote.</b> One vote earns a track one point. Ranked rooms give 3, 2 and 1 points in order. No self-votes. Ties share the win.</p><p><b>Duos.</b> By readying up you agree to judge each other’s picks. Give one encore point if you’d replay the track, or pass. Highest total wins.</p>`))
$('avatar').innerHTML=face(avatar);$('name').value=sessionStorage.nickname||''
$('dice').innerHTML=icon('dice');on('dice',()=>{avatar=(avatar+1)%6;sessionStorage.avatar=avatar;$('avatar').innerHTML=face(avatar)})
$('create').innerHTML=icon('plus')+' Create room';$('join').innerHTML=icon('join')+' Join room'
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
 let res=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,token,code:state?.code,round:state?.round,...data}),signal:AbortSignal.timeout(12000)})
 let v=await res.json();if(v.error)throw Error(v.error);return v
}
async function list(){
 if(state)return
 try{
 let rows=(await api('list')).filter(r=>!$('filter').value||r.pool===$('filter').value)
 $('list').innerHTML=rows.map(r=>`<div class="box row between"><div class="grow"><b>${esc(r.name)}’s room</b><p>${esc(r.pool)}</p></div>${r.count}/12<button class="small yellow" data-room="${r.code}">Join</button></div>`).join('')||'<div class="empty center">No matching public rooms. Create a room to start a battle.</div>'
 }catch{$('list').innerHTML='<div class="empty center">Lobby browser offline. Refresh to reconnect.</div>'}
}
$('list').onclick=e=>{if(e.target.dataset.room)join(e.target.dataset.room)}
$('filter').onchange=list
on('refresh',async()=>{$('refresh').disabled=true;$('refresh').textContent='Checking…';await list();setTimeout(()=>{$('refresh').innerHTML=icon('refresh')+' Refresh';$('refresh').disabled=false},400)})
function exitRoom(){clearTimeout(drawTimer);voice.leave();roomSocket?.disconnect();roomSocket=null;closePanel();$('modal').close();$('chat').innerHTML='';$('chat').dataset.last='';$('message').value='';state=null;stamp='';sessionStorage.removeItem('room');history.replaceState(null,'','/');$('home').hidden=false;$('game').hidden=true;$('stage').innerHTML='';list()}
async function act(action,data={}){
 if(busy&&['poll','create','join'].includes(action))return
 let seq=++previous
 busy=true
 try{
 const sent=Date.now();let r=await api(action,data)
 if(seq!==previous)return
 if(action==='leave'){exitRoom();return true}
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
 if(!info.user&&sessionStorage.adult!=='yes'&&!$('modal').querySelector('[name=age]:checked'))return toast('Confirm your age before joining.')
 let name=info.user?.name||($('nick')?.value??$('name').value).trim()
 if(!name){$('nick')?.focus();return toast('Pick a nickname first')}
 sessionStorage.nickname=name;$('name').value=name;sessionStorage.adult='yes';return act(action,{...data,name,avatar,adult:true})
}
const nick=()=>'<label>Nickname<input id="nick" required maxlength="20" placeholder="Your nickname" '+(info.user?'readonly ':'')+'value="'+esc($('name').value)+'"></label>'+(sessionStorage.adult==='yes'||info.user?'':'<label class="row"><input type="checkbox" name="age" required> I am 18 or older</label>')
function join(code=''){
 dialog('Join room',`<form id="joinform" class="stack">${nick()}<label>Room code<input required id="code" maxlength="6" placeholder="ABC123" style="text-transform:uppercase" value="${esc(code)}"></label><button class="pink">Join room</button></form>`)
 $('joinform').onsubmit=e=>{e.preventDefault();enter('join',{code:$('code').value.trim()})}
 if($('nick').value)$('code').focus()
}
on('join',()=>join())
function settings(s=defaults){
 let field=(k,label,options,unit='')=>`<label>${label}<select id="${k}">${options.map(v=>`<option value="${esc(v)}" ${v===s[k]?'selected':''}>${esc(v)}${unit}</option>`).join('')}</select></label>`
 dialog(state?'Room settings':'Create room',`<form id="setup" class="stack">${state?'':nick()}
 <div class="grid"><label>Visibility<select id="visibility"><option>Private</option><option ${s.public?'selected':''}>Public</option></select></label>${field('rounds','Rounds',[1,2,3,5,7,10])}</div>
 <fieldset class="mode"><legend>Game mode</legend><div class="grid">${poolNames.map(k=>`<label class="${k==='VIBE'?'vibeMode':''}"><input type="radio" name="pool" value="${k}" ${s.pool===k?'checked':''}><strong>${k}</strong><span>${k==='VIBE'?'Match the mood · Any genre':k==='Classic'?'Genre · Essentials':'Genre · Deep cuts'}</span></label>`).join('')}</div></fieldset>
 <label id="voiceField">Voice chat<select id="voicePolicy">${[['listen','Listening Mute'],['always','Always Enabled'],['off','Disabled']].map(([v,label])=>`<option value="${v}" ${s.voice===v?'selected':''}>${label}</option>`).join('')}</select></label>
  <div class="grid">${field('search','Search time',[30,60,90,120,180],' sec')}${field('listen','Per track',[15,30,45,60,90],' sec')}</div>
 <label class="row"><input type="checkbox" id="ranked" ${s.ranked?'checked':''}> Ranked voting (3+ players)</label>
 <button class="yellow">${state?'Save & reset ready status':'Create room'}</button></form>`)
 let regularTime=$('listen').value
 const modeChange=()=>{
 $('voiceField').hidden=!['private','public'].includes(info.voiceScope)||info.voiceScope==='private'&&$('visibility').selectedIndex===1
 const vibe=$('setup').elements.pool.value==='VIBE';if(!$('listen').disabled)regularTime=$('listen').value;$('listen').disabled=vibe;$('listen').value=vibe?'60':regularTime}
 $('setup').onchange=modeChange;modeChange()
 $('setup').onsubmit=async e=>{
 e.preventDefault()
 let s={voice:$('voicePolicy').value,pool:$('setup').elements.pool.value,listen:+$('listen').value,search:+$('search').value,rounds:+$('rounds').value,public:$('visibility').selectedIndex===1,ranked:$('ranked').checked}
 if(state){if(await act('settings',{s}))$('modal').close()}else enter('create',{s})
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
 let t=Math.max(0,state.end-Date.now()-offset)
 $('timer').textContent=state.end?Math.ceil(t/1000)+'s':state.phase==='final'?'Game over':state.s.public?'Public':'Private'
}

let drawTimer
function wheel(r){
 const angle=2160-(r.slot||0)*30
 const vibe=r.s.pool==='VIBE'
 const facets=Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30})">
 <path d="M0 0L-52 -193L0 -201L52 -193Z" stroke="#141411" stroke-width="3" fill="${colors[(i+(vibe?1:0))%6]}"/>
 <path d="M0 0L0 -201L52 -193Z" opacity=".13"/><path d="M-43 -162L0 -201L43 -162L0 -177Z" fill="#fff" opacity=".35"/>
 <path d="M-15 -186H15L0 -174Z"/><text y="-111" text-anchor="middle" font-family="Press,sans-serif" font-weight="900" font-size="40">?</text></g>`).join('')
 $('stage').innerHTML=`<span class="label">${vibe?'VIBE':'Genre'} / Round ${r.round}</span>
 <svg id="disc" role="img" aria-label="Mystery wheel spinning" viewBox="-215 -230 430 450">
 <g id="rotor">${facets}</g><circle r="43" fill="#131310"/><g fill="none" stroke="#6f6d60"><circle r="39"/><circle r="34"/><circle r="29"/></g>
 <path d="M0 -23L21 -11V11L0 23L-21 11V-11Z" fill="#ff692c"/><circle r="5"/>
 <path d="M-22-222H22L0-177Z" stroke="#131310" stroke-width="5" fill="#eee8d7"/></svg>
 <b class="label">Spinning…</b>`
 const rotor=$('rotor'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const duration=r.end-r.start
 if(!reduced){
 const anim=rotor.animate([{transform:'rotate(0deg)'},{transform:'rotate('+angle+'deg)'}],{duration,easing:'cubic-bezier(.28,0,.14,1)',fill:'forwards'})
 let tick=-1
 function frame(){
 if(!rotor.isConnected||anim.playState==='finished')return
 const elapsed=Math.max(0,Date.now()+offset-r.start)
 if(Math.abs(anim.currentTime-elapsed)>70)anim.currentTime=Math.min(duration,elapsed)
 const v=Math.floor(anim.effect.getComputedTiming().progress*angle/30)
 if(v!==tick){tick=v;ping(310,.035)}
 requestAnimationFrame(frame)}
 frame()
 }
 const checkDraw=()=>{
 if(!rotor.isConnected)return
 const left=r.end-Date.now()-offset
 if(left<=0&&!busy)act('poll')
 drawTimer=setTimeout(checkDraw,Math.max(120,left))
 }
 clearTimeout(drawTimer);checkDraw()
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
 ${state?'':'<p class="sub">1 round · 60s to pick · 60s per track</p>'}
 <button class="yellow">${state?'Apply & reset ready status':'Create practice room'}</button></form>`)
 if(!state&&!$('nick').value)$('nick').value='DJ Test'
 $('practice').onsubmit=async e=>{
 e.preventDefault()
 const bots=+$('bots').value
 if(!state)return enter('create',{bots,s:{...defaults,rounds:1,listen:60,search:60}})
 if(await act('bots',{bots}))$('modal').close()
 }
}
on('admin',adminPanel)
function adminControls(r,host){
 const tools=$('tools'),practice=r.players.some(x=>x.bot)
 tools.innerHTML=''
 if(r.s.public)return
 if(r.phase==='lobby'&&host){
 tools.innerHTML='<b>'+(practice?'Practice room':'Host controls')+'</b><button class="small" id="manage">Admin / Bots</button>'
 on('manage',adminPanel)
 }else if(practice){
 tools.innerHTML='<b>Practice room</b>'
 if(!host||!r.end)return
 if(r.phase==='submit'&&!r.submitted){
 tools.insertAdjacentHTML('beforeend','<button class="small yellow" id="sample">Use sample track</button>')
 on('sample',()=>act('sample'))
 }
 const label={spin:'Skip spin',submit:'End picks',listen:'Skip track',vote:'Close voting',results:'Continue'}
 tools.insertAdjacentHTML('beforeend','<button class="small" id="skip">'+label[r.phase]+'</button>')
 on('skip',()=>act('skip',{phase:r.phase,start:r.start}))
 }
}
