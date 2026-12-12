import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import './scripts/build.mjs'
const {default:app}=await import('./dist/server/index.js')
const sql=new DatabaseSync(process.env.DATABASE||'game.sqlite')
sql.exec(readFileSync('drizzle/0001.sql','utf8').replace('CREATE TABLE','CREATE TABLE IF NOT EXISTS'))
const DB={prepare(q){const s=sql.prepare(q);return {bind(...v){return {run:()=>({meta:s.run(...v)}),first:()=>s.get(...v),all:()=>({results:s.all(...v)})}}}}}
createServer(async(req,res)=>{
 try{
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>20000)throw Error()}
 let r=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined}),{...process.env,DB})
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text())
 }catch{res.writeHead(400);res.end()}
}).listen(Number(process.env.PORT||3847),process.env.HOST||'127.0.0.1',()=>console.log('http://localhost:'+(process.env.PORT||3847)))
