const optIn=()=>localStorage.mediaChoice==='accept'&&localStorage.mediaPolicy===policyVersion
function card(t,end=''){
 return `<div class="track">${t.art&&optIn()?'<img alt="" src="'+esc(t.art)+'">':''}<div class="grow"><b>${esc(t.title)}</b><p class="sub">${esc(t.artist||t.provider)}${t.duration?' / '+timecode(t.duration):''}${t.offset?' / '+timecode(t.offset):''}</p></div>${end}</div>`
}
function timecode(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function readTime(value){
 if(!/^\d{1,3}:[0-5]\d$/.test(value))throw Error('Use minutes and seconds, for example 1:30.')
 let [m,s]=value.split(':').map(Number),seconds=m*60+s
 if(seconds>43200)throw Error('Maximum start time is 720:00.')
 return seconds
}
let lastPlayer,player,playerReady=false,ytLoader,mediaRun=0,startJob,stallJob,syncJob
function clearJobs(){
 clearTimeout(startJob);clearTimeout(stallJob);clearInterval(syncJob);mediaRun++
}
function stopMedia(){
 clearJobs()
 try{player?.stopVideo?.()}catch{}
 try{player?.destroy?.()}catch{}
 player=null;playerReady=false;lastPlayer=null
}
function loadYT(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 if(ytLoader)return ytLoader
 ytLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const failed=()=>{clearTimeout(timeout);script.remove();ytLoader=null;reject(Error('YouTube could not load. Use the link below.'))}
  const timeout=setTimeout(failed,8500)
  window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);resolve(window.YT)}
  script.onerror=failed;script.src='https://www.youtube.com/iframe_api'
  document.head.append(script)
 })
 return ytLoader
}
function embed(t,live=false){
 stopMedia()
 lastPlayer={t,live}
 const yt=t.provider==='YouTube'
 const link=yt?t.url+'&t='+(t.offset||0)+'s':t.url
 const html=!optIn()?mediaChoice():yt?
 '<div id="ytMount"></div><button class="yellow small" id="enableAudio" hidden>Enable Audio</button><p class="sub" role="status" id="playStatus">Loading YouTube…</p>':
 '<iframe title="Official Spotify player" height="155" src="https://open.spotify.com/embed/track/'+esc(t.id)+'" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe><p class="sub">Press play in Spotify. Account or regional limits may shorten playback.</p>'
 if(yt&&optIn())queueMicrotask(()=>{if(lastPlayer?.t===t)mountPlayer()})
 return '<div id="playerBox" class="stack wide">'+html+'<a id="trackLink" target="_blank" rel="noopener" href="'+esc(link)+'">Open on '+t.provider+'</a></div>'
}
function playNote(text,blocked=false){
 if(!$('playStatus'))return
 $('playStatus').textContent=text
 $('enableAudio').hidden=!blocked
}
function playTarget(){
 const {t,live}=lastPlayer
 return (t.offset||0)+(live?Math.max(0,(Date.now()+offset-state.start)/1000):0)
}
function startVideo(manual=false){
 if(!playerReady||!lastPlayer)return
 if(lastPlayer.live&&Date.now()+offset>=state.end)return
 if(lastPlayer.live&&playTarget()>(lastPlayer.t.offset||0)+1)player.seekTo(playTarget(),true)
 if(manual){player.unMute();if(!player.getVolume())player.setVolume(75)}
 player.playVideo()
}
function queueVideo(){
 clearJobs()
 const {t,live}=lastPlayer
 const at=t.offset||0
 const delay=live?state.start-Date.now()-offset:0
 const bounds={videoId:t.id,startSeconds:playTarget(),endSeconds:at+state.s.listen}
 $('trackLink').href=t.url+'&t='+Math.floor(bounds.startSeconds)+'s'
 playNote(delay>0?'Getting the next track ready…':'Starting audio…')
 if(delay>0){
  player.cueVideoById(bounds)
  startJob=setTimeout(()=>startVideo(),delay)
 }else player.loadVideoById(bounds)
 stallJob=setTimeout(()=>{if(player?.getPlayerState()!==1)playNote('Playback hasn’t started. Try audio or open the link.',true)},Math.max(delay,0)+5500)
 if(live)syncJob=setInterval(()=>{
  if(Date.now()+offset>=state.end){clearJobs();player.stopVideo();return}
  if(player.getPlayerState()===1&&Math.abs(player.getCurrentTime()-playTarget())>2.5)player.seekTo(playTarget(),true)
 },750)
}
async function mountPlayer(){
 const run=mediaRun,mount=$('ytMount')
 if(!mount)return
 try{
 const YT=await loadYT()
 if(run!==mediaRun||!mount.isConnected)return
 $('enableAudio').onclick=()=>startVideo(true)
 stallJob=setTimeout(()=>playNote('Player slow to load. Use the link below.'),8000)
 player=new YT.Player(mount,{width:'100%',height:290,host:'https://www.youtube-nocookie.com',
 playerVars:{origin:location.origin,playsinline:1,autoplay:0},events:{
  onReady:e=>{if(e.target===player){playerReady=true;queueVideo()}},
  onAutoplayBlocked:e=>{if(e.target===player)playNote('Your browser paused playback.',true)},
  onError:e=>{if(e.target===player){clearJobs();playNote('Unavailable or restricted here. Open on YouTube or wait for the next track.')} },
  onStateChange:e=>{
   if(e.target!==player||!lastPlayer)return
   if(e.data===1){
    if(lastPlayer.live&&Date.now()+offset<state.start-250){player.pauseVideo();return}
    clearTimeout(stallJob)
    if(lastPlayer.live&&Math.abs(player.getCurrentTime()-playTarget())>2.5)player.seekTo(playTarget(),true)
    const silent=player.isMuted()||player.getVolume()===0
    playNote(silent?'Audio is muted.':'',silent)
   }else if(e.data===3)playNote('Buffering…')
   else if(e.data===0)playNote('Track ended.')
  }
 }})
 }catch(e){if(run===mediaRun)playNote('YouTube could not load. Use the link below.')}
}
function listeningTrack(r,t){
 const heading='<h2>Listen to everyone&#39;s picks.</h2><p class="sub">Track '+(r.index+1)+' of '+r.count+'</p>'+card(t)+'<progress id="playProgress" aria-label="Playback progress" max="'+(r.end-r.start)+'" value="0"></progress>'
 if(lastPlayer?.live&&playerReady&&t.provider==='YouTube'&&$('nowTrack')&&optIn()){
  $('nowTrack').innerHTML=heading
  player.stopVideo()
  lastPlayer={t,live:true}
  queueVideo()
 }else $('stage').innerHTML='<div id="nowTrack">'+heading+'</div>'+embed(t,true)
}
function mediaChoice(){
 return `<div class="stack strip"><p class="sub">Use external media only if you meet the provider’s age rules. Track filters can miss explicit content. Optional players and artwork send your IP and device details to YouTube or other enabled providers. They may use cookies. You can play with external links instead.</p><div class="grid"><button class="small" type="button" data-media="accept">Accept media</button><button class="small" type="button" data-media="reject">Reject media</button></div><p class="sub">Media preference · ${optIn()?'accepted':localStorage.mediaChoice?'rejected':'off'}</p></div>`
}
function displayPreview(t){
 const out=$('matches'),yt=t.provider==='YouTube'
 out.innerHTML=card(t)+(yt?`<div class="row"><label class="grow">Start (m:ss)<input id="cue" maxlength="6" value="${timecode(t.offset||0)}"></label><button id="testCue" class="small">Preview section</button></div><p id="range" class="sub"></p>`:'')+'<button class="yellow" id="lock">Submit Track</button>'+embed(t)
 function section(){
 const start=yt?readTime($('cue').value.trim()):0
 if(yt)$('range').textContent=timecode(start)+' – '+timecode(start+state.s.listen)+' / '+state.s.listen+' seconds'
 return start
 }
 if(yt){
 section()
 $('cue').oninput=()=>{try{section()}catch{$('range').textContent='Enter a timestamp like 1:30'}}
 on('testCue',()=>{try{$('playerBox').outerHTML=embed({...t,offset:section()})}catch(e){toast(e.message)}})
 }
 on('lock',()=>{try{act('submit',{url:t.url,start:section()})}catch(e){toast(e.message)}})
}
