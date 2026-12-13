function find(){
 $('stage').innerHTML=`<span class="label">${state.s.pool==='VIBE'?'Match the vibe · Any genre':'Find your best track'}</span><h1 class="drawResult" aria-live="polite">${esc(state.genre)}</h1>
 <form id="find" class="stack wide">${!info.spotify?'<p class="sub">Submit a YouTube video. Spotify playback is unavailable for this game.</p>':''}<select aria-label="Search provider" id="provider"><option>YouTube</option>${info.spotify?'<option>Spotify</option>':''}</select>
 <input id="query" required placeholder="Search or paste a track link" aria-label="Track or link">
 <div class="row center wrap"><button class="yellow" id="go">Search</button><a id="external" target="_blank" rel="noopener">Search on YouTube</a></div></form>
 <div class="stack wide" id="matches"></div>`
 let q=$('query'),provider=$('provider'),out=$('matches')
 function link(){
 let v=encodeURIComponent(q.value||state.genre)
 $('external').href=provider.value==='YouTube'?'https://www.youtube.com/results?search_query='+v:'https://open.spotify.com/search/'+v
 $('external').textContent='Search on '+provider.value
 $('go').textContent=/^https?:/i.test(q.value.trim())?'Preview':'Search'
 }
 link();q.oninput=provider.onchange=link
 async function preview(url){
 out.textContent='Checking track…'
 try{
 let t=await api('preview',{url})
 if(!out.isConnected)return
 displayPreview(t)
 }catch(e){out.textContent=e.message}
 }
 $('find').onsubmit=async e=>{
 e.preventDefault()
 let v=q.value.trim()
 if(/^https?:/i.test(v))return preview(v)
 out.textContent='Searching…'
 try{
 let rows=await api('search',{q:v,provider:provider.value})
 out.innerHTML=rows.map((t,i)=>card(t,'<button class="small" data-i="'+i+'">Preview</button>')).join('')||'No matches. Try another search.'
 out.onclick=e=>{if(e.target.dataset.i)preview(rows[e.target.dataset.i].url)}
 }catch(e){out.textContent=e.message}
 }
}
function vote(r){
 let duo=r.duo,ranked=!duo&&r.s.ranked,o=r.tracks.filter(t=>!t.mine),max=Math.min(o.length,ranked?3:1)
 $('stage').innerHTML=r.voted?'<h2>Vote locked</h2><p>Waiting for the room…</p>':!o.length?'<h2>No eligible tracks</h2><p>Waiting for the room…</p>':`<h2>${duo?'Play it again?':ranked?'Rank your top '+max:'Vote for your favourite'}</h2>
 ${r.s.pool==='VIBE'?'<p>Which track best captures “'+esc(r.genre)+'”?</p>':''}<p>${duo?'An encore awards your partner one point.':ranked?'Select in order for 3, 2, then 1 point. Tap again to remove.':'One vote, one point.'}</p>
 ${r.tracks.map(t=>card(t,t.mine?'<b>Your pick</b>':duo?'':`<button class="small ${ballot.includes(t.key)?'pink':''}" data-v="${t.key}">${ballot.includes(t.key)?'#'+(ballot.indexOf(t.key)+1):'Pick'}</button>`)).join('')}
 <div class="row wrap center">${duo?'<button id="pass">Pass</button>':''}<button class="yellow" id="cast" ${!duo&&ballot.length!==max?'disabled':''}>${duo?'Encore +1':'Lock vote'}</button></div>`
 if(!$('cast'))return
 for(let el of document.querySelectorAll('[data-v]'))el.onclick=()=>{
 let id=el.dataset.v
 ballot=ballot.includes(id)?ballot.filter(x=>x!==id):[...ballot.slice(0,max-1),id]
 vote(r)
 }
 on('cast',()=>act('vote',{ids:duo?[o[0].key]:ballot}))
 if(duo)on('pass',()=>act('vote',{ids:[]}))
}
let stageHost
function render(r){
 $('game').hidden=false;$('home').hidden=true
 let {players:P,phase:f,s,tracks:T}=r,host=r.me===r.host,me=P.find(p=>p.id===r.me),lobby=f==='lobby',board=[...P].sort((a,b)=>b.score-a.score)
 $('copy').innerHTML=icon('copy')+r.code
 $('round').textContent=lobby?'Waiting room / '+s.pool:'Round '+r.round+' / '+s.rounds+' / '+s.pool+'  ·  '+(f==='spin'?(s.pool==='VIBE'?'Vibe draw':'Genre draw'):r.genre)
 $('players').innerHTML='<h3>'+(lobby?'Players '+P.length+'/12':'Leaderboard')+'</h3>'+board.map(p=>`<div class="row"><span class="voiceFace" data-seat="${p.id}">${portrait(p)}</span><div class="grow" style="overflow-wrap:anywhere"><b>${esc(p.name)}</b>${p.bot?' · BOT':p.id===r.me?' (you)':''}<p class="sub">${p.id===r.host?'Host ':''}${!p.online?'Offline':''}</p></div><b>${lobby?p.ready?'✓ Ready':'Waiting':p.score+' pts'}</b>${!p.bot&&p.id!==r.me?'<button class="plain small flag" aria-label="Player actions" data-player="'+p.id+'">•••</button>':''}</div>`).join('')
 voice.sync(r)
 let chat=$('chat'),html=r.chat.map(x=>'<p class="row">'+portrait(x)+'<span><b>'+esc(x.name)+'</b> '+esc(x.message)+'</span></p>').join('')||'<p>Say hi to the room!</p>'
 if(chat.dataset.last!==html){chat.dataset.last=html;chat.innerHTML=html;chat.scrollTop=chat.scrollHeight}
 clock()
 let key=JSON.stringify([r.code,(lobby||f==='final'||f==='results')&&r.host,f,r.start,r.voted,r.submitted,lobby&&[P,s,r.host],['final','results'].includes(f)&&P.map(p=>[p.id,p.blocked])])
 if(stamp===key){if(stageHost!==r.host){stageHost=r.host;adminControls(r,host)}if($('count'))$('count').textContent=r.count+' / '+P.length+' submitted';return}
 stamp=key;stageHost=r.host;ballot=[];adminControls(r,host)
 let stage=$('stage')
 if(lobby){
 stage.innerHTML=`<span class="label">Room code</span><h1>${r.code}</h1><button class="pink small" id="share">${icon('copy')} Copy invite link</button>
 <div class="strip stack wide"><h3>${esc(s.pool)}</h3>${s.pool==='VIBE'?'<p>Pick any track that captures the mood. Vote for the closest match.</p>':''}
 <p>${s.rounds} round${s.rounds>1?'s':''} · ${s.search}s to pick · ${s.listen}s per track</p>
 <p class="sub">${P.length<=2?'Duos judge each other with an encore point or a pass. By readying up, you agree to this rule. ':''}${P.length!==2?'For 3+ players, '+(s.ranked?'rank up to three tracks.':'vote for one track.'):''}</p></div>
 <div class="row wrap center">${host?'<button id="settings">Settings</button>':''}<button id="ready" class="yellow">${me.ready?'Unready':'Ready up'}</button></div>
 ${host?'<button id="start" class="purple wide" '+(P.length<2||!P.every(p=>p.online&&p.ready)?'disabled':'')+'>Start battle</button>':''}<p class="sub">${P.length<2?'Invite at least one more player.':host?'Everyone must be ready to start.':'The host starts the game.'}</p>`
 on('share',()=>copy(location.origin+'/?room='+state.code));on('ready',()=>act('ready'))
 if(host){on('settings',()=>settings(s));on('start',()=>act('start'))}
 }else if(f==='spin'){wheel(r)}
 else if(f==='submit'){
 if(r.submitted)stage.innerHTML='<h2>Track locked!</h2>'+card(T[0])+'<p id="count">'+r.count+' / '+P.length+' submitted</p>'
 else {ping(880,.45);find()}
 }else if(f==='listen'){
 let t=T[r.index];stage.innerHTML='<h2>Track '+(r.index+1)+' of '+r.count+'</h2>'+card(t)+embed(t,true)
 }else if(f==='vote')vote(r)
 else if(f==='results'){
 let top=Math.max(...T.map(t=>t.points)),winners=T.filter(t=>t.points===top)
 stage.innerHTML='<h2>'+(top>0?winners.length>1?'Shared win!':'Round winner!':'No points this round')+'</h2>'+[...T].sort((a,b)=>b.points-a.points).map(t=>'<div class="stack wide strip '+(t.points===top&&top?'yellow':'')+'">'+card(t)+'<div class="row center">'+portrait(P.find(p=>p.id===t.by))+'<b>'+esc(P.find(p=>p.id===t.by)?.name||'Former player')+' · +'+t.points+'</b></div></div>').join('')+'<p>'+(r.round===s.rounds?'Final scores':'Next spin')+' coming up…</p>'
 }else{
 let W=board.filter(p=>p.score===board[0].score)
 stage.innerHTML='<h1>♛</h1><h2>'+(W.length>1?'Joint champions':'Champion')+'</h2><h1 style="overflow-wrap:anywhere;max-width:100%">'+W.map(p=>portrait(p)+' '+esc(p.name)).join(' & ')+'</h1><b>'+W[0].score+' points</b>'+(host?'<button id="reset" class="yellow">Play again</button>':'Waiting for the host to restart.')
 if(host)on('reset',()=>act('reset'))
 }
 clock()
}
$('modal').onclose=()=>document.body.append($('toast'))
let code=new URLSearchParams(location.search).get('room')
boot(code)
setInterval(()=>{if(state)act('poll')},1050)
setInterval(()=>{if(!state&&!document.hidden&&!panelOpen())list()},12000)
setInterval(clock,200)
