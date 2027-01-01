import { embedFonts, fontLicense } from './fonts.mjs'
import { embed19 } from './embed19.mjs'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { basename } from 'node:path'
const absWorkingDir=fileURLToPath(new URL('../',import.meta.url))
process.chdir(absWorkingDir)
const test=process.argv.includes('--test')
const wordmark=read('src/aegis.svg','utf8').trim()
mkdirSync(test?'test':'dist/assets',{recursive:true})
const logoHref=test
  ? 'data:image/png;base64,'+read('src/textures/mr-nobody-logo.png').toString('base64')
  : './assets/mr-nobody-logo.png'
if(!test){
  copyFileSync('src/textures/mr-nobody-logo.png','dist/assets/mr-nobody-logo.png')
  mkdirSync('dist/assets/basis',{recursive:true})
  copyFileSync('node_modules/three/examples/jsm/libs/basis/basis_transcoder.js','dist/assets/basis/basis_transcoder.js')
  copyFileSync('node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm','dist/assets/basis/basis_transcoder.wasm')
}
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
  define:{...embed19(undefined,true),'import.meta.url':'globalThis.location.href',MOTOR_WORKER:JSON.stringify(motors.outputFiles[0].text),DEBUG:JSON.stringify(test)}
})
let mainJs=''
const emittedAssets=['./assets/mr-nobody-logo.png']
for(const out of js.outputFiles){
  if(out.path.endsWith('.js')||out.path==='<stdout>')mainJs=out.text
  else{
    writeFileSync(out.path,out.contents)
    if(!test)emittedAssets.push('./assets/'+basename(out.path))
  }
}
const asset=name=>'data:image/jpeg;base64,'+read('src/textures/'+name+'.jpg').toString('base64')
const styles=embedFonts(['src/style.css','src/sl/controls.css','src/cockpit.css','src/settings32.css','src/invasion33.css','src/update33.css','src/touch33.css','src/missions37.css'].map(path=>read(path,'utf8')).join('\n'))
const html=template('src/index.html').replace('/*STYLE*/',()=>styles).replace('//!GAME',()=>mainJs.replace(/<\/script/gi,'<\\/script')).replace('SKY_TEXTURE',()=>asset('clouds')).replace('ASPHALT_TEXTURES',()=>JSON.stringify(['Diffuse','nor_gl','Rough'].map(n=>asset('asphalt-'+n))))
const name=test?'test/diagnostics.html':'api/_game.html'
const license=read('LICENSE','utf8')+'\n'+'three\n'+read('node_modules/three/LICENSE','utf8').replaceAll('--','—')+'\n'+['oxanium','barlow-condensed'].map(n=>'@fontsource/'+n+'\n'+fontLicense(n)).join('\n')
const finalHtml=html+'\n<!-- AEGIS Credits\n'+license+'\nSL UI Library\n'+read('src/sl/LICENSE','utf8').replaceAll('--','—')+'\n'+read('src/audio24/CREDITS.md','utf8').replaceAll('--','—')+'\n-->\n'
writeFileSync(name,finalHtml)
console.log(name,Math.round(html.length/1024),'KiB')
if(!test){
 const gateSrc=read('src/gate.html','utf8')
 writeFileSync('api/_gate.html',gateSrc)
 rmSync('dist/index.html',{force:true})
 rmSync('dist/AEGIS.html',{force:true})
 const buildVersion=createHash('sha256').update(finalHtml).update(emittedAssets.join('|')).digest('hex').slice(0,10)
 const pwaManifest={
   name:'MR NOBODY — Iron Man 3D',
   short_name:'MR NOBODY',
   description:'Offline-ready 3D Iron Man open-city flight, combat, hangar & campaign game.',
   start_url:'./',
   scope:'./',
   display:'standalone',
   orientation:'any',
   background_color:'#060b14',
   theme_color:'#060b14',
   categories:['games','action'],
   icons:[
     {src:'./assets/mr-nobody-logo.png',sizes:'192x192',type:'image/png',purpose:'any'},
     {src:'./assets/mr-nobody-logo.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}
   ]
 }
 writeFileSync('dist/manifest.webmanifest',JSON.stringify(pwaManifest,null,2))
 const offlineFiles=['./manifest.webmanifest',...emittedAssets]
 writeFileSync('dist/offline-manifest.json',JSON.stringify({version:buildVersion,files:offlineFiles},null,2))
 const swSource=`// MR NOBODY Versioned Offline Service Worker (${buildVersion})
const VERSION = ${JSON.stringify(buildVersion)};
const CACHE_NAME = 'mr-nobody-offline-' + VERSION;
const CORE_SHELL = ['./manifest.webmanifest', './offline-manifest.json', './assets/mr-nobody-logo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mr-nobody-offline-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests must ALWAYS go to the server OTP gate (never serve cached HTML offline)
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req));
    return;
  }

  // Hashed static assets (/assets/*.glb, *.png): cache-first for instant offline loading
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
            return res;
          });
        })
      )
    );
    return;
  }

  // Manifest / other same-origin static files: stale-while-revalidate with offline cache fallback
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => cache.match(req))
    )
  );
});
`
 writeFileSync('dist/sw.js',swSource)
 console.log('dist/sw.js + manifest.webmanifest + offline-manifest.json',buildVersion,'(' + offlineFiles.length + ' files)')
 const lab=await build({absWorkingDir,entryPoints:['src/lab.js'],bundle:true,loader:{'.glb':'dataurl'},format:'iife',platform:'browser',target:'es2022',legalComments:'inline',write:false,minify:true,sourcemap:false,define:embed19(['titan','wardrobe','rig23'],true)})
 const page=template('src/lab.html').replace('/*STYLE*/',()=>embedFonts(read('src/lab.css','utf8'))).replace('//!LAB',()=>lab.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')).replace('SKY_TEXTURE',()=>asset('clouds'))
 writeFileSync('dist/Motion Lab.html',page+'\n<!--\n'+license+'\n-->\n')
}
