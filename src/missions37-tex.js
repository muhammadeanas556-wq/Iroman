import * as T from 'three'
// Procedural, tileable surface textures drawn into canvases. No image assets.
// Under Node (tests) there is no document, so every lookup returns null and the
// materials fall back to flat colours.
const made=new Map()
const hash=(x,y,s)=>{let h=Math.imul(x*374761393+y*668265263+s*982451653,1274126177);h=(h^(h>>>13))>>>0;return h/4294967296}
function value(n,g,seed){
 const grid=new Float32Array(g*g),out=new Float32Array(n*n)
 for(let i=0;i<g*g;i++)grid[i]=hash(i%g,(i/g)|0,seed)
 const sm=t=>t*t*(3-2*t)
 for(let y=0;y<n;y++){
  const fy=y/n*g,y0=Math.floor(fy),ty=sm(fy-y0),y1=(y0+1)%g
  for(let x=0;x<n;x++){
   const fx=x/n*g,x0=Math.floor(fx),tx=sm(fx-x0),x1=(x0+1)%g
   const a=grid[y0*g+x0],b=grid[y0*g+x1],c=grid[y1*g+x0],d=grid[y1*g+x1]
   out[y*n+x]=(a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty
  }
 }
 return out
}
function fbm(n,seed,grids=[4,8,16,32,64]){
 const out=new Float32Array(n*n);let total=0,amp=1
 for(const g of grids){
  const f=value(n,g,seed+g);for(let i=0;i<out.length;i++)out[i]+=f[i]*amp
  total+=amp;amp*=.52
 }
 for(let i=0;i<out.length;i++)out[i]/=total
 return out
}
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,a=0,b=255)=>x<a?a:x>b?b:x
function paint(n,fn,after){
 if(typeof document==='undefined')return null
 const c=document.createElement('canvas');c.width=c.height=n
 const ctx=c.getContext('2d');if(!ctx)return null
 const img=ctx.createImageData(n,n),d=img.data
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,[r,g,b]=fn(i,x,y)
  d[i*4]=clamp(r);d[i*4+1]=clamp(g);d[i*4+2]=clamp(b);d[i*4+3]=255
 }
 ctx.putImageData(img,0,0)
 after?.(ctx,n)
 const t=new T.CanvasTexture(c)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true
 return t
}
let s0=11
const rnd=()=>((s0=(s0*16807)%2147483647)/2147483647)
function crack(ctx,n,count,alpha,width){
 ctx.lineCap='round'
 for(let k=0;k<count;k++){
  let x=rnd()*n,y=rnd()*n,a=rnd()*6.28
  ctx.strokeStyle='rgba(8,8,8,'+alpha+')';ctx.lineWidth=width*(.6+rnd()*.8)
  ctx.beginPath();ctx.moveTo(x,y)
  for(let s=0;s<26;s++){a+=(rnd()-.5)*.9;x+=Math.cos(a)*n*.018;y+=Math.sin(a)*n*.018;ctx.lineTo(((x%n)+n)%n,((y%n)+n)%n)}
  ctx.stroke()
 }
}
const recipes={
 sand(){
  const n=512,f=fbm(n,3),g=fbm(n,9,[32,64,128,256])
  return paint(n,(i,x)=>{
   const rip=Math.sin(x/n*6.2832*4+f[i]*5)*.5+.5,t=f[i]*.75+rip*.12+g[i]*.2
   return [mix(168,222,t)*(.92+g[i]*.14),mix(132,190,t)*(.92+g[i]*.14),mix(82,134,t)*(.9+g[i]*.14)]
  })
 },
 asphalt(){
  const n=512,f=fbm(n,5),g=fbm(n,21,[64,128,256])
  return paint(n,(i)=>{const v=44+f[i]*34+g[i]*20;return [v,v,v+3]},(ctx)=>{
   crack(ctx,n,18,.72,1.1)
   for(let k=0;k<90;k++){ctx.fillStyle='rgba(100,96,88,'+(.035+rnd()*.075)+')';ctx.beginPath();ctx.ellipse(rnd()*n,rnd()*n,3+rnd()*15,2+rnd()*7,rnd()*3,0,6.28);ctx.fill()}
  })
 },
 concrete(){
  const n=256,f=fbm(n,7),g=fbm(n,31,[64,128])
  return paint(n,(i)=>{const v=mix(112,176,f[i])+g[i]*22;return [v*1.02,v,v*.93]},(ctx)=>{
   for(let k=0;k<34;k++){const x=rnd()*n,w=2+rnd()*6;const gr=ctx.createLinearGradient(0,0,0,n);gr.addColorStop(0,'rgba(30,26,20,0)');gr.addColorStop(.3,'rgba(30,26,20,'+(.05+rnd()*.1)+')');gr.addColorStop(1,'rgba(30,26,20,0)');ctx.fillStyle=gr;ctx.fillRect(x,0,w,n)}
   crack(ctx,n,4,.5,1)
  })
 },
 rust(){
  const n=256,f=fbm(n,13),r=fbm(n,17,[8,16,32,64])
  return paint(n,(i)=>{
   const steel=58+f[i]*40,k=Math.max(0,Math.min(1,(r[i]-.46)*4.2))
   return [mix(steel,152,k*.85),mix(steel+4,76,k*.85),mix(steel+3,32,k*.85)]
  },(ctx)=>{
   ctx.lineWidth=.8
   for(let k=0;k<70;k++){ctx.strokeStyle='rgba(180,176,168,'+(.1+rnd()*.15)+')';ctx.beginPath();const x=rnd()*n,y=rnd()*n;ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.5)*40,y+(rnd()-.5)*40);ctx.stroke()}
  })
 },
 flesh(){
  const n=256,f=fbm(n,19),v=fbm(n,23,[6,12,24])
  return paint(n,(i)=>{
   const ridge=1-Math.abs(v[i]*2-1),vein=Math.pow(ridge,14),m=f[i]
   const r=mix(70,142,m)*(1-vein*.55),g=mix(34,70,m)*(1-vein*.35),b=mix(38,76,m)+vein*34
   return [r,g,b]
  },(ctx)=>{
   for(let k=0;k<40;k++){ctx.fillStyle='rgba(206,174,150,'+(.04+rnd()*.06)+')';ctx.beginPath();ctx.ellipse(rnd()*n,rnd()*n,4+rnd()*10,3+rnd()*6,rnd()*3,0,6.28);ctx.fill()}
  })
 },
 plate(){
  const n=256,f=fbm(n,29),g=fbm(n,37,[32,64,128])
  return paint(n,(i)=>{const v=26+f[i]*26+g[i]*14;return [v,v*.98,v*.95]},(ctx)=>{
   ctx.lineWidth=.9
   for(let k=0;k<90;k++){ctx.strokeStyle='rgba(150,146,138,'+(.08+rnd()*.18)+')';ctx.beginPath();const x=rnd()*n,y=rnd()*n;ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.4)*50,y+(rnd()-.5)*12);ctx.stroke()}
  })
 }
}
export function texture(name){
 if(made.has(name))return made.get(name)
 let t=null
 try{t=recipes[name]?.()??null}catch{t=null}
 made.set(name,t);return t
}

