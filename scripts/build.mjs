import { embedFonts, fontLicense } from './fonts.mjs'
import { embed19 } from './embed19.mjs'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const absWorkingDir=fileURLToPath(new URL('../',import.meta.url))
process.chdir(absWorkingDir)
const test=process.argv.includes('--test')
const wordmark=read('src/aegis.svg','utf8').trim()
mkdirSync(test?'test':'dist/assets',{recursive:true})
const logoHref=test
  ? 'data:image/png;base64,'+read('src/textures/mr-nobody-logo.png').toString('base64')
  : './assets/mr-nobody-logo.png'
if(!test)copyFileSync('src/textures/mr-nobody-logo.png','dist/assets/mr-nobody-logo.png')
const favicon='<link rel="icon" type="image/png" href="'+logoHref+'"><link rel="shortcut icon" type="image/png" href="'+logoHref+'"><link rel="apple-touch-icon" href="'+logoHref+'">'
const template=path=>read(path,'utf8').replace('<!--WORDMARK-->',()=>wordmark).replaceAll('MR_NOBODY_LOGO',()=>logoHref).replace('</head>',()=>favicon+'</head>')
const motors=await build({absWorkingDir,entryPoints:['src/audio24/warm32.js'],bundle:true,format:'iife',platform:'browser',target:'es2022',write:false,minify:true})
// Release build (Vercel): emit .glb models as separate binary files under dist/assets/ so AEGIS.html
// is dramatically smaller, downloads & parses 3x-5x faster on Vercel Free Plan, and caches GLBs on CDN!
// Test build (--test): keep dataurl so local file:// diagnostics work without a server.
const js=await build({
  absWorkingDir,
  entryPoints:['src/main.js'],
  bundle:true,
  loader:{'.glb':test?'dataurl':'file'},
  ...(test?{}:{outdir:'dist/assets',assetNames:'[name]-[hash]',publicPath:'./assets/'}),
  format:'iife',
  platform:'browser',
  target:'es2022',
  legalComments:'inline',
  write:false,
  minify:!test,
  sourcemap:false,
  define:{...embed19(undefined,true),MOTOR_WORKER:JSON.stringify(motors.outputFiles[0].text),DEBUG:JSON.stringify(test)}
})
let mainJs=''
for(const out of js.outputFiles){
  if(out.path.endsWith('.js')||out.path==='<stdout>')mainJs=out.text
  else writeFileSync(out.path,out.contents)
}
const asset=name=>'data:image/jpeg;base64,'+read('src/textures/'+name+'.jpg').toString('base64')
const styles=embedFonts(['src/style.css','src/sl/controls.css','src/cockpit.css','src/settings32.css','src/invasion33.css','src/update33.css','src/touch33.css','src/missions37.css'].map(path=>read(path,'utf8')).join('\n'))
const html=template('src/index.html').replace('/*STYLE*/',()=>styles).replace('//!GAME',()=>mainJs.replace(/<\/script/gi,'<\\/script')).replace('SKY_TEXTURE',()=>asset('clouds')).replace('ASPHALT_TEXTURES',()=>JSON.stringify(['Diffuse','nor_gl','Rough'].map(n=>asset('asphalt-'+n))))
const name=test?'test/diagnostics.html':'dist/AEGIS.html'
const license=read('LICENSE','utf8')+'\n'+'three\n'+read('node_modules/three/LICENSE','utf8').replaceAll('--','—')+'\n'+['oxanium','barlow-condensed'].map(n=>'@fontsource/'+n+'\n'+fontLicense(n)).join('\n')
writeFileSync(name,html+'\n<!-- AEGIS Credits\n'+license+'\nSL UI Library\n'+read('src/sl/LICENSE','utf8').replaceAll('--','—')+'\n'+read('src/audio24/CREDITS.md','utf8').replaceAll('--','—')+'\n-->\n')
console.log(name,Math.round(html.length/1024),'KiB')
if(!test){
 const lab=await build({absWorkingDir,entryPoints:['src/lab.js'],bundle:true,loader:{'.glb':'dataurl'},format:'iife',platform:'browser',target:'es2022',legalComments:'inline',write:false,minify:true,sourcemap:false,define:embed19(['titan','wardrobe','rig23'],true)})
 const page=template('src/lab.html').replace('/*STYLE*/',()=>embedFonts(read('src/lab.css','utf8'))).replace('//!LAB',()=>lab.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')).replace('SKY_TEXTURE',()=>asset('clouds'))
 writeFileSync('dist/Motion Lab.html',page+'\n<!--\n'+license+'\n-->\n')
}
