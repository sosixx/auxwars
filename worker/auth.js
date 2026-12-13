import {betterAuth} from 'better-auth'
import {decode,encode} from 'fast-png'
const day=86400000
const query=(db,sql,...params)=>db.prepare(sql).bind(...params)
const one=(db,sql,...params)=>query(db,sql,...params).first()
const rows=async(db,sql,...params)=>(await query(db,sql,...params).all()).results
const run=(db,sql,...params)=>query(db,sql,...params).run()
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}})
const handle=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_ .-]{1,19}$/.test(v)&&v===v.trim()
const originOf=(req,env)=>env.APP_ORIGIN||new URL(req.url).origin
const authReady=env=>!!(env.APP_ORIGIN&&env.BETTER_AUTH_SECRET?.length>=32)
const mailReady=env=>!!(env.SEND_MAIL||(env.RESEND_API_KEY&&env.MAIL_FROM))
const providers=env=>['google','discord'].filter(p=>env[p.toUpperCase()+'_CLIENT_ID']&&env[p.toUpperCase()+'_CLIENT_SECRET'])
const isStaff=(env,u)=>!!(u?.emailVerified&&env.MODERATOR_EMAILS?.toLowerCase().split(',').map(x=>x.trim()).includes(u.email.toLowerCase()))
const fresh=s=>s&&Date.now()-new Date(s.session.createdAt).valueOf()<600000
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),n=>n.toString(16).padStart(2,'0')).join('')
async function limit(db,key,max,window=60000){
 const now=Date.now()
 const result=await one(db,'INSERT INTO limits(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits',await hash(key),now+window,now,now)
 check(result.hits<=max,'Too many requests. Try again later.')
}
async function send(env,to,url,subject){
 if(!mailReady(env))return
 const letter={from:env.MAIL_FROM,to:[to],subject:'AUX WARS • '+subject,text:subject+'\n\n'+url+'\n\nOnly use this link if you requested it. Otherwise ignore this message.'}
 if(env.SEND_MAIL)return env.SEND_MAIL(letter)
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(letter)})
 if(!r.ok)throw Error('Unable to send account email')
}
function authFor(env){
 const socialProviders={},db=env.DB
 let photo
 for(const provider of providers(env)){
 const key=provider.toUpperCase()
 socialProviders[provider]={clientId:env[key+'_CLIENT_ID'],clientSecret:env[key+'_CLIENT_SECRET'],disableImplicitSignUp:true,
 ...(provider==='discord'?{prompt:'consent'}:{}),
 mapProfileToUser:async p=>{
 if((provider==='google'?p.email_verified:p.verified)!==true)throw Error('A verified email is required.')
 photo=p.picture||p.image_url
 return {name:'DJ-'+crypto.randomUUID().slice(0,10),image:null}
 }}
 }
 return betterAuth({
 appName:'AUX WARS',baseURL:env.APP_ORIGIN,secret:env.BETTER_AUTH_SECRET,database:db,telemetry:{enabled:false},trustedOrigins:[env.APP_ORIGIN],
 advanced:{useSecureCookies:env.APP_ORIGIN.startsWith('https:'),cookiePrefix:'aux',ipAddress:{ipAddressHeaders:['cf-connecting-ip','x-real-ip']}},
 socialProviders,account:{encryptOAuthTokens:true,accountLinking:{enabled:true,disableImplicitLinking:true,allowDifferentEmails:false,allowUnlinkingAll:false,requireLocalEmailVerified:true}},
 user:{additionalFields:{termsVersion:{type:'string',input:false},privacyVersion:{type:'string',input:false},termsAt:{type:'number',input:false},privacyAt:{type:'number',input:false}},deleteUser:{enabled:true,afterDelete:async user=>eraseFootprint(db,user.id)}},
 session:{expiresIn:604800,updateAge:86400,freshAge:600},
 rateLimit:{enabled:true,storage:'database',window:60,max:40,customRules:{'/sign-in/email':{window:60,max:8},'/sign-up/email':{window:300,max:5},'/request-password-reset':{window:300,max:3}}},
 emailAndPassword:{enabled:true,minPasswordLength:12,maxPasswordLength:128,requireEmailVerification:mailReady(env),revokeSessionsOnPasswordReset:true,sendResetPassword:({user,url})=>send(env,user.email,url,'Reset your password')},
 emailVerification:{sendOnSignUp:mailReady(env),sendOnSignIn:false,autoSignInAfterVerification:false,sendVerificationEmail:({user,url})=>send(env,user.email,url,'Verify your email')},
 databaseHooks:{
 user:{create:{before:async user=>({data:{...user,image:null,termsVersion:policyVersion,privacyVersion:policyVersion,termsAt:Date.now(),privacyAt:Date.now()}})}},
 account:{create:{after:async a=>{
 if(photo&&/^https:\/\/(?:[a-z0-9-]+\.googleusercontent\.com|cdn\.discordapp\.com)\//i.test(photo))
 await run(db,'INSERT OR REPLACE INTO providers VALUES(?,?,?)',a.userId,a.providerId,photo)
 }},delete:{after:async a=>{
 await run(db,'DELETE FROM providers WHERE uid=? AND provider=?',a.userId,a.providerId)
 await run(db,'UPDATE user SET image=NULL WHERE id=? AND image=?',a.userId,'provider:'+a.providerId)
 }}}
 }
 })
}
async function sessionFor(req,env){
 if(!authReady(env)||!req.headers.get('cookie')?.includes('aux.'))return null
 return authFor(env).api.getSession({headers:req.headers})
}
async function authRoute(req,env,url){
 check(authReady(env),'Account service unavailable.')
 const path=url.pathname.slice('/api/auth/'.length)
 const auth=authFor(env)
 if(req.method==='GET'){
 check(/^(callback\/(google|discord)|verify-email|reset-password\/[\w-]+)$/.test(path),'Unknown account action')
 return auth.handler(req)
 }
 check(req.method==='POST'&&req.headers.get('origin')===env.APP_ORIGIN&&req.headers.get('content-type')==='application/json','Invalid origin')
 const raw=await req.text();check(raw.length<5000)
 let b=JSON.parse(raw)
 const fields={
 'sign-up/email':['email','password','name','callbackURL'],'sign-in/email':['email','password'],'sign-in/social':['provider','requestSignUp','callbackURL','errorCallbackURL','disableRedirect'],
 'link-social':['provider','callbackURL','errorCallbackURL','disableRedirect'],'unlink-account':['accountId'],'sign-out':[],
 'request-password-reset':['email','redirectTo'],'reset-password':['token','newPassword'],'send-verification-email':['email','callbackURL'],'delete-user':['password']}
 check(Object.hasOwn(fields,path),'Unknown account action')
 await limit(env.DB,'auth:'+path+':'+(req.headers.get('cf-connecting-ip')||'shared'),25)
 if(b.email){check(typeof b.email==='string');b.email=b.email.trim().toLowerCase();await limit(env.DB,'email:'+path+b.email,8,300000)}
 if(path==='sign-up/email'||(path==='sign-in/social'&&b.requestSignUp===true)){
 check(b.terms===policyVersion&&b.privacy===policyVersion,'Accept the terms and acknowledge the privacy policy separately.')
 }
 if(path==='sign-up/email')check(handle(b.name)&&safeText(b.name),'Use 2–20 letters, numbers, spaces, dots, dashes or underscores.')
 if(path==='request-password-reset'||path==='send-verification-email')check(mailReady(env),'Email delivery is not configured.')
 if(path==='sign-in/social'||path==='link-social'){
 check(providers(env).includes(b.provider),'Provider unavailable')
 b.requestSignUp=b.requestSignUp===true;b.disableRedirect=true
 }
 if(['link-social','unlink-account','delete-user'].includes(path)){
 const s=await sessionFor(req,env)
 check(fresh(s),'Please sign out and sign in again to confirm your identity.')
 if(path!=='delete-user')check(s.user.emailVerified,'Verify your email before managing linked accounts.')
 if(path==='unlink-account')check(await one(env.DB,"SELECT id FROM account WHERE id=? AND userId=? AND providerId IN ('google','discord')",b.accountId,s.user.id))
 if(path==='delete-user'&&await one(env.DB,"SELECT id FROM account WHERE userId=? AND providerId='credential'",s.user.id))check(b.password,'Confirm your password.')
 }
 b.callbackURL=env.APP_ORIGIN+'/?profile=1';b.errorCallbackURL=env.APP_ORIGIN+'/?profile=1&failed=1';b.redirectTo=env.APP_ORIGIN+'/?reset=1'
 const data=Object.fromEntries(fields[path].filter(k=>b[k]!==undefined).map(k=>[k,b[k]]))
 const headers=new Headers(req.headers);headers.delete('content-length');headers.delete('x-real-ip')
 const res=await auth.handler(new Request(req.url,{method:'POST',headers,body:JSON.stringify(data)}))
 const reply=await res.json().catch(()=>({}))
 const out=json(res.ok?{ok:true,url:reply.url}:{error:reply.message||'Account action failed.'},res.status===204?200:res.status)
 for(const cookie of res.headers.getSetCookie?.()||res.headers.getAll?.('Set-Cookie')||[])out.headers.append('Set-Cookie',cookie)
 return out
}
