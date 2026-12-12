import {mark,art,css} from './print.mjs'
import {readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs'
const src=file=>readFileSync('worker/'+file,'utf8')
const genres=src('genres.js')
const page=src('page.html').replace('__ART__',()=>art).replace('__MARK__',()=>mark).replace('__STYLE__',()=>css).replace('__SCRIPT__',()=>genres+src('client.js')+'\n'+src('game.js'))
new Function(genres+src('client.js')+'\n'+src('game.js'))
mkdirSync('dist/server',{recursive:true})
cpSync('.openai/hosting.json','dist/.openai/hosting.json')
cpSync('drizzle','dist/drizzle',{recursive:true})
writeFileSync('dist/server/index.js',genres+'\n'+src('server.js')+'\nconst page='+JSON.stringify(page))
