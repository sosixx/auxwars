function find(){
 progress(state)
 $('stage').innerHTML=`<h1 class="drawResult" aria-live="polite">${esc(state.genre)}</h1><p>Find a track that best fits the category.</p>
 <form id="find" class="stack wide"><select ${info.spotify?'':'hidden'} aria-label="Search provider" id="provider"><option>YouTube</option>${info.spotify?'<option>Spotify</option>':''}</select>
 <div class="searchLine"><input id="query" required placeholder="Search or paste a track link" aria-label="Track or link">
 <button class="yellow" id="go">Search</button></div><a id="external" hidden target="_blank" rel="noopener">Search on YouTube</a></form>
 <div class="stack wide" id="matches" aria-live="polite"></div>`
 let q=$('query'),provider=$('provider'),out=$('matches')
 function link(){
 let v=encodeURIComponent(q.value||state.genre)
 $('external').href=provider.value==='YouTube'?'https://www.youtube.com/results?search_query='+v:'https://open.spotify.com/search/'+v
 $('external').textContent='Search on '+provider.value
 $('go').textContent=/^https?:/i.test(q.value.trim())?'Preview':'Search'
 }
 let seq=0,timer,previousQuery='',lastSent=0
 function changed(){
  link();$('external').hidden=true;seq++;clearTimeout(timer);previousQuery=''
  if($('playerBox'))stopMedia()
  out.textContent=''
 }
 link();q.oninput=provider.onchange=changed
 $('find').onsubmit=e=>{
  e.preventDefault()
  const v=q.value.trim(),direct=/^https?:/i.test(v)
  if(!v)return
  const key=provider.value+v
  if(key===previousQuery)return
  previousQuery=key
  const id=++seq
  stopMedia()
  out.textContent=direct?'Checking track…':'Searching…'
  clearTimeout(timer)
  timer=setTimeout(async()=>{
   if(id!==seq||!out.isConnected)return
   lastSent=Date.now()
   try{
    const rows=await (direct?api('preview',{url:v}):api('search',{q:v,provider:provider.value}))
    if(id!==seq||!out.isConnected)return
    if(direct){previousQuery='';return displayPreview(rows)}
    $('external').hidden=!!rows.length
    function results(){
     stopMedia()
     out.innerHTML=rows.map((t,i)=>card(t,'<div class="stack"><button class="small" data-preview="'+i+'">Preview</button><button class="small yellow" data-submit="'+i+'">Submit Track</button></div>')).join('')||'No playable matches. Try another title or paste a link.'
     out.onclick=e=>{
      const {preview,submit,back}=e.target.dataset
      if(back)return results()
      if(submit!=null)return act('submit',{url:rows[submit].url,start:0})
      if(preview!=null){
       displayPreview(rows[preview])
       out.insertAdjacentHTML('afterbegin','<button class="small" data-back="1">Back to results</button>')
      }
     }
    }
    results()
   }catch(e){if(id===seq&&out.isConnected){previousQuery='';$('external').hidden=false;out.textContent=e.message}}
  },Math.max(direct?0:250,lastSent+1050-Date.now()))
 }
}
function vote(r){
 let duo=r.duo,ranked=!duo&&r.s.ranked,o=r.tracks.filter(t=>!t.mine),max=Math.min(o.length,ranked?3:1)
 if(r.voted||!o.length){
  $('stage').innerHTML=r.voted?'<h2>Vote registered</h2>':'<h2>No other tracks to judge</h2>'
  return
 }
 $('stage').innerHTML=`<h2>Which track fits the category best?</h2>
 ${duo?'<p>Give your partner a point or pass.</p>':ranked?'<p>Rank up to '+max+' tracks in order.</p>':''}
 ${o.map(t=>card(t,duo?'':ranked?'<button class="small" data-v="'+t.key+'">'+(ballot.includes(t.key)?'#'+(ballot.indexOf(t.key)+1):'Rank')+'</button>':'<button class="small yellow" data-v="'+t.key+'">Vote</button>')).join('')}
 ${duo?'<div class="row center"><button id="pass">Pass</button><button class="yellow" id="cast">Encore +1</button></div>':ranked?'<button class="yellow" id="cast" '+(ballot.length!==max?'disabled':'')+'>Submit ranking</button>':''}`
 for(let el of document.querySelectorAll('[data-v]'))el.onclick=()=>{
 let id=el.dataset.v
 if(!ranked)return act('vote',{ids:[id]})
 ballot=ballot.includes(id)?ballot.filter(x=>x!==id):[...ballot.slice(0,max-1),id]
 vote(r)
 }
 if($('cast'))on('cast',()=>act('vote',{ids:duo?[o[0].key]:ballot}))
 if(duo)on('pass',()=>act('vote',{ids:[]}))
}
function categoryPicker(r){
 const type=r.s.pool==='VIBE'?'vibe':'genre'
 const picker=r.players.find(p=>p.id===r.chooser)
 if(!r.choices){
  $('stage').innerHTML='<span class="label">Choosing the '+type+'</span><h2>'+esc(picker?.name||'A player')+' is choosing…</h2><p>When the timer runs out, the wheel takes over.</p>'
  return
 }
 $('stage').innerHTML=`<span class="label">Your turn</span><h2>Choose a ${type}</h2>
 <form id="choose" class="stack wide"><label>Search or type your own ${type}<input id="category" required autocomplete="off" maxlength="80" placeholder="Start typing…" aria-describedby="pickHint"></label>
 <button class="yellow" id="confirmPick" disabled>Start round</button>
 <p class="sub" id="pickHint">Your choice stays private until you start. No repeats or contact details.</p>
 <div id="categories" role="group" aria-label="Available choices"></div></form>`
 const q=$('category'),list=$('categories')
 function filter(){
  const value=q.value.trim().toLowerCase()
  const matches=r.choices.filter(x=>x.toLowerCase().includes(value))
  list.innerHTML=matches.map(x=>'<button class="small" type="button" data-choice="'+esc(x)+'">'+esc(x)+'</button>').join('')||'<p class="sub">No matches. Start the round with your own '+type+'.</p>'
  list.scrollTop=0
  $('confirmPick').disabled=value.length<2
  $('confirmPick').textContent=value&&!r.choices.some(x=>x.toLowerCase()===value)?'Use custom '+type:'Start round'
 }
 q.oninput=filter;filter()
 list.onclick=e=>{if(e.target.dataset.choice){q.value=e.target.dataset.choice;filter();$('confirmPick').focus()}}
 $('choose').onsubmit=async e=>{
  e.preventDefault()
  const submit=$('confirmPick');submit.disabled=true
  if(!await act('choose',{start:r.start,round:r.round,category:q.value.trim()}))submit.disabled=false
 }
}
function progress(r){
 const steps=$('steps'),hint=$('nextStep'),f=r.phase==='submit'&&Date.now()+offset<r.start?'spin':r.phase
 steps.hidden=hint.hidden=f==='lobby'
 if(steps.hidden)return
 const type=r.s.pool==='VIBE'?'Vibe':'Genre'
 const current={choose:0,spin:0,submit:1,listen:2,vote:3,results:4,final:4}[f]
 const key=type+current
 if(steps.dataset.step!==key){
  steps.dataset.step=key
  steps.innerHTML=[type,'Pick','Listen','Vote','Results'].map((label,i)=>'<li '+(current===i?'aria-current="step"':'')+'>'+label+'</li>').join('')
 }
 const n=r.players.length
 const text={
  submit:r.submitted?'Waiting for the other picks…':'',
  vote:r.ballots+' of '+n+' voted',
  results:r.round===r.s.rounds?'Final scores next':'Next round starts automatically'
 }[f]||''
 hint.hidden=!text
 if(hint.textContent!==text)hint.textContent=text
}
let stageHost
function render(r){
 $('game').hidden=false;$('home').hidden=true
 let {players:P,phase:f,s,tracks:T}=r,host=r.me===r.host,me=P.find(p=>p.id===r.me),lobby=f==='lobby',board=[...P].sort((a,b)=>b.score-a.score)
 $('roomNav').firstElementChild.hidden=!lobby
 $('copy').innerHTML=icon('copy')+r.code
 $('game').dataset.phase=f
 progress(r)
 $('round').textContent=lobby?'Lobby':('Round '+r.round+' / '+s.rounds+(['listen','vote','results'].includes(f)?' · '+r.genre:''))
 $('players').innerHTML='<h3>'+(lobby?'Players '+P.length+'/12':'Leaderboard')+'</h3>'+board.map(p=>`<div class="row"><span class="voiceFace" data-seat="${p.id}">${portrait(p)}</span><div class="grow" style="overflow-wrap:anywhere"><b>${esc(p.name)}</b>${p.bot?' · BOT':p.id===r.me?' (you)':''}<p class="sub">${p.id===r.host?'Host ':''}${!p.online?'Offline':p.missed&&f!=='final'?'Missed round':''}</p></div><b>${lobby?p.ready?'✓ Ready':'Waiting':p.score+' pts'}</b>${!p.bot&&p.id!==r.me?'<button class="plain small flag" title="Mute, block or report" aria-label="Player actions" data-player="'+p.id+'">•••</button>':''}</div>`).join('')
 voice.sync(r)
 const chatType=r.quickOnly?'quick':'text'
 if($('send').dataset.kind!==chatType){
  $('send').dataset.kind=chatType
  $('message').outerHTML=r.quickOnly?'<select id="message" required aria-label="Quick chat"><option value="">Quick chat…</option>'+quickChat.map(m=>'<option>'+esc(m)+'</option>').join('')+'</select>':'<input id="message" maxlength="240" placeholder="Say something…" required aria-label="Chat message">'
 }
 let chat=$('chat'),html=r.chat.map(x=>'<p class="row">'+portrait(x)+'<span><b>'+esc(x.name)+'</b> '+esc(x.message)+'</span></p>').join('')||'<p>Say hi to the room. Keep personal details private.</p>'
 if(chat.dataset.last!==html){chat.dataset.last=html;chat.innerHTML=html;chat.scrollTop=chat.scrollHeight}
 clock()
 let key=JSON.stringify([r.code,r.index,(lobby||f==='final'||f==='results')&&r.host,f,r.start,r.voted,r.submitted,lobby&&[P,s,r.host],['final','results'].includes(f)&&P.map(p=>[p.id,p.blocked])])
 if(stamp===key){if(stageHost!==r.host){stageHost=r.host;adminControls(r,host)}return}
 if(f!=='listen')stopMedia()
 stamp=key;stageHost=r.host;ballot=[];adminControls(r,host)
 let stage=$('stage')
 if(lobby){
 const canStart=P.length>=2&&P.every(p=>p.online&&p.ready)
 stage.innerHTML=`<h2>${s.pool==='VIBE'?'Vibe':'Genre · '+esc(s.pool)}</h2>
 <p>${methodNames[s.method]||'Random'} · ${s.rounds} round${s.rounds>1?'s':''}</p>
 ${P.length===1?'<p>Invite a friend to start.</p>':P.length===2?'<p>Duos give each other an encore point or pass.</p>':''}
 ${host?'<button id="start" class="yellow wide" '+(canStart?'':'disabled hidden')+'>Start Game</button>':''}
 <button id="ready" class="${me.ready?'plain small':'yellow wide'}">${me.ready?'Unready':'Ready up'}</button>
 ${me.ready&&P.length>1&&!(host&&canStart)?'<p>Waiting for '+(canStart?'the host':'players')+'…</p>':''}
 ${host?'<button id="settings" class="plain small">Settings</button>':''}`
 on('ready',()=>act('ready'))
 if(host){on('settings',()=>settings(s));on('start',()=>act('start'))}
 }else if(f==='choose'){categoryPicker(r)}
 else if(f==='spin'){wheel(r)}
 else if(f==='submit'){
 if(r.submitted)stage.innerHTML='<h2>Track submitted!</h2>'+card(T[0])
 else land(r)
 }else if(f==='listen'){
 listeningTrack(r,T[r.index])
 }else if(f==='vote')vote(r)
 else if(f==='results'){
 let top=Math.max(...T.map(t=>t.points)),winners=T.filter(t=>t.points===top)
 const ranked=s.ranked&&!r.duo
 const best=top>0?winners:T
 stage.innerHTML='<h2>'+(top>0?winners.length>1?'Tied winners':'Round winner':T.length?'No votes':'No tracks submitted')+'</h2>'+
 best.map(t=>{
  const p=P.find(p=>p.id===t.by)
  return '<div class="stack wide strip">'+card(t)+'<div class="row center wrap">'+portrait(p)+'<b>'+esc(p?.name||'Former player')+'</b> · '+(t.votes||0)+' vote'+(t.votes===1?'':'s')+(ranked?' · '+t.points+' pts':'')+'</div>'
 }).join('')+
 (host?'<button class="yellow" id="next">'+(r.round===s.rounds?'Final scores':'Next Round')+'</button>':'')+
 (T.length>best.length?'<details class="wide standings"><summary>Other picks</summary>'+T.filter(t=>!best.includes(t)).map(t=>card(t,'<span>'+esc(P.find(p=>p.id===t.by)?.name||'Former player')+' · '+t.votes+' votes</span>')).join('')+'</details>':'')
 if(host)on('next',()=>act('next',{start:r.start}))
 }else{
 let W=board.filter(p=>p.score===board[0].score)
 stage.innerHTML='<h2>'+(W.length>1?'Joint champions':'Champion')+'</h2><h1 style="overflow-wrap:anywhere;max-width:100%">'+W.map(p=>portrait(p)+' '+esc(p.name)).join(' & ')+'</h1><b>'+W[0].score+' points</b>'+(host?'<button id="reset" class="yellow">Play again</button>':'Waiting for the host to restart.')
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
