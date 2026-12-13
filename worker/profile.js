let info={blocks:[],providers:[]},route='',choice='keep',upload='',resetKey=''
const panelOpen=()=>!$('panel').hidden
const field=(name,label,type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`
const go=(where,title)=>`<button type="button" class="plain small" data-page="${where}">${esc(title)}</button>`
const action=(key,title,style='small')=>`<button type="button" class="${style}" data-do="${key}">${esc(title)}</button>`
const checkbox=(name,label)=>`<label class="row"><input type="checkbox" name="${name}" required>${label}</label>`
const providerName=p=>p==='google'?'Google':p==='discord'?'Discord':'Email and password'
const validPhoto=src=>/^\/portrait\/[a-f0-9-]{36}$/.test(src)||optIn()&&/^https:\/\/(?:[a-z0-9-]+\.googleusercontent\.com|cdn\.discordapp\.com)\//i.test(src)
function portrait(p){
 if(!p)return ''
 if(p.pic&&validPhoto(p.pic))return '<img class="face photo" alt="" referrerpolicy="no-referrer" src="'+esc(p.pic)+'">'
 let n=Number(p.avatar)||0
 if(!p.registered&&!p.pic)return face(n)
 let hue=colors[n%6]
 return `<span class="facet"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="${hue}" d="M3 14L12 3H36L45 14V33L30 46H18L3 33Z"/><path fill="#000" opacity=".3" d="M3 14L24 21L45 14L30 3L24 21V43L3 33Z"/><path fill="#fff" opacity=".45" d="M12 3H36L24 12L3 14Z"/><path d="${['M9 20h11v6H9zM28 20h11v6H28z','M8 19l13 4v4L9 24zM40 19l-13 4v4l12-3z','M6 18h36l-6 10H26l-2-4-2 4H12Z','M8 25l6-8 6 8h-4l-2-3-2 3zM28 25l6-8 6 8h-4l-2-3-2 3z','M8 20h11v4H8zM29 18h7v9h-7z','M10 18h9v10h-9zM29 18h9v10h-9z'][n%6]}"/><path fill="none" stroke="#131310" stroke-width="3" d="${n%2?'M17 34H31':'M16 32L24 36L32 32'}"/></svg></span>`
}
const myPortrait=u=>portrait({registered:true,pic:u.picture,avatar:+u.choice?.split(':')[1]||0})
function applyInfo(){
 const u=info.user
 $('name').readOnly=!!u;$('dice').hidden=!!u
 $('name').value=u?.name||sessionStorage.nickname||''
 $('avatar').innerHTML=u?myPortrait(u):face(avatar)
 $('profile').innerHTML=u?myPortrait(u):guestIcon
}
const guestIcon=$('profile').innerHTML
async function reloadInfo(){info=await api('me');applyInfo()}
function closePanel(){
 $('panel').hidden=true;$('panel').innerHTML='';document.body.classList.remove('reading');route=''
 if(location.hash)history.replaceState(null,'',location.pathname+location.search)
 window.scrollTo(0,0)
}
function panel(title,html){
 $('modal').close();$('panel').hidden=false;document.body.classList.add('reading')
 $('panel').innerHTML=`<div class="row between"><h1>${esc(title)}</h1>${action('back',state?'Back to room':'Main menu','plain small')}</div>${html}`
 window.scrollTo(0,0)
}
async function boot(code){
 try{await reloadInfo()}catch{toast('Account service unavailable. You can still play as a guest.')}
 const q=new URLSearchParams(location.search)
 if(q.has('reset')){resetKey=q.get('token');history.replaceState(null,'','/');if(resetKey)return navigate('reset');toast('Reset link expired. Request another link.')}
 if(q.has('profile')||q.has('error')){history.replaceState(null,'','/');if(q.has('error')||q.has('failed'))toast('Could not complete account verification. Try signing in again.');return navigate('profile')}
 if(code&&sessionStorage.room===code){if(!await act('poll',{code})&&!state)join(code)}
 else if(code)join(code)
 else list()
 if(location.hash)navigate(location.hash.slice(1))
}
function authForm(type){
 const reg=type==='register',reset=type==='reset',forgot=type==='forgot'
 const title=reg?'Create account':reset?'New password':forgot?'Reset password':'Sign in'
 const email=field('email','Email','email','autocomplete="email" maxlength="254"')
 const pwd=field('password',reg||reset?'Password · 12 characters minimum':'Password','password','autocomplete="'+(reg||reset?'new-password':'current-password')+'" minlength="12" maxlength="128"')
 const authButton=reg?'Register with email':forgot?'Send reset link':reset?'Save new password':'Sign in'
 const social=info.providers.map(p=>'<button type="submit" formnovalidate name="oauth" value="'+p+'">Continue with '+providerName(p)+'</button>').join('')
 panel(title,`<form id="authForm" class="stack sheet">
 ${reg?field('name','Username','text','maxlength="20" minlength="2" autocomplete="username"'):''}${reset?'':email}${forgot?'':pwd}
 ${reg?checkbox('adult','I am at least 18')+checkbox('terms','I accept the Terms of Service')+checkbox('privacy','I acknowledge the Privacy Policy')+legalLinks(true):''}
 ${!info.mail&&!reset?'<p class="sub">Email delivery is not configured. Email verification, recovery and account linking for unverified addresses are unavailable.</p>':''}
 <button class="yellow">${authButton}</button>
 ${!forgot&&!reset?social:''}
 </form><div class="row wrap">${reg||forgot?go('profile','Sign in'):go('register','Create account')}${!forgot&&!reset&&info.mail?go('forgot','Forgot password?')+action('resend','Resend verification','plain small'):''}${go('legal','Legal')}</div>`)
 $('authForm').onsubmit=async e=>{
 e.preventDefault()
 let f=e.currentTarget,b=Object.fromEntries(new FormData(f)),provider=e.submitter?.value
 if(reg&&(!b.terms||!b.privacy||!b.adult))return toast('Confirm your age, accept the terms and acknowledge privacy.')
 const consent={adult:true,terms:policyVersion,privacy:policyVersion}
 if(provider)return oauth(provider,false,reg)
 const endpoint=forgot?'request-password-reset':reset?'reset-password':reg?'sign-up/email':'sign-in/email'
 await submitTask(e.submitter,async()=>{
 await auth(endpoint,reset?{token:resetKey,newPassword:b.password}:{...b,...consent})
 if(forgot||reg&&info.mail){panel('Check your inbox','<p>If the address is eligible you’ll receive a link. Check spam or try again later.</p>'+go('profile','Sign in'));return}
 await reloadInfo();navigate('profile')
 if(reset)toast('Password updated. Sign in again.')
 })
 }
}
async function auth(path,body={}){
 let res=await fetch('/api/auth/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
 let v=await res.json()
 if(!res.ok)throw Error(v.error||'Account request failed.')
 return v
}
async function submitTask(button,fn){
 if(button)button.disabled=true
 try{await fn()}catch(e){toast(e.message)}finally{if(button)button.disabled=false}
}
async function oauth(provider,link=false,register=false){
 await submitTask(null,async()=>{
 let {url}=await auth(link?'link-social':'sign-in/social',{provider,requestSignUp:register,terms:policyVersion,privacy:policyVersion,adult:true})
 if(!url)throw Error('Provider unavailable.')
 location.assign(url)
 })
}
function stats(u,mode=''){
 const games=u.games.filter(g=>!mode||g.mode===mode),wins=games.reduce((sum,g)=>sum+g.won,0),votes=games.reduce((sum,g)=>sum+g.votes,0)
 const genres=games.flatMap(g=>JSON.parse(g.genres)),rank=[...new Set(genres)].map(k=>[k,genres.filter(g=>g===k).length]).sort((a,b)=>b[1]-a[1])
 return `<div class="row between wrap"><h3>Record</h3><select id="statMode" aria-label="Statistics mode"><option value="">All modes</option>${poolNames.map(k=>'<option '+(mode===k?'selected':'')+'>'+k+'</option>').join('')}</select></div>
 <dl>${Object.entries({'Games played':games.length,'Games won':wins,'Win rate':games.length?Math.round(wins*100/games.length)+'%':'—','Rounds won':genres.length,'Votes received':votes,[mode==='VIBE'?'Best vibes':mode?'Best genres':'Best rounds']:rank.slice(0,3).map(([k,v])=>esc(k)+' × '+v).join(' / ')||'—'}).map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')}</dl><p class="sub">Completed multiplayer games only. Shared wins count. Practice games are excluded.</p>`
}
function profilePage(){
 let u=info.user
 if(!u&&state)return panel('Guest player','<p>Return to the menu to sign in or create an account. Your current game stays on the guest seat.</p>'+accountLinks())
 if(!u)return info.auth?authForm('login'):panel('Guest player','<p>Account registration is not configured on this server. Guest rooms are available.</p>'+accountLinks())
 const links=info.providers.map(p=>{
 const a=u.accounts.find(x=>x.provider===p)
 return a?u.accounts.length>1?action('unlink:'+a.id,'Unlink '+providerName(p)):'<span>'+providerName(p)+' · only sign-in</span>':action('link:'+p,'Link '+providerName(p))
 }).join('')
 panel('Player profile',`<div class="record row">${myPortrait(u)}<div class="grow"><h2>${esc(u.name)}</h2><p class="sub">${esc(u.email)} / ${u.verified?'Verified':'Unverified'}</p></div></div>
 <div id="stats" class="stack sheet">${stats(u)}</div>
 ${state?'<p>Leave the room to edit your profile or change sign-in methods.</p>':`
 <form id="edit" class="stack sheet"><h3>Identity</h3>${field('name','Display name','text','maxlength="20" minlength="2" value="'+esc(u.name)+'"')}
 <div class="row wrap faces">${colors.map((_,i)=>'<button type="button" data-picture="avatar:'+i+'" aria-label="Avatar '+(i+1)+'">'+portrait({avatar:i,registered:true})+'</button>').join('')}</div>
 <label>Custom picture · PNG, JPEG or WebP · 2 MB max<input id="file" type="file" accept="image/png,image/jpeg,image/webp"></label>
 <div class="row wrap" id="photoTools"><span id="photoPreview">${myPortrait(u)}</span>${u.accounts.filter(a=>a.url).map(a=>'<button type="button" class="small" data-picture="provider:'+a.provider+'">Use '+providerName(a.provider)+' picture</button>').join('')}<button type="button" data-picture="reset" class="plain small">Reset picture</button></div>
 <button class="yellow">Save identity</button></form>
 <section class="stack sheet"><h3>Account settings</h3>
 <p class="sub">${u.accounts.map(a=>providerName(a.provider)).join(' / ')}</p>
 ${!u.verified?(info.mail?action('verify','Send verification email'):'<p class="sub">Verification mail is unavailable. Linking needs a verified address.</p>'):''}
 ${links?'<p class="sub">Link only accounts with the same verified email. Sign in again before changes if your session is over ten minutes old.</p><div class="row wrap">'+links+'</div>':''}
 <div class="row wrap">${action('logout','Sign out')}${action('delete','Delete account','plain small')}</div></section>`}
 ${accountLinks()}`)
 $('stats').onchange=e=>$('stats').innerHTML=stats(u,e.target.value)
 if(state)return
 choice='keep';upload=''
 $('file').onchange=async e=>{
 const f=e.target.files[0]
 if(!f)return
 try{
 if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>2097152)throw Error('Choose a PNG, JPEG or WebP under 2 MB.')
 const img=await createImageBitmap(f)
 if(img.width*img.height>16000000){img.close();throw Error('Use an image under 16 megapixels.')}
 const canvas=document.createElement('canvas'),w=Math.min(img.width,img.height)
 canvas.width=canvas.height=192
 canvas.getContext('2d').drawImage(img,(img.width-w)/2,(img.height-w)/2,w,w,0,0,192,192);img.close()
 upload=canvas.toDataURL('image/png').split(',')[1];choice='upload'
 $('photoPreview').innerHTML='<img class="face" alt="Preview" src="data:image/png;base64,'+upload+'">'
 }catch(e){toast(e.message);$('file').value=''}
 }
 $('edit').onsubmit=e=>{e.preventDefault();let name=e.target.elements.name.value.trim();submitTask(e.submitter,async()=>{
 await api('profile',{name,image:choice,png:choice==='upload'?upload:''});await reloadInfo();profilePage();toast('Identity saved.')
 })}
}
function accountLinks(){return '<div class="row wrap">'+go('privacy','Privacy settings')+go('legal','Legal')+go('reports','Reports')+(info.staff?go('queue','Moderation'):'')+'</div>'}
function privacyPage(){
 panel('Privacy settings',mediaChoice()+`<div class="stack sheet"><h3>Personal data</h3><p>Export your information on this device. This file may contain personal information, including your IP address and reports. Keep it private.</p>${action('export','Download JSON')}<p>To ask for further data, correction, restriction, objection or erasure, submit a privacy request.</p>${go('reports','Privacy requests')}</div>
 <div class="stack sheet"><h3>Blocked players</h3>${info.blocks.map(b=>'<div class="row between"><b>'+esc(b.label)+'</b>'+action('unblock:'+b.subject,'Unblock')+'</div>').join('')||'<p>No blocks yet. Use the menu by a player in a room.</p>'}</div>${go('profile','Account settings')}${go('legal','Policies')}`)
}
async function reportsPage(queue=false){
 const reports=await api(queue?'queue':'reports')
 if(route!==(queue?'queue':'reports'))return
 panel(queue?'Moderation':'Reports & complaints',`<div class="stack">${queue?'':reportForm()}<h3>${queue?'Open cases':'Your reports'}</h3>${reports.map(r=>`<div class="stack sheet"><b>${esc(r.kind)} / ${esc(r.status)} / ${new Date(r.made).toLocaleDateString()}</b><span class="sub">${esc(r.id)} ${esc(r.room)}</span><p>${esc(r.detail)}</p><p>${esc(r.decision)}</p>${queue?`<form class="stack decision" data-id="${r.id}"><select aria-label="Action" name="decision"><option>Close</option>${r.targeted?'<option value="Remove">Remove chat & portrait</option><option value="Suspend">Suspend play for seven days</option><option value="Restore">Restore play</option>':''}</select><textarea name="note" placeholder="Reason shown to reporter" required minlength="3" maxlength="600"></textarea><button>Confirm decision</button></form>`:''}</div>`).join('')||'<p>Nothing here yet.</p>'}</div>`)
}
function reportForm(player=''){
 return `<form class="stack sheet report" data-target="${player}"><label>Reason<select name="kind">${['Safety','Illegal content','Copyright','Privacy','Appeal','Conduct'].map(x=>'<option>'+x+'</option>').join('')}</select></label>
 <label>Details<textarea required name="detail" minlength="5" maxlength="2500" placeholder="Where and when, relevant URLs, case number or contact for a reply"></textarea></label>
 <p class="sub">Include the room code if known. Do not send illegal images, passwords or copies of media. For immediate danger in the UK call 999. ${info.contact?'Operator contact: '+esc(info.contact):'Operator contact details are pending. This queue is not an emergency service.'}</p>
 <button class="yellow">Submit report</button></form>`
}
document.addEventListener('submit',e=>{
 const f=e.target
 if(!f.matches('.report,.decision'))return
 e.preventDefault()
 submitTask(e.submitter,async()=>{
 const q=f.matches('.decision')
 const result=await api(q?'moderate':'report',{...Object.fromEntries(new FormData(f)),player:f.dataset.target,id:f.dataset.id})
 if($('modal').open)$('modal').close()
 else await reportsPage(q)
 toast(q?'Decision recorded':'Report received · '+result.id)
 })
})
function navigate(where){
 if(!where){closePanel();return}
 route=where
 if(location.hash!=='#'+where)history.replaceState(null,'','#'+where)
 if(where==='profile')profilePage()
 else if(['register','forgot','reset'].includes(where)&&!state&&info.auth)authForm(where)
 else if(where==='privacy')privacyPage()
 else if(where==='reports'||where==='queue')reportsPage(where==='queue').catch(e=>toast(e.message))
 else legalPage(where)
}
async function perform(cmd,button){
 const [key,...tail]=cmd.split(':'),value=tail.join(':')
 if(key==='back')return closePanel()
 if(key==='resend'){
 const email=$('authForm').elements.email
 if(!email.reportValidity())return
 await auth('send-verification-email',{email:email.value});toast('Check your inbox if your address needs verification.');return
 }
 if(key==='verify'){await auth('send-verification-email',{email:info.user.email});return toast('Check your inbox.')}
 if(key==='link')return oauth(value,true)
 if(key==='unlink'){await auth('unlink-account',{accountId:value});await reloadInfo();return profilePage()}
 if(key==='export'){
 let record=await api('export')
 record.media={choice:localStorage.mediaChoice||'off',time:localStorage.mediaAt,policy:localStorage.mediaPolicy}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));a.download='AUX-WARS-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);return
 }
 if(key==='delete'){
 dialog('Delete account?',`<form id="erase" class="stack"><p>Your profile, pictures, linked sign-ins and statistics will be permanently deleted. Safety reports may be retained. Sign in again first if your login is older than ten minutes.</p>${info.user.accounts.some(a=>a.provider==='credential')?field('password','Current password','password'):''}${checkbox('confirm','Delete my account permanently')}<button class="yellow">Delete account</button></form>`)
 $('erase').onsubmit=e=>{e.preventDefault();submitTask(e.submitter,async()=>{await auth('delete-user',{password:e.target.elements.password?.value});await signedOut()})}
 return
 }
 if(key==='logout'){await auth('sign-out');return signedOut()}
 if(key==='unblock'||key==='block'){
 await api(key,key==='block'?{player:value}:{subject:value});$('modal').close();await reloadInfo()
 if(route==='privacy')privacyPage()
 if(state)await act('poll')
 toast(key==='block'?'Player blocked':'Player unblocked')
 }
}
async function signedOut(){
 $('modal').close();sessionStorage.removeItem('nickname');sessionStorage.removeItem('adult')
 localStorage.player=token=crypto.randomUUID()
 await reloadInfo();closePanel();list()
}
on('profile',async()=>{try{await reloadInfo();navigate('profile')}catch(e){toast(e.message)}})
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const d=button.dataset
 if(d.page)return navigate(d.page)
 if(d.do)return submitTask(button,()=>perform(d.do,button))
 if(d.picture){
 choice=d.picture;$('file').value=''
 const [type,v]=choice.split(':')
 const pic=type==='provider'?info.user.accounts.find(a=>a.provider===v)?.url:''
 $('photoPreview').innerHTML=pic&&!optIn()?'<span class="sub">Provider selected. Allow media for preview.</span>':portrait({registered:true,avatar:+v||0,pic})
 }
 if(d.media){
 localStorage.mediaChoice=d.media;localStorage.mediaAt=String(Date.now());localStorage.mediaPolicy=policyVersion
 if($('playerBox')&&state&&lastPlayer)$('playerBox').outerHTML=embed(lastPlayer.t,lastPlayer.live)
 if(!optIn())document.querySelectorAll('img[src^="https:"]').forEach(el=>el.remove())
 if(route==='privacy')privacyPage()
 applyInfo();toast(optIn()?'Optional media enabled':'Optional media off')
 }
 if(d.player){
 let p=state.players.find(x=>x.id===d.player)
 if(!p)return
 dialog('Player actions','<p>'+esc(p.name)+'</p>'+voice.controls(p)+(p.blocked?go('privacy','Manage blocks'):action('block:'+p.id,'Block player'))+reportForm(p.id))
 voice.playerActions(p)
 }
})
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)))
