import {createServer} from 'node:http'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
import {database} from './scripts/db.mjs'
const DB=database(process.env.DATABASE||'game.sqlite')
const origin=process.env.APP_ORIGIN||'http://localhost:'+(process.env.PORT||3847)
createServer(async(req,res)=>{
 try{
 req.headers['cf-connecting-ip']=req.socket.remoteAddress;delete req.headers['x-real-ip'];req.setEncoding('utf8');let body=''
 for await(const chunk of req){body+=chunk;if(body.length>500000)throw Error()}
 let r=await app.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,body:body||undefined}),{...process.env,APP_ORIGIN:origin,DB})
 const head=Object.fromEntries(r.headers);head['set-cookie']=r.headers.getSetCookie();res.writeHead(r.status,head);res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(400);res.end()}
}).listen(Number(process.env.PORT||3847),process.env.HOST||'127.0.0.1',()=>console.log('http://localhost:'+(process.env.PORT||3847)))
