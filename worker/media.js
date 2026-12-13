const optIn=()=>localStorage.mediaChoice==='accept'&&localStorage.mediaPolicy===policyVersion
function card(t,end=''){
 return `<div class="track">${t.art&&optIn()?'<img alt="" src="'+esc(t.art)+'">':''}<div class="grow"><b>${esc(t.title)}</b><p class="sub">${esc(t.artist||t.provider)}${t.offset?' / '+timecode(t.offset):''}</p></div>${end}</div>`
}
function timecode(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function readTime(value){
 if(!/^\d{1,3}:[0-5]\d$/.test(value))throw Error('Use minutes and seconds, for example 1:30.')
 let [m,s]=value.split(':').map(Number),seconds=m*60+s
 if(seconds>43200)throw Error('Maximum start time is 720:00.')
 return seconds
}
let lastPlayer
function embed(t,live=false){
 lastPlayer={t,live}
 const yt=t.provider==='YouTube',at=t.offset||0,len=state.s.listen
 const elapsed=live?Math.max(0,Math.floor((Date.now()+offset-state.start)/1000)):0
 const url=yt?'https://www.youtube-nocookie.com/embed/'+t.id+'?playsinline=1&autoplay='+(live?1:0)+'&start='+(at+elapsed)+'&end='+(at+len):'https://open.spotify.com/embed/track/'+t.id
 const link=yt?t.url+'&t='+(at+elapsed)+'s':t.url
 const how=yt?'Press play if needed. Short tracks end naturally. If playback is restricted, use the link.':'Press play in Spotify. Account or regional limits may shorten playback. The room timer continues.'
 let html=optIn()?`<iframe title="Official ${t.provider} player" height="${yt?290:155}" src="${url}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe><p class="sub">${how}</p>`:mediaChoice()
 return `<div id="playerBox" class="stack wide">${html}<a target="_blank" rel="noopener" href="${esc(link)}">Open on ${t.provider}</a></div>`
}
function mediaChoice(){
 return `<div class="stack strip"><p class="sub">Use external media only if you meet the provider’s age rules. Track filters can miss explicit content. Optional players and artwork send your IP and device details to YouTube or other enabled providers. They may use cookies. You can play with external links instead.</p><div class="grid"><button class="small" type="button" data-media="accept">Accept media</button><button class="small" type="button" data-media="reject">Reject media</button></div><p class="sub">Media preference · ${optIn()?'accepted':localStorage.mediaChoice?'rejected':'off'}</p></div>`
}
function displayPreview(t){
 const out=$('matches'),yt=t.provider==='YouTube'
 out.innerHTML=card(t)+(yt?`<div class="row"><label class="grow">Start (m:ss)<input id="cue" maxlength="6" value="${timecode(t.offset||0)}"></label><button id="testCue" class="small">Preview section</button></div><p id="range" class="sub"></p>`:'')+'<button class="pink" id="lock">Lock in track</button>'+embed(t)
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
