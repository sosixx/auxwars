import {mark,art,css} from './print.mjs'
import {readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs'
import {build} from 'esbuild'
const src=file=>readFileSync('worker/'+file,'utf8')
const genres=src('genres.js')
// Never ship the draw pools to browsers.
const {poolNames,defaults,quickChat,policyVersion}=new Function(genres+';return {poolNames,defaults,quickChat,policyVersion}')()
const shared='const {poolNames,defaults,quickChat,policyVersion}='+JSON.stringify({poolNames,defaults,quickChat,policyVersion})
const client=[shared,src('legal.js'),src('client.js'),src('voice.js'),src('profile.js'),src('media.js'),src('game.js')].join('\n')
new Function(client)
const page=src('page.html').replace('__ART__',()=>art).replace('__MARK__',()=>mark).replace('__STYLE__',()=>css+src('account.css')).replace('__SCRIPT__',()=>client)
mkdirSync('dist/server',{recursive:true})
cpSync('.openai/hosting.json','dist/.openai/hosting.json')
cpSync('drizzle','dist/drizzle',{recursive:true})
const source=[genres,src('auth.js'),src('community.js'),src('server.js'),'const page='+JSON.stringify(page),'const share='+JSON.stringify(readFileSync('worker/share.png').toString('base64'))].join('\n')
await build({stdin:{contents:source,resolveDir:process.cwd()},format:'esm',bundle:true,platform:'browser',external:['node:*'],conditions:['worker'],minify:true,define:{'process.env.NODE_ENV':'"production"'},outfile:'dist/server/index.js'})