// Triplanar mapping so large scaled boxes keep a uniform texel size. `space:'world'`
// is for static scenery; 'object' keeps the texture attached to moving vehicles.
export function triplanar(m,{scale=.2,space='world'}={}){
 if(!m.map)return m
 m.customProgramCacheKey=()=>'ms37tri'+space
 m.onBeforeCompile=sh=>{
  sh.uniforms.uTriScale={value:scale}
  sh.vertexShader=sh.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vTP;varying vec3 vTN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n'+(space==='world'
    ?'vTP=(modelMatrix*vec4(transformed,1.0)).xyz;vTN=normalize(mat3(modelMatrix)*objectNormal);'
    :'mat3 mm=mat3(modelMatrix);vTP=transformed*vec3(length(mm[0]),length(mm[1]),length(mm[2]));vTN=objectNormal;'))
  sh.fragmentShader=sh.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 vTP;varying vec3 vTN;uniform float uTriScale;')
   .replace('#include <map_fragment>',`
    vec3 bw=pow(abs(normalize(vTN)),vec3(4.0));bw/=bw.x+bw.y+bw.z;
    vec4 tx=texture2D(map,vTP.zy*uTriScale)*bw.x+texture2D(map,vTP.xz*uTriScale)*bw.y+texture2D(map,vTP.xy*uTriScale)*bw.z;
    diffuseColor*=tx;`)
 }
 m.needsUpdate=true
 return m
}

// Adds a coloured fresnel rim so silhouettes stay readable against bright sand.
export function rimLight(m,color=[.9,.28,.16],power=2.6,strength=.7){
 m.customProgramCacheKey=()=>'ms37rim'
 m.onBeforeCompile=sh=>{
  sh.uniforms.uRimColor={value:new T.Color(color[0],color[1],color[2])}
  sh.uniforms.uRimK={value:strength};sh.uniforms.uRimP={value:power}
  sh.fragmentShader=sh.fragmentShader
   .replace('#include <common>','#include <common>\nuniform vec3 uRimColor;uniform float uRimK;uniform float uRimP;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=uRimColor*uRimK*pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),uRimP);')
 }
 return m
}
