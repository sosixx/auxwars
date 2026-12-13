import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
export function database(path=':memory:'){
 const sql=new DatabaseSync(path)
 sql.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)')
 for(const file of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort()){
 if(sql.prepare('SELECT name FROM migrations WHERE name=?').get(file))continue
 sql.exec('BEGIN')
 sql.exec(readFileSync('drizzle/'+file,'utf8').replace(/^CREATE TABLE rooms/,'CREATE TABLE IF NOT EXISTS rooms'))
 sql.prepare('INSERT INTO migrations VALUES(?)').run(file)
 sql.exec('COMMIT')
 }
 return {close:()=>sql.close(),exec:q=>sql.exec(q),batch:async list=>{
 sql.exec('BEGIN')
 try{let out=list.map(stmt=>stmt.all());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}
 },prepare(q){
 const s=sql.prepare(q)
 function bind(...v){
 return {bind,run:()=>({meta:s.run(...v)}),first:()=>s.get(...v),all:()=>{
 const results=s.all(...v)
 const meta=sql.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get()
 return {results,meta}
 }}
 }
 return bind()
 }}
}
