import * as T from 'three'
import {texture,triplanar,rimLight} from './missions37-tex.js'
import {plain,hasModel} from './missions37-assets.js'
import {createInvasionRelay} from './portal33.js'
export {createInvasionRelay as createInvasionRelayRef}
// Reusable building blocks for mission worlds. Everything is generated from
// primitives, so missions add no asset files. Units are plain objects that the
// mission world (missions37.js) updates, damages and ray-tests.
const V=T.Vector3
const {PI,sin,cos,atan2,hypot,min,max,abs,sqrt,random}=Math
const clamp=(x,a,b)=>max(a,min(x,b))
const wrap=a=>atan2(sin(a),cos(a))
const turn=(a,b,rate)=>a+clamp(wrap(b-a),-rate,rate)
const rnd=(a,b)=>a+(b-a)*random()

const unitBox=new T.BoxGeometry(1,1,1),unitCyl=new T.CylinderGeometry(1,1,1,14),unitSphere=new T.SphereGeometry(1,12,8)
const unitCone=new T.ConeGeometry(1,1,10)
const mats=new Map()
export function mat(key,color,rough=.82,metal=.12,extra={}){
 let m=mats.get(key)
 if(!m)mats.set(key,m=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,...extra}))
 return m
}
export function triMat(key,color,name,o={}){
 let m=mats.get(key);if(m)return m
 const map=texture(name)
 m=new T.MeshStandardMaterial({color,roughness:o.rough??.9,metalness:o.metal??.05,map})
 if(map)triplanar(m,o)
 mats.set(key,m);return m
}
export const palette={
 sand:()=>mat('sand',0xb89c6a,.95,0),wall:()=>triMat('wall',0xc4b28c,'concrete',{scale:.2}),dark:()=>mat('dark',0x2b2d2f,.7,.5),
 steel:()=>mat('steel',0x59605f,.55,.65),olive:()=>triMat('olive',0xd0d6ac,'rust',{scale:.28,space:'object',rough:.75,metal:.2}),uniform:()=>mat('uniform',0x6d6a49,.9,0),
 vest:()=>mat('vest',0x3f3b2c,.85,.05),skin:()=>mat('skin',0xa9825f,.9,0),band:()=>mat('band',0xb2301c,.8,0),
 crate:()=>mat('crate',0x6a5638,.9,0),red:()=>mat('red',0xa8321f,.7,.35),stripe:()=>mat('stripe',0xe0b43a,.7,.1),
 burnt:()=>mat('burnt',0x151413,.95,.2),glass:()=>mat('glass',0x233039,.3,.6),
 hot:()=>mat('hot',0xff6a1a,.5,0,{emissive:0xff4a0a,emissiveIntensity:1.6}),
 lamp:()=>mat('lamp',0xff3a14,.5,0,{emissive:0xff2a08,emissiveIntensity:2.2}),
 tarp:()=>mat('tarp',0x7b7757,.95,0),conc:()=>triMat('conc',0xcdc8b8,'concrete',{scale:.2}),flesh:()=>fleshStatic()
}
export function part(geo,m,sx=1,sy=1,sz=1,x=0,y=0,z=0,parent){
 const mesh=new T.Mesh(geo,m);mesh.scale.set(sx,sy,sz);mesh.position.set(x,y,z)
 mesh.castShadow=true;mesh.receiveShadow=true
 parent?.add(mesh);return mesh
}
export const B=(m,w,h,d,x,y,z,parent)=>part(unitBox,m,w,h,d,x,y,z,parent)
export const C=(m,r,h,x,y,z,parent)=>part(unitCyl,m,r,h,r,x,y,z,parent)
export const S=(m,r,x,y,z,parent)=>part(unitSphere,m,r,r,r,x,y,z,parent)

function base(w,type,o){
 const g=new T.Group();g.name=type
 const u={type,team:'enemy',alive:true,hp:o.hp,maxHp:o.hp,radius:o.radius,height:o.height,shape:'cyl',
  pos:new V(),yaw:0,group:g,id:w.nextId++,flash:0,age:0,armor:null,blastMul:1,...o}
 w.root.add(g);w.units.push(u)
 return u
}
function place(u,x,z,yaw=0){
 const gy=u.w.groundAt?u.w.groundAt(x,z):u.w.floor
 u.pos.set(x,gy,z);u.vy=0;u.vx=0;u.vz=0;u.grounded=true;u.yaw=yaw;u.group.position.copy(u.pos);u.group.rotation.y=yaw
}
function attachVehicleGlb(parent,key,targetLen,yOffset=0,rotY=0){
 if(!hasModel(key))return null
 const sc=plain(key);if(!sc)return null
 const box=new T.Box3().setFromObject(sc)
 const sz=box.getSize(new T.Vector3())
 const maxXZ=Math.max(sz.x,sz.z,0.01)
 const s=targetLen/maxXZ
 sc.scale.setScalar(s)
 const box2=new T.Box3().setFromObject(sc)
 sc.position.set(-(box2.min.x+box2.max.x)*0.5,-box2.min.y+yOffset,-(box2.min.z+box2.max.z)*0.5)
 const wrap=new T.Group()
 wrap.rotation.y=rotY
 wrap.add(sc)
 parent.add(wrap)
 return wrap
}
const aimFlat=(from,to)=>atan2(to.x-from.x,to.z-from.z)
const fwd=(yaw,out=new V())=>out.set(sin(yaw),0,cos(yaw))

// ---- Static scenery -------------------------------------------------------
export function wall(w,x0,z0,x1,z1,{h=4,th=1.1,m=palette.wall(),walk=true}={}){
 const cx=(x0+x1)/2,cz=(z0+z1)/2,lx=abs(x1-x0)+th,lz=abs(z1-z0)+th
 const mesh=B(m,lx,h,lz,cx,w.floor+h/2,cz,w.root)
 w.addSolid(cx-lx/2,w.floor,cz-lz/2,cx+lx/2,w.floor+h,cz+lz/2,{walk,mesh})
 return mesh
}
export function block(w,x,z,sx,sz,h,{m=palette.wall(),roof=palette.conc(),walk=true,y=0}={}){
 const g=new T.Group();w.root.add(g)
 B(m,sx,h,sz,x,w.floor+y+h/2,z,g)
 B(roof,sx+.5,.35,sz+.5,x,w.floor+y+h+.17,z,g)
 w.addSolid(x-sx/2,w.floor+y,z-sz/2,x+sx/2,w.floor+y+h+.35,z+sz/2,{walk,mesh:g})
 return g
}
export function crate(w,x,z,{s=1.4,stack=1,yaw=0}={}){
 const g=new T.Group();g.position.set(x,w.floor,z);g.rotation.y=yaw;w.root.add(g)
 for(let i=0;i<stack;i++){
  B(palette.crate(),s,s,s,0,s/2+i*s,0,g)
  B(palette.dark(),s*1.02,.08,s*1.02,0,s/2+i*s,0,g)
 }
 const r=s*.75
 w.addSolid(x-r,w.floor,z-r,x+r,w.floor+s*stack,z+r,{walk:true,mesh:g})
 return g
}
export function sandbags(w,x,z,len,yaw=0){
 const g=new T.Group();g.position.set(x,w.floor,z);g.rotation.y=yaw;w.root.add(g)
 B(mat('bag',0xa8956a,1,0),len,.7,.9,0,.35,0,g);B(mat('bag',0xa8956a,1,0),len*.82,.45,.8,0,.92,0,g)
 const c=abs(cos(yaw)),s=abs(sin(yaw)),hx=(len*c+.9*s)/2,hz=(len*s+.9*c)/2
 w.addSolid(x-hx,w.floor,z-hz,x+hx,w.floor+1.2,z+hz,{walk:true,mesh:g})
 return g
}
export function tent(w,x,z,yaw=0){
 const g=new T.Group();g.position.set(x,w.floor,z);g.rotation.y=yaw;w.root.add(g)
 B(palette.tarp(),5,2,7,0,1,0,g)
 const roof=B(palette.tarp(),5.3,.2,7.4,0,2.35,0,g);roof.rotation.z=0
 const c=abs(cos(yaw)),s=abs(sin(yaw)),hx=(5*c+7*s)/2,hz=(5*s+7*c)/2
 w.addSolid(x-hx,w.floor,z-hz,x+hx,w.floor+2.3,z+hz,{walk:true,mesh:g})
 return g
}
export function truck(w,x,z,yaw=0){
 const g=new T.Group();g.position.set(x,w.floor,z);g.rotation.y=yaw;w.root.add(g)
 B(palette.olive(),2.6,.35,7,0,.85,0,g);B(palette.olive(),2.5,2,3.3,0,1.9,-1.6,g);B(palette.tarp(),2.5,.15,3,0,3,-1.6,g)
 B(palette.olive(),2.5,1.4,2.2,0,1.7,2.4,g);B(palette.glass(),2.3,.6,.1,0,2.2,3.5,g)
 for(const sx of [-1.1,1.1])for(const z0 of [-2.3,0,2.6])C(palette.dark(),.5,.4,sx,.5,z0,g).rotation.z=PI/2
 const c=abs(cos(yaw)),s=abs(sin(yaw)),hx=(2.8*c+7*s)/2,hz=(2.8*s+7*c)/2
 w.addSolid(x-hx,w.floor,z-hz,x+hx,w.floor+3,z+hz,{walk:true,mesh:g})
 return g
}
export function watchtower(w,x,z){
 const g=new T.Group();g.position.set(x,w.floor,z);w.root.add(g)
 for(const sx of [-1,1])for(const sz of [-1,1])C(palette.steel(),.14,7,sx*1.4,3.5,sz*1.4,g)
 B(palette.wall(),4,2.2,4,0,8,0,g);B(palette.conc(),4.6,.3,4.6,0,9.2,0,g)
 B(palette.lamp(),.3,.3,.3,1.4,8.5,2.1,g)
 w.addSolid(x-2,w.floor,z-2,x+2,w.floor+9.4,z+2,{walk:true,mesh:g})
 return g
}
export function ground(w,sx,sz,cx=0,cz=0,{color=0xc5a46a}={}){
 const m=new T.Mesh(unitBox,triMat('sand',0xe4cc9c,'sand',{scale:.11,rough:1,metal:0}))
 m.scale.set(sx,40,sz);m.position.set(cx,w.floor-20,cz);m.receiveShadow=true;w.root.add(m)
 w.addSolid(cx-sx/2,w.floor-40,cz-sz/2,cx+sx/2,w.floor,cz+sz/2,{walk:false,mesh:m,ground:true})
 return m
}
export function road(w,x0,z0,x1,z1,width=9){
 const len=hypot(x1-x0,z1-z0),m=new T.Mesh(unitBox,triMat('road',0xb4b4b8,'asphalt',{scale:.14,rough:.9,metal:.02}))
 m.scale.set(width,.05,len);m.position.set((x0+x1)/2,w.floor+.03,(z0+z1)/2)
 m.rotation.y=atan2(x1-x0,z1-z0);m.receiveShadow=true;w.root.add(m);return m
}
function rockGeo(){
 const g=new T.IcosahedronGeometry(1,2),p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const n=1+.26*Math.sin(x*3.1+y*2.3)*Math.cos(z*2.7+x*1.3)+.12*Math.sin(x*7+z*5.3)+.05*Math.sin(y*13+x*9)
  p.setXYZ(i,x*n,y*n*.9,z*n)
 }
 g.computeVertexNormals();return g
}
export function rocks(w,count,area,seed=7){
 const m=triMat('rock',0xb39d78,'sand',{scale:.28,rough:1,metal:0});let s=seed
 const next=()=>(s=(s*16807)%2147483647)/2147483647
 const inst=new T.InstancedMesh(rockGeo(),m,count),d=new T.Object3D()
 for(let i=0;i<count;i++){
  const x=area.x0+next()*(area.x1-area.x0),z=area.z0+next()*(area.z1-area.z0),k=.5+next()*2.2
  d.position.set(x,w.floor+k*.3,z);d.scale.set(k,k*.7,k*(.7+next()*.6));d.rotation.set(next(),next()*6,next())
  d.updateMatrix();inst.setMatrixAt(i,d.matrix)
 }
 inst.castShadow=inst.receiveShadow=true;w.root.add(inst);return inst
}

// ---- Fire and smoke (pooled, capped, auto-expiring, strictly grounded, zero GPU leaks) ----
const _isMobKit = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && globalThis.innerWidth < 1024))
const _blazeMatCache = new Map()
function _emberMat(size){
 const k = Math.round(size * 10)
 let m = _blazeMatCache.get(k)
 if(!m){
  m = new T.PointsMaterial({color:0xffa040,size:.24*(k/10),transparent:true,opacity:.92,blending:T.AdditiveBlending,depthWrite:false})
  _blazeMatCache.set(k, m)
 }
 return m
}
function _retireBlaze(w, fx){
 if(!fx || fx._retired) return
 fx._retired = true
 if(fx._emberGeo) fx._emberGeo.dispose()
 fx.group?.removeFromParent()
 const idx = w.effects.indexOf(fx)
 if(idx >= 0) w.effects.splice(idx, 1)
 if(w._blazes){
  const bi = w._blazes.indexOf(fx)
  if(bi >= 0) w._blazes.splice(bi, 1)
 }
}
export function blaze(w,p,{size=1,smoke=true,attach=null,offsetY=.9,duration=24}={}){
 if(!w._blazes) w._blazes = []
 const maxBlazes = _isMobKit() ? 6 : 16
 while(w._blazes.length >= maxBlazes){
  const oldest = w._blazes.shift()
  _retireBlaze(w, oldest)
 }
 const g=new T.Group();g.position.copy(p);w.root.add(g)
 const flames=[0,1,2].map(i=>{
  const f=part(unitCone,palette.hot(),.48*size,1.45*size,.48*size,(i-1)*.38*size,.65*size,(i%2-.5)*.34*size,g);f.castShadow=false;return f
 })
 const puffs=smoke?[0,1,2].map(i=>{
  const q=part(unitSphere,mat('smoke',0x25201c,1,0,{transparent:true,opacity:.48,depthWrite:false}),1,1,1,0,0,0,g)
  q.castShadow=false;q.userData.t=i/3;return q
 }):[]
 const N=_isMobKit()?12:20,ep=new Float32Array(N*3),ph=Float32Array.from({length:N},()=>random())
 const emberGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(ep,3))
 emberGeo.userData.disposable=true
 const ember=new T.Points(emberGeo,_emberMat(size))
 ember.frustumCulled=false;g.add(ember)
 let age=0
 const maxLife=attach?.boss?90:duration
 const fx={group:g,_emberGeo:emberGeo,_retired:false,update(dt,t){
  age+=dt
  if(age>=maxLife){_retireBlaze(w,fx);return}
  // Keep fire physically anchored to the destroyed hull or crater ground (never floating in mid-air!)
  if(attach?.pos){
   g.position.set(attach.pos.x,attach.pos.y+offsetY,attach.pos.z)
  }else if(w.groundAt){
   const gy=w.groundAt(g.position.x,g.position.z)
   if(g.position.y>gy+offsetY+.1)g.position.y=max(gy+offsetY,g.position.y-18*dt)
  }
  const fade=age>maxLife-3?max(0,(maxLife-age)/3):1
  flames.forEach((f,i)=>{f.scale.y=(1.1+.5*sin(t*11+i*2.1))*size*fade;f.scale.x=f.scale.z=(.42+.11*sin(t*13+i))*size*fade})
  for(const q of puffs){
   q.userData.t=(q.userData.t+dt*.28)%1;const k=q.userData.t
   q.position.set(sin(k*5+q.id)*.45*size*k,1.2*size+k*4.5*size,cos(k*4+q.id)*.45*size*k)
   q.scale.setScalar((.65+k*1.9)*size*fade)
  }
  for(let i=0;i<N;i++){
   ph[i]=(ph[i]+dt*(.20+(i%5)*.05))%1;const k=ph[i]
   ep[i*3]=sin(i*7.1+k*3)*.95*size*(.25+k);ep[i*3+1]=.5*size+k*6.5*size;ep[i*3+2]=cos(i*5.3+k*2)*.95*size*(.25+k)
  }
  emberGeo.attributes.position.needsUpdate=true
 }}
 w._blazes.push(fx)
 w.effects.push(fx);return fx
}

// Gravity-obeying falling debris shards (capped pool + auto-retiring updater once settled = zero CPU/VRAM leak).
export function spawnFallingDebris(w,origin,count=8,{color=0x3a3d44,scale=.55,electric=false}={}){
 const mob=_isMobKit()
 const maxRubble=mob?32:96
 const spawnCount=mob?min(count,4):min(count,10)
 const debrisMat=mat(electric?'elecDebris':'burntDebris',color,.82,.42)
 const pieces=[]
 for(let i=0;i<spawnCount;i++){
  const s=scale*(.6+random()*.8)
  let m
  if(w.rubble.length>=maxRubble){
   // Recycle oldest settled rubble mesh instead of allocating new scene objects!
   m=w.rubble.shift()
   m.material=debrisMat
   m.visible=true
  }else{
   m=new T.Mesh(unitBox,debrisMat)
   w.root.add(m)
  }
  m.scale.set(s*(.8+random()*.7),s*(.45+random()*.6),s*(.8+random()*.7))
  m.position.set(origin.x+rnd(-1.4,1.4),origin.y+rnd(.6,2.2),origin.z+rnd(-1.4,1.4))
  m.rotation.set(random()*6,random()*6,random()*6)
  w.rubble.push(m)
  const ang=random()*PI*2,spd=rnd(3.5,11)
  pieces.push({mesh:m,vx:cos(ang)*spd,vy:rnd(4,10),vz:sin(ang)*spd,rx:rnd(-5,5),ry:rnd(-5,5),rz:rnd(-5,5),halfH:s*.35,settled:false})
 }
 let elapsed=0
 const fx={update(dt){
  elapsed+=dt
  let activeCount=0
  for(const c of pieces){
   if(!c.mesh.parent)continue
   const gy=(w.groundAt?w.groundAt(c.mesh.position.x,c.mesh.position.z):w.floor)+c.halfH
   if(c.settled&&c.mesh.position.y<=gy+.08)continue
   activeCount++
   c.settled=false
   c.vy=max(-46,c.vy-28*dt)
   c.mesh.position.x+=c.vx*dt;c.mesh.position.y+=c.vy*dt;c.mesh.position.z+=c.vz*dt
   c.mesh.rotation.x+=c.rx*dt;c.mesh.rotation.y+=c.ry*dt;c.mesh.rotation.z+=c.rz*dt
   if(c.mesh.position.y<=gy){
    c.mesh.position.y=gy
    if(abs(c.vy)<2.2){c.vy=c.vx=c.vz=0;c.settled=true}
    else{c.vy*=-.28;c.vx*=.55;c.vz*=.55}
   }
  }
  // Auto-retire updater once all shards have settled or 6s elapsed so settled rubble costs 0 CPU!
  if(activeCount===0||elapsed>6){
   const idx=w.effects.indexOf(fx)
   if(idx>=0)w.effects.splice(idx,1)
  }
 }}
 w.effects.push(fx)
}

// ---- Soldiers -----------------------------------------------------------------
const ROLES={
 rifle:{hp:46,speed:4.4,burst:3,gap:.2,rest:[1.0,1.8],dmg:5,spread:.045,near:9,far:22,sight:52},
 heavy:{hp:120,speed:3.1,burst:6,gap:.13,rest:[1.8,2.6],dmg:5,spread:.07,near:7,far:16,sight:44,scale:1.18}
}

const capCache=new Map(),shardGeo=new T.DodecahedronGeometry(1,0),ribGeo=new T.TorusGeometry(1,.14,6,14,Math.PI)
const capGeo=(r,len)=>{const k=r+'|'+len;let g=capCache.get(k);if(!g)capCache.set(k,g=new T.CapsuleGeometry(r,len,4,10));return g}
function limb(parent,m,r,len,x,y,z,rx=0,rz=0){const q=new T.Mesh(capGeo(r,len),m);q.position.set(x,y,z);q.rotation.set(rx,0,rz);q.castShadow=true;parent?.add(q);return q}
function cone(parent,m,r,h,x,y,z,rx=0,rz=0){const q=new T.Mesh(unitCone,m);q.scale.set(r,h,r);q.position.set(x,y,z);q.rotation.set(rx,0,rz);q.castShadow=true;parent?.add(q);return q}
function shard(parent,m,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0){const q=new T.Mesh(shardGeo,m);q.scale.set(sx,sy,sz);q.position.set(x,y,z);q.rotation.set(rx,ry,rz);q.castShadow=true;parent?.add(q);return q}
function orb(parent,m,r,x,y,z,sx=1,sy=1,sz=1){const q=new T.Mesh(unitSphere,m);q.scale.set(r*sx,r*sy,r*sz);q.position.set(x,y,z);parent?.add(q);return q}
let boneM=null,eyeM=null,glowM=null,fleshS=null
const boneMat=()=>boneM??=new T.MeshStandardMaterial({color:0xd6cdb4,roughness:.45,metalness:.1})
const eyeMat=()=>eyeM??=new T.MeshBasicMaterial({color:0xff2a14,toneMapped:false})
const glowMat=()=>glowM??=new T.MeshBasicMaterial({color:0xffa23a,toneMapped:false})
function fleshStatic(){
 if(!fleshS){fleshS=new T.MeshStandardMaterial({color:0xcaa8a0,roughness:.6,metalness:.05,map:texture('flesh')});rimLight(fleshS,[.9,.3,.2],2.4,.5)}
 return fleshS
}
function creatureMats(){
 const flesh=new T.MeshStandardMaterial({color:0xd2b2aa,roughness:.6,metalness:.05,map:texture('flesh'),emissive:0xff7a3a,emissiveIntensity:0})
 const plate=new T.MeshStandardMaterial({color:0xbab6ae,roughness:.5,metalness:.7,map:texture('plate'),emissive:0xff7a3a,emissiveIntensity:0})
 rimLight(flesh,[.95,.3,.2],2.3,.8);rimLight(plate,[.55,.65,.9],2.8,.6)
 return {flesh,plate,core:new T.MeshStandardMaterial({color:0x300808,emissive:0xff4a18,emissiveIntensity:1.6,roughness:.4})}
}
// Bio-mechanical horrors. The rifle role is a hunched clawed stalker that spits
// bolts from a bone cannon; the heavy role is a hulking armored brute.
function soldierModel(role,u){
 const heavy=role==='heavy',m=creatureMats();u.mats=m
 const {flesh,plate}=m,bone=boneMat(),eyes=[]
 const g=new T.Group(),body=new T.Group();body.scale.setScalar(heavy?1.18:1);g.add(body)
 const hw=heavy?.2:.14
 const legs=[-1,1].map(s=>{
  const l=new T.Group();l.position.set(s*hw,.88,0);body.add(l)
  limb(l,flesh,heavy?.12:.085,.4,0,-.2,.07,.45)
  const kn=new T.Group();kn.position.set(0,-.38,.15);l.add(kn)
  limb(kn,flesh,heavy?.095:.065,.44,0,-.22,-.06,-.5)
  shard(kn,plate,heavy?.1:.07,.12,.05,0,-.02,.07,.2)
  for(const cx of [-1,0,1])cone(kn,bone,.024,.2,cx*.04,-.44,.12,Math.PI/2+.45)
  return l
 })
 const upper=new T.Group();upper.position.set(0,.88,0);upper.rotation.x=heavy?.18:.34;body.add(upper)
 const tw=heavy?.27:.17
 limb(upper,flesh,tw,heavy?.4:.46,0,.34,0)
 for(let i=0;i<4;i++){const r=new T.Mesh(ribGeo,bone);r.rotation.x=Math.PI/2;r.scale.set(tw*1.04,tw*1.04,tw*.95);r.position.set(0,.2+i*.1,.0);upper.add(r)}
 for(let i=0;i<5;i++)cone(upper,bone,heavy?.055:.035,(heavy?.3:.18)*(1-i*.1),0,.12+i*.12,-tw*.95,-1.1)
 const sx=heavy?.4:.27
 for(const s of [-1,1]){
  orb(upper,flesh,heavy?.2:.11,s*sx,.62,0)
  shard(upper,plate,heavy?.22:.12,heavy?.12:.06,heavy?.2:.1,s*sx*1.02,.74,-.02,0,0,s*.35)
 }
 if(heavy)shard(upper,plate,.26,.3,.1,0,.4,tw*.85,.1)
 shard(upper,plate,heavy?.2:.12,heavy?.26:.16,.05,0,.38,-tw*.8,-.15)
 limb(upper,flesh,.07,.16,0,.74,.05,.4)
 const head=new T.Group();head.position.set(0,.86,.11);upper.add(head)
 orb(head,flesh,.1,0,0,.03,1,.95,1.6)
 for(let k=-2;k<=2;k++)cone(head,bone,.013,.055,k*.026,-.075,.13,Math.PI)
 for(const s of [-1,1]){const e=orb(head,eyeMat(),.024,s*.055,.02,.14);eyes.push(e)}
 if(heavy)for(const s of [-1,1])cone(head,bone,.04,.28,s*.08,.1,-.01,-.5,s*-.5)
 const arms=[-1,1].map(s=>{
  const a=new T.Group();a.position.set(s*(heavy?.37:.27),.62,0);upper.add(a)
  limb(a,flesh,heavy?.08:.05,.3,0,-.17,0)
  const el=new T.Group();el.position.set(0,-.34,0);a.add(el);a.userData.el=el
  limb(el,flesh,heavy?.075:.045,.32,0,-.18,.02,-.1)
  if(s<0){cone(el,bone,heavy?.04:.03,heavy?1:.82,0,-.66,.07,Math.PI+.1);shard(el,plate,.06,.1,.05,0,-.1,.05)}
  else for(const cx of [-1,0,1])cone(el,bone,.018,.16,cx*.035,-.46,.03,Math.PI+.2)
  return a
 })
 // Bone cannon grown from the right forearm: points where the arm points.
 const rifle=new T.Group();rifle.position.set(0,-.3,.04);arms[1].userData.el.add(rifle)
 limb(rifle,plate,heavy?.09:.05,heavy?.36:.28,0,-.2,.02)
 orb(rifle,glowMat(),heavy?.06:.035,0,-(heavy?.46:.38),.02)
 orb(rifle,flesh,.07,.05,-.12,.04,1,1.2,1)
 if(heavy)for(let i=0;i<3;i++){const c=new T.Mesh(new T.TorusGeometry(.1,.025,6,12),glowMat());c.rotation.x=Math.PI/2;c.position.set(0,-.12-i*.1,.02);rifle.add(c)}
 const core=orb(upper,m.core,heavy?.07:.05,0,.46,tw*.92)
 return {group:g,body,upper,legs,arms,rifle,eyes,core,head}
}
const _botPool=['m14Hunter','m14Wolf','m14Spider','m14Mech','ironvex','protector','demon','cyclops','gargoyle','brute']
const _botBox=new T.Box3(),_botSz=new V(),_botC=new V()
function buildRealBotModel(role,id){
 const avail=_botPool.filter(k=>hasModel(k))
 if(!avail.length)return null
 const key=role==='heavy'
  ?(avail.find(k=>k==='m14Mech'||k==='m14Spider'||k==='cyclops'||k==='brute')||avail[id%avail.length])
  :avail[id%avail.length]
 const sc=plain(key)
 if(!sc)return null
 const targetH=role==='heavy'?14.5:10.5
 _botBox.setFromObject(sc);_botBox.getSize(_botSz)
 const kScale=clamp(targetH/max(0.25,_botSz.y),0.5,24)
 sc.scale.setScalar(kScale)
 sc.updateMatrixWorld(true)
 _botBox.setFromObject(sc);_botBox.getSize(_botSz);_botBox.getCenter(_botC)
 sc.position.set(-_botC.x,-_botBox.min.y,-_botC.z)
 const flashMats=[]
 sc.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=false;o.receiveShadow=true;o.frustumCulled=true
  o.userData.sharedTemplateGeo=true
  if(o.material){
   o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()
   o.userData.clonedMats=true
   for(const m of [].concat(o.material)){
    if(!m)continue
    if('emissive' in m){m.emissive=new T.Color(0xff7a3a);m.emissiveIntensity=0;flashMats.push(m)}
   }
  }
 })
 const g=new T.Group();g.add(sc)
 return {group:g,body:sc,upper:sc,legs:[],arms:[],rifle:null,eyes:[],core:null,head:sc,realGlb:true,flashMats,height:_botSz.y,radius:clamp(max(_botSz.x,_botSz.z)*.38,1.3,3.2)}
}
function animateCreature(u,w,dt){
 const f=u.flash=max(0,u.flash-dt*6)
 if(u.model?.realGlb){
  for(const m of u.model.flashMats)m.emissiveIntensity=f*1.3
  const bob=u.state==='engage'||u.state==='alert'?Math.abs(sin(w.time*7+u.id))*.18:0
  u.model.body.position.y=bob
  return
 }
 const m=u.model
 u.mats.flesh.emissiveIntensity=f*1.4;u.mats.plate.emissiveIntensity=f*1.1
 u.mats.core.emissiveIntensity=1.3+.9*sin(w.time*5+u.id)+f*3
 m.upper.scale.y=1+.018*sin(w.time*2.2+u.id)
}
export function soldier(w,x,z,o={}){
 const role=o.role||'rifle',R=ROLES[role],sc=(R.scale||1)*3.6
 const realModel=buildRealBotModel(role,w.nextId||0)
 const u=base(w,'soldier',{w,hp:R.hp,radius:realModel?realModel.radius:.45*sc,height:realModel?realModel.height:1.9*sc,role,R})
 const model=realModel||soldierModel(role,u)
 if(!realModel)model.group.scale.setScalar(3.6)
 u.model=model;u.group.add(model.group)
 place(u,x,z,o.yaw||0)
 Object.assign(u,{state:'idle',route:o.route||null,leg:o.route?1:0,wait:rnd(0,2),seen:0,look:rnd(0,.3),
  burst:0,fireT:0,rest:rnd(.4,1.2),last:new V(),strafe:rnd(0,1)<.5?-1:1,strafeT:rnd(1,2.5),walk:0,stuck:0,fall:0,raise:0,hold:o.hold||false,
  aggro:0,sleepy:o.sleepy??1})
 u.onHit=info=>{if(u.state==='idle'||u.state==='alert')wake(u,w,true);u.stagger=info?.heavy?.28:.12}
 u.update=dt=>soldierAI(u,w,dt)
 return u
}
function wake(u,w,hit=false){
 if(u.state==='engage'||!u.alive)return
 u.state=hit?'engage':'alert';u.last.copy(w.player);u.aggro=0;u.alertT=7
 if(hit)w.noise(u.pos,26,u)
}
function soldierAI(u,w,dt){
 const m=u.model,R=u.R
 if(!u.alive){
  u.fall=min(1,u.fall+dt*2.2)
  m.group.rotation.x=-1.45*u.fall;m.group.position.y=.18*u.fall
  u.deadAge+=dt
  if(!u.eyesOff){
   u.eyesOff=true
   if(u.mats){u.mats.core.emissiveIntensity=0;u.mats.flesh.emissiveIntensity=0;u.mats.plate.emissiveIntensity=0}
   if(m.flashMats)for(const fm of m.flashMats)fm.emissiveIntensity=0
   for(const e of m.eyes)e.visible=false
  }
  if(u.deadAge>11)u.group.visible=false
  return
 }
 u.age+=dt
 animateCreature(u,w,dt)
 if(w.dormant)return
 const toP=new V().subVectors(w.player,u.pos);toP.y=0;const dist=toP.length()
 const face=aimFlat(u.pos,w.player)
 // Sight is rechecked a few times per second. Line of sight uses the world.
 u.look-=dt
 if(u.look<=0){
  u.look=.22+random()*.12
  const cone=u.state==='idle'?1.25:3.2
  const diff=abs(wrap(face-u.yaw))
  let can=dist<R.sight*(u.state==='idle'?1:1.4)&&diff<cone
  if(can)can=w.los(new V(u.pos.x,u.pos.y+u.height*.82,u.pos.z),w.chest())
  u.seen=can?1:0
  if(can){
   u.last.copy(w.player)
   if(u.state!=='engage'){u.aggro+=u.state==='idle'?.55:1;if(u.aggro>=1||dist<12)engage(u,w)}
  }else u.aggro=max(0,u.aggro-.12)
 }
 u.stagger=(u.stagger||0)-dt
 let want=0,heading=u.yaw,speed=0
 if(u.stagger>0){speed=0}
 else if(u.state==='idle'){
  if(u.route){
   const p=u.route[u.leg%u.route.length],dx=p[0]-u.pos.x,dz=p[1]-u.pos.z,d=hypot(dx,dz)
   if(u.wait>0)u.wait-=dt
   else if(d<.8){u.leg++;u.wait=rnd(1.2,3.4)}
   else{heading=atan2(dx,dz);speed=1.7}
  }else{
   u.wait-=dt
   if(u.wait<=0){u.wait=rnd(2.5,5);u.idleYaw=u.yaw+rnd(-1.4,1.4)}
   if(u.idleYaw!==undefined)u.yaw=turn(u.yaw,u.idleYaw,dt*1.1)
  }
 }else if(u.state==='alert'){
  u.alertT-=dt
  const dx=u.last.x-u.pos.x,dz=u.last.z-u.pos.z,d=hypot(dx,dz)
  heading=atan2(dx,dz);speed=d>2.5?R.speed:0
  if(d<=2.5)u.yaw=turn(u.yaw,u.yaw+1,dt*2.4)
  if(u.alertT<=0){u.state='idle';u.aggro=0}
 }else if(u.state==='engage'){
  heading=u.seen?face:atan2(u.last.x-u.pos.x,u.last.z-u.pos.z)
  const sd=u.seen?dist:hypot(u.last.x-u.pos.x,u.last.z-u.pos.z)
  u.strafeT-=dt
  if(u.strafeT<=0){u.strafe=-u.strafe;u.strafeT=rnd(1.2,2.8)}
  if(sd>R.far)speed=R.speed
  else if(sd<R.near){speed=-R.speed*.7}
  else{speed=R.speed*.55;heading=face+u.strafe*1.35}
  if(!u.seen&&sd<3){u.state='alert';u.alertT=6}
  u.yaw=turn(u.yaw,face,dt*5)
  // Burst fire. The rifle rises before the first shot so the player can react.
  if(u.burst>0){
   u.fireT-=dt
   if(u.fireT<=0&&u.raise>.9){
    u.burst--;u.fireT=R.gap/(w.director?.directive?.difficultyScale||1)
    u.recoil=.18
    const o=new V(u.pos.x+sin(u.yaw)*(u.radius*1.35),u.pos.y+u.height*.74,u.pos.z+cos(u.yaw)*(u.radius*1.35))
    const dir=new V().subVectors(w.chest(),o).normalize()
    const sp=R.spread+dist*.0011
    dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
    w.fireBolt(o,dir,{speed:58,dmg:R.dmg,owner:u,color:0xffb347})
    w.hooks.fx?.flash(o,0xffa850,.8,.05);w.hooks.sound?.combat('hostile')
   }
   if(u.burst<=0)u.rest=rnd(R.rest[0],R.rest[1])/(w.director?.directive?.difficultyScale||1)
  }else{
   u.rest-=dt
   if(u.rest<=0&&u.seen&&dist<R.far+14){u.burst=R.burst;u.fireT=.38;u.raise=0}
  }
 }
 u.recoil=max(0,(u.recoil||0)-dt*1.6)
 u.raise=clamp(u.raise+(u.state==='engage'&&(u.burst>0||u.rest<.45)?dt*5:-dt*4),0,1)
 if(speed&&u.state!=='engage')u.yaw=turn(u.yaw,heading,dt*(u.state==='idle'?2.2:5))
 // Smooth velocity acceleration/deceleration + unit separation steering (zero foot sliding or clumping!)
 u.curSpd=(u.curSpd||0)+(speed-(u.curSpd||0))*min(1,dt*8)
 if(abs(u.curSpd)>.08){
  const s=abs(u.curSpd),sx=sin(heading)*sign(u.curSpd),sz=cos(heading)*sign(u.curSpd)
  let sepX=0,sepZ=0
  if(dist<90){
   for(const o of w.units){
    if(o===u||!o.alive||o.team!==u.team)continue
    const dx=u.pos.x-o.pos.x,dz=u.pos.z-o.pos.z,d2=dx*dx+dz*dz,minD=u.radius+o.radius+.6
    if(d2>1e-4&&d2<minD*minD){const d=Math.sqrt(d2),p=(minD-d)/minD;sepX+=(dx/d)*p*1.6;sepZ+=(dz/d)*p*1.6}
   }
  }
  const x0=u.pos.x,z0=u.pos.z
  u.pos.x+=(sx*s+sepX)*dt;u.pos.z+=(sz*s+sepZ)*dt
  w.collide(u.pos,u.radius,u)
  const moved=hypot(u.pos.x-x0,u.pos.z-z0)
  u.walk+=moved*2.15
 }
 // Detect wedged soldiers and give them a sidestep.
 u.stuck=speed&&u.lastMove!==undefined&&u.lastMove<.0008?u.stuck+dt:0
 u.lastMove=hypot(u.pos.x-(u.px??u.pos.x),u.pos.z-(u.pz??u.pos.z));u.px=u.pos.x;u.pz=u.pos.z
 if(u.stuck>.7){u.strafe=-u.strafe;u.strafeT=1.2;u.stuck=0;if(u.route)u.leg++}
 w.applyGroundPhysics?.(u,dt)
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
 // Full Humanoid Skeletal Pose: knee bend, torso counter-twist, idle breathing, head tracking, aim & recoil!
 const moveK=clamp(abs(u.curSpd||0)/max(1,R.speed),0,1.2)
 const sw=sin(u.walk)*0.68*moveK,cw=cos(u.walk)*moveK
 const br=sin(u.age*2.6)
 m.legs[0].rotation.x=sw;m.legs[1].rotation.x=-sw
 if(m.legs[0].userData?.kn)m.legs[0].userData.kn.rotation.x=max(0,-cw*0.85)+0.06
 if(m.legs[1].userData?.kn)m.legs[1].userData.kn.rotation.x=max(0, cw*0.85)+0.06
 if(m.upper){
  m.upper.rotation.y=-sw*0.24
  m.upper.rotation.x=(moveK*0.14)-(u.stagger>0?0.32:0)+br*0.025-u.recoil*0.4
 }
 if(m.head){
  const lookDiff=clamp(wrap(face-u.yaw),-0.7,0.7)
  m.head.rotation.y+=((u.state==='engage'?lookDiff:0)-m.head.rotation.y)*min(1,dt*8)
 }
 m.arms[0].rotation.x=-.45-u.raise*.92+sw*.22-u.recoil*.5
 m.arms[1].rotation.x=-.55-u.raise*.98-sw*.22-u.recoil*.8
 if(m.arms[0].userData?.el)m.arms[0].userData.el.rotation.x=-.35-u.raise*.45
 if(m.arms[1].userData?.el)m.arms[1].userData.el.rotation.x=-.35-u.raise*.45-u.recoil*.4
 m.rifle.rotation.x=-u.raise*.12-u.recoil*.6
}
const sign=x=>x<0?-1:1
function engage(u,w){
 if(u.state==='engage')return
 u.state='engage';u.rest=rnd(.3,.9);u.burst=0
 w.noise(u.pos,24,u)
}

// ---- Explosive barrel -----------------------------------------------------------
export function barrel(w,x,z){
 const u=base(w,'barrel',{w,hp:16,radius:.6,height:1.2,explosive:true,blocks:true})
 C(palette.red(),.5,1.1,0,.55,0,u.group);C(palette.stripe(),.52,.14,0,.6,0,u.group);C(palette.dark(),.5,.06,0,1.12,0,u.group)
 place(u,x,z,rnd(0,6))
 u.onDeath=()=>{if(!(u.fuse>0))u.fuse=.06+random()*.25}
 u.update=dt=>{
  if(u.alive)return
  if(u.fuse>0){
   u.fuse-=dt;u.group.rotation.z=sin(w.time*60)*.04
   if(u.fuse<=0){
    u.fuse=-1;u.group.visible=false
    w.explode(new V(u.pos.x,u.pos.y+.6,u.pos.z),9.5,72,{source:'barrel',player:26})
    w.scorch(u.pos,3.2)
   }
  }
 }
 return u
}

// ---- Weapon depot ----------------------------------------------------------------
export function depot(w,x,z,{name='Depot',yaw=0}={}){
 const sx=11,sz=8,h=4.2
 const u=base(w,'depot',{w,hp:250,radius:6,height:h,shape:'box',name,explosive:true,blocks:true,blastMul:.25})
 place(u,x,z,0)
 B(palette.wall(),sx,h,sz,0,h/2,0,u.group);B(palette.steel(),sx+.6,.4,sz+.6,0,h+.2,0,u.group)
 B(palette.dark(),3.4,3,.2,0,1.5,sz/2+.02,u.group)
 for(let i=0;i<4;i++)B(palette.crate(),1.6,1.6,1.6,-3.8+i*2.5,.8,sz/2+1.5,u.group)
 B(palette.crate(),1.6,1.6,1.6,-2.5,2.4,sz/2+1.5,u.group)
 B(palette.red(),1.4,.9,.1,sx/2-1.4,3,sz/2+.06,u.group)
 const lamp=B(palette.lamp(),.4,.4,.4,0,h+.7,0,u.group)
 u.min=new V(x-sx/2,w.floor,z-sz/2);u.max=new V(x+sx/2,w.floor+h,z+sz/2)
 u.solid=w.addSolid(u.min.x,w.floor,u.min.z,u.max.x,u.max.y+.4,u.max.z,{walk:true})
 u.lamp=lamp
 u.update=dt=>{
  if(!u.alive){
   if(u.fuse>0){u.fuse-=dt;if(u.fuse<=0){u.fuse=-1;detonateDepot(u,w)}}
   return
  }
  const f=u.hp/u.maxHp
  u.lamp.visible=f<.99||sin(w.time*3)>0
  if(f<.45){
   if(!u.warned){u.warned=true;w.hooks.notify?.(name+' unstable  /  Get clear',2.2);u.burn=blaze(w,new V(x,w.floor+h,z),{size:1.1})}
   w.hooks.fx?.flash(new V(x+rnd(-4,4),w.floor+rnd(1,4),z+rnd(-3,3)),0xffb060,.8,.06)
  }
 }
 u.onDeath=()=>{u.fuse=.55;w.hooks.notify?.('Armory cooking off',1.4)}
 return u
}
function detonateDepot(u,w){
 u.group.visible=false
 const c=new V(u.pos.x,u.pos.y+2,u.pos.z)
 u.solid.max.y=u.pos.y+.9
 w.explode(c,20,200,{source:'depot',player:46})
 w.explode(new V(c.x+rnd(-3,3),c.y,c.z+rnd(-3,3)),13,90,{source:'depot',delay:.18,player:20})
 w.scorch(c,9)
 const rubble=B(palette.burnt(),sx(u),.8,sz(u),u.pos.x,w.floor+.4,u.pos.z,w.root);w.rubble.push(rubble)
 u.burn?.group.removeFromParent();blaze(w,new V(u.pos.x,w.floor,u.pos.z),{size:1.5})
}
const sx=u=>u.max.x-u.min.x,sz=u=>u.max.z-u.min.z

// ---- Radio tower -------------------------------------------------------------------
export function tower(w,x,z){
 const u=base(w,'tower',{w,hp:170,radius:1.5,height:24,blocks:true,blastMul:1.4,name:'Radio tower'})
 place(u,x,z,0)
 const mast=new T.Group();u.group.add(mast);u.mast=mast
 for(const a of [0,1,2,3]){
  const lx=sin(a*PI/2+.78)*1.3,lz=cos(a*PI/2+.78)*1.3
  const leg=C(palette.steel(),.09,24,lx*.55,12,lz*.55,mast);leg.rotation.set(lz*.0035*-1,0,lx*.0035)
 }
 for(let i=1;i<8;i++)B(palette.steel(),2.2-i*.18,.1,2.2-i*.18,0,i*3,0,mast)
 C(palette.steel(),.5,.2,0,24.2,0,mast);S(palette.lamp(),.28,0,24.6,0,mast)
 B(palette.dark(),2.4,1.8,.2,1.1,19,0,mast).rotation.y=.6
 place(u,x,z,0)
 w.addSolid(x-1.1,w.floor,z-1.1,x+1.1,w.floor+24,z+1.1,{walk:true,mesh:mast,owner:u})
 u.solid=w.solids[w.solids.length-1]
 u.update=dt=>{
  if(u.alive)return
  u.fall=min(1,(u.fall||0)+dt*.55)
  mast.rotation.z=-1.52*u.fall*u.fall;u.group.position.y=w.floor
  if(u.fall>=1&&!u.done){u.done=true;w.scorch(new V(x+22,w.floor,z),4);w.hooks.boom?.(new V(x+14,w.floor+.5,z),new V(0,1,0),2);w.hooks.fx?.wave(new V(x+14,w.floor,z),9)}
 }
 u.onDeath=()=>{u.solid.max.y=u.solid.min.y+.2;w.hooks.sound?.impact?.(true)}
 return u
}

// ---- Breakable gate/door -------------------------------------------------------------
export function door(w,x,z,{width=7,h=4.6,yaw=0,name='Steel door',hp=150}={}){
 const u=base(w,'door',{w,hp,radius:width/2,height:h,shape:'box',name,blastMul:1.2,blocks:true})
 place(u,x,z,0)
 const along=abs(cos(yaw))>.5?'x':'z'
 const hx=along==='x'?width/2:.6,hz=along==='x'?.6:width/2
 const slab=B(palette.steel(),hx*2,h,hz*2,0,h/2,0,u.group)
 B(palette.stripe(),hx*2+.02,.35,hz*2+.02,0,h*.55,0,u.group)
 u.min=new V(x-hx,w.floor,z-hz);u.max=new V(x+hx,w.floor+h,z+hz)
 u.solid=w.addSolid(u.min.x,w.floor,u.min.z,u.max.x,u.max.y,u.max.z,{walk:true})
 u.slab=slab
 u.onDeath=()=>{
  u.solid.max.y=u.solid.min.y-1;slab.visible=false
  w.hooks.boom?.(new V(x,w.floor+1,z),new V(0,1,0),2.4);w.hooks.fx?.flash(new V(x,w.floor+2,z),0xffb060,3,.2)
  w.hooks.sound?.impact?.(true)
  const chunk=B(palette.steel(),hx*2,.5,hz*2,x,w.floor+.25,z,w.root);chunk.rotation.z=.18;w.rubble.push(chunk)
 }
 return u
}


function growths(group,list){
 for(const [x,y,z,sx,sy,sz] of list)orb(group,fleshStatic(),1,x,y,z,sx,sy,sz)
}
function dressApc(u,body,tur){
 const bone=boneMat()
 for(const [x,z,k] of [[-.9,1.3,1],[.95,1.1,.9],[-.85,-1.7,1.1],[.9,-2,.8],[0,-2.5,1],[0,.2,.8]])cone(body,bone,.12,.8*k,x,2.35,z,(x*.1),(-x*.15))
 for(const s of [-1,1]){cone(body,bone,.13,1.2,s*1.15,.95,3.3,Math.PI/2-.55);cone(body,bone,.09,.9,s*1.55,1.4,2.2,0,s*-.7)}
 growths(body,[[-1.25,1.5,.4,.55,.35,.9],[1.25,1.4,-.6,.5,.4,.8],[0,1.15,3.1,.9,.35,.3],[1.5,.9,-2.4,.45,.5,.6],[-1.5,.9,-1.8,.5,.4,.7]])
 for(const s of [-1,1])orb(body,eyeMat(),.13,s*.7,1.5,3.15)
 orb(tur,glowMat(),.12,0,.5,.7)
}
function dressTank(u,hull,tur){
 const bone=boneMat()
 for(let i=0;i<9;i++){const a=i/9*Math.PI*2;cone(tur,bone,.13,.85+(i%3)*.25,Math.cos(a)*1.2,1.35,Math.sin(a)*1.3-.2,Math.sin(a)*.4,-Math.cos(a)*.4)}
 for(const s of [-1,1]){cone(hull,bone,.16,1.6,s*1.4,1.1,4.3,Math.PI/2-.45);cone(hull,bone,.12,1,s*2.3,1.9,2,0,s*-.6)}
 growths(hull,[[-1.6,2.2,1.4,.8,.5,1.1],[1.7,2.3,.2,.7,.5,1],[0,2.4,-3.4,1.1,.35,.8],[-1.9,1.7,-2.4,.55,.6,.9],[1.8,1.6,2.6,.5,.5,.8]])
 growths(tur,[[1.1,.6,.9,.6,.4,.7],[-1.2,.55,-.6,.7,.4,.8]])
 for(const s of [-1,1])orb(tur,eyeMat(),.16,s*.7,.6,1.82)
}
// ---- Armoured vehicle (Scout Tank / Rocket Launcher Truck GLB) -----------------------
export function apc(w,x,z,o={}){
 const isRocket=o.variant==='rocket'
 const hp=o.hp??(isRocket?75:80)
 const u=base(w,'apc',{w,hp,radius:3.2,height:3.0,blocks:true,blastMul:.85,name:o.name||(isRocket?'Rocket Launcher Truck':'Light Scout Tank'),
  route:o.route||null,leg:0,speed:0,state:o.route?'patrol':'park',alert:false,burst:0,fireT:0,rest:2,turret:0,wheels:[],isRocket})
 place(u,x,z,o.yaw||0)
 const body=new T.Group();u.group.add(body);u.body=body
 const tur=new T.Group();tur.position.set(0,2.5,0);body.add(tur);u.tur=tur
 const glbKey=isRocket?'rocketTruck':'scoutTank'
 const glb=attachVehicleGlb(body,glbKey,isRocket?8.0:6.2,0,0)
 if(!glb){
  B(palette.olive(),2.8,1.2,6.2,0,1.05,0,body);B(palette.olive(),2.5,.7,3.4,0,1.9,-.7,body)
  B(palette.dark(),2.9,.5,6.4,0,.4,0,body);B(palette.glass(),2.0,.3,.1,0,1.95,1.0,body)
  for(const s of [-1,1])for(const z0 of [-2.2,-.7,.8,2.3]){
   const wh=C(palette.dark(),.58,.4,s*1.5,.58,z0,body);wh.rotation.z=PI/2;u.wheels.push(wh)
  }
  B(palette.olive(),1.3,.55,1.4,0,.15,0,tur);C(palette.dark(),.09,1.6,0,.2,1.0,tur).rotation.x=PI/2
 }
 u.update=dt=>apcAI(u,w,dt)
 u.onHit=()=>{u.alert=true}
 u.onDeath=()=>{
  const c=new V(u.pos.x,u.pos.y+1.5,u.pos.z)
  w.explode(c,11,58,{source:'apc',player:24})
  w.scorch(u.pos,4.5)
  burnOut(u,w,body)
  spawnFallingDebris(w,c,7,{color:0x32363c,scale:.6})
  u.fire=blaze(w,new V(u.pos.x,u.pos.y+1.1,u.pos.z),{size:1.1,attach:u,offsetY:1.05})
 }
 return u
}
export function burnOut(u,w,group){
 group.traverse(o=>{if(o.isMesh)o.material=palette.burnt()})
 u.wreck=true
}
function apcAI(u,w,dt){
 if(!u.alive){
  // Destroyed tank/APC settles naturally under gravity into craters (never floats!)
  w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos)
  return
 }
 u.age+=dt
 if(w.dormant)return
 const toP=new V().subVectors(w.player,u.pos);toP.y=0;const dist=toP.length(),face=aimFlat(u.pos,w.player)
 u.seeT=(u.seeT||0)-dt
 if(u.seeT<=0){u.seeT=.3;u.sees=dist<60&&w.los(new V(u.pos.x,u.pos.y+2.5,u.pos.z),w.chest());if(u.sees&&!u.alert){u.alert=true;w.noise(u.pos,30,u)}}
 let heading=u.yaw,target=0
 if(u.alert){
  heading=face
  target=dist>26?7.5:dist<14?-3.5:0
  if(!u.sees&&dist<80)target=7.5
 }else if(u.route){
  const p=u.route[u.leg%u.route.length],dx=p[0]-u.pos.x,dz=p[1]-u.pos.z
  if(hypot(dx,dz)<3.2)u.leg++
  heading=atan2(dx,dz);target=5.2
 }
 u.speed+=clamp(target-u.speed,-dt*6,dt*4)
 u.yaw=turn(u.yaw,heading,dt*.85*(abs(u.speed)>.5?1:.2))
 const mv=u.speed*dt
 u.pos.x+=sin(u.yaw)*mv;u.pos.z+=cos(u.yaw)*mv
 if(w.collide(u.pos,u.radius*.8,u))u.speed*=.5
 w.applyGroundPhysics?.(u,dt)
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
 for(const wh of u.wheels)wh.rotation.x+=mv*1.7
 // Turret tracks the player and fires fiery shells or bursts.
 const local=wrap(face-u.yaw)
 u.tur.rotation.y=turn(u.tur.rotation.y,u.alert?local:0,dt*2.1)
 if(u.alert&&u.sees&&dist<62){
  if(u.burst>0){
   u.fireT-=dt
   if(u.fireT<=0){
    u.burst--;u.fireT=u.isRocket?.35:.14
    const a=u.yaw+u.tur.rotation.y,o=new V(u.pos.x+sin(a)*2.8,u.pos.y+2.5,u.pos.z+cos(a)*2.8)
    const dir=new V().subVectors(w.chest(),o).normalize();const sp=.04+dist*.0008
    dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
    if(u.isRocket){
     w.fireBolt(o,dir,{speed:48,dmg:0,owner:u,color:0xff5a18,shell:true,life:2.6,blast:{r:6,dmg:36,player:16}})
     w.hooks.fx?.flash(o,0xff7a24,3.4,.12)
    }else{
     w.fireBolt(o,dir,{speed:68,dmg:5,owner:u,color:0xff8828})
     w.hooks.fx?.flash(o,0xff9a3a,2.2,.08)
    }
    w.hooks.sound?.combat('hostile')
    if(u.burst<=0)u.rest=rnd(1.8,2.8)
   }
  }else{u.rest-=dt;if(u.rest<=0){u.burst=u.isRocket?2:5;u.fireT=.45}}
 }
}

// ---- Boss: Heavy Battle Tank (real 3D heavy-battle-tank.glb + fireball cannon) ------
export function tank(w,x,z,yaw=0,o={}){
 const hp=o.hp??100
 const u=base(w,'tank',{w,hp,radius:4.2,height:3.6,blocks:true,blastMul:.85,name:o.name||'Heavy Battle Tank',boss:o.boss!==false,
  phase:1,act:o.enterTo?'enter':'move',enterTo:o.enterTo||new V(x,0,z),actT:1,speed:0,shells:0,aimPoint:new V(),stun:0,tur:yaw,locked:false,dmgSince:0,wheels:[]})
 place(u,x,z,yaw)
 const hull=new T.Group();u.group.add(hull);u.hull=hull
 const tur=new T.Group();tur.position.set(0,2.5,.3);u.group.add(tur);u.turret=tur
 u.vent={material:{emissiveIntensity:.25}}
 u.barrel={position:{z:3.9}}
 u.muzzle=new T.Group();u.muzzle.position.set(0,.4,5.4);tur.add(u.muzzle)
 u.glow=S(palette.lamp().clone(),.38,0,0,0,u.muzzle);u.glow.visible=false
 const glb=attachVehicleGlb(hull,'heavyTank',8.6,0,0)
 if(!glb){
  B(palette.olive(),4.4,1.35,7.8,0,1.3,0,hull);B(palette.olive(),3.6,.5,6.2,0,2.15,-.4,hull)
  for(const s of [-1,1]){
   B(palette.dark(),1.1,1.35,8.6,s*2.55,.9,0,hull)
   for(let i=0;i<7;i++){const r=C(palette.steel(),.55,.2,s*2.55,.65,-3.4+i*1.15,hull);r.rotation.z=PI/2;u.wheels.push(r)}
  }
  u.vent=B(palette.hot(),2.8,.1,1.2,0,2.52,-2.95,hull);u.vent.material=palette.hot().clone();u.vent.material.emissiveIntensity=.25
  B(palette.olive(),3.2,1.1,3.6,0,.55,0,tur);B(palette.olive(),2.2,.5,2.2,0,1.3,-.2,tur)
  const barrel=C(palette.steel(),.2,5.2,0,.65,3.9,tur);barrel.rotation.x=PI/2;u.barrel=barrel
 }
 u.laser=new T.Mesh(unitBox,new T.MeshBasicMaterial({color:0xff2a10,transparent:true,opacity:.75,toneMapped:false,depthWrite:false}))
 u.laser.visible=false;w.root.add(u.laser)
 u.armor=(info,u)=>{
  const p=info?.point;if(!p)return u.stun>0?1.4:.85
  const dx=p.x-u.pos.x,dz=p.z-u.pos.z,l=hypot(dx,dz)||1,f=(dx*sin(u.yaw)+dz*cos(u.yaw))/l
  let k=f>.45?.7:f<-.45?1.5:1.0
  if(info.blast)k=1
  if(u.stun>0)k*=1.4
  return k
 }
 u.update=dt=>tankAI(u,w,dt)
 u.onHit=info=>{
  const fr=u.hp/u.maxHp
  if(u.phase===1&&fr<.6)tankPhase(u,w,2)
  else if(u.phase===2&&fr<.28)tankPhase(u,w,3)
 }
 u.onDeath=()=>{
  u.laser.visible=false
  const c=new V(u.pos.x,u.pos.y+2.2,u.pos.z)
  w.explode(c,13,120,{source:'tank',player:28})
  w.explode(new V(c.x+2,c.y,c.z-2),9,60,{source:'tank',delay:.3,player:12})
  w.scorch(u.pos,7)
  burnOut(u,w,u.group);u.glow.visible=false
  spawnFallingDebris(w,c,10,{color:0x2c3038,scale:.75})
  u.fire=blaze(w,new V(u.pos.x,u.pos.y+2.1,u.pos.z),{size:1.8,attach:u,offsetY:1.85})
 }
 return u
}
function tankPhase(u,w,n){
 u.phase=n;u.act='stagger';u.actT=1.3;u.locked=false
 w.hooks.notify?.(n===2?'Tank damaged  /  It is calling for backup':'Tank critical  /  Finish it',2.6)
 w.hooks.fx?.flash(new V(u.pos.x,u.pos.y+2.4,u.pos.z),0xff8a2a,5,.25)
 w.hooks.sound?.impact?.(true)
 w.onBossPhase?.(n)
}
function tankAI(u,w,dt){
 if(!u.alive){
  // Destroyed Heavy Battle Tank obeys gravity & settles cleanly into craters!
  w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos)
  return
 }
 u.age+=dt;u.stun=max(0,u.stun-dt)
 const dist=hypot(w.player.x-u.pos.x,w.player.z-u.pos.z),face=aimFlat(u.pos,w.player)
 const enrage=u.phase===3?.72:u.phase===2?.88:1
 const dmgState=u.stun>0
 u.vent.material.emissiveIntensity=dmgState?2.6:.25+.1*sin(w.time*3)
 u.actT-=dt
 let drive=0,turret=face
 if(u.act==='enter'){
  if(!u.enterTo){u.act='move';u.actT=1}
  else{
   const dx=u.enterTo.x-u.pos.x,dz=u.enterTo.z-u.pos.z
   u.yaw=turn(u.yaw,atan2(dx,dz),dt*.7);drive=hypot(dx,dz)>3?10:0
   if(!drive){u.act='move';u.actT=1}
  }
  turret=u.yaw
 }else if(u.act==='move'){
  u.yaw=turn(u.yaw,face,dt*.5)
  drive=dist>30?4.6:dist<15?-3.2:0
  if(u.actT<=0){
   const r=random()
   if(u.phase>=2&&r<.28)startCharge(u,w,enrage)
   else if(dist<34&&r<.55){u.act='mg';u.actT=2.2;u.fireT=.4}
   else{u.act='aim';u.actT=1.6*enrage;u.locked=false;u.shells=u.phase>=2?2:1}
  }
 }else if(u.act==='mg'){
  u.yaw=turn(u.yaw,face,dt*.35)
  u.fireT-=dt
  if(u.fireT<=0&&u.actT<1.9){
   u.fireT=.085
   const a=u.tur,o=u.muzzle.getWorldPosition(new V())
   const dir=new V().subVectors(w.chest(),o).normalize();const sp=.035+dist*.0007
   dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
   w.fireBolt(o,dir,{speed:72,dmg:4,owner:u,color:0xffb050});w.hooks.sound?.combat('hostile')
  }
  if(u.actT<=0){u.act='move';u.actT=rnd(1.1,1.8)*enrage}
 }else if(u.act==='aim'){
  // The barrel glows and a laser sight marks the ground. The lock holds for the
  // last third of the telegraph so a moving pilot can leave the marked point.
  u.yaw=turn(u.yaw,face,dt*.3)
  u.glow.visible=true;u.glow.scale.setScalar(.7+sin(w.time*30)*.2+(1-u.actT/(1.6*enrage))*.9)
  if(!u.locked&&u.actT<.5*enrage){u.locked=true;u.aimPoint.copy(w.player);u.aimPoint.y=u.pos.y+.2;w.hooks.sound?.combat('charge')}
  if(u.locked)turret=aimFlat(u.pos,u.aimPoint)
  if(u.actT<=0){
   fireShell(u,w)
   u.shells--
   if(u.shells>0){u.actT=.55;u.locked=false;u.aimPoint.copy(w.player)}
   else{u.act='recover';u.actT=1.0*enrage;u.glow.visible=false}
  }
 }else if(u.act==='recover'){
  u.barrel.position.z=3.9-.5*max(0,u.actT)
  if(u.actT<=0){u.act='move';u.actT=rnd(1.2,2)*enrage}
 }else if(u.act==='rev'){
  u.yaw=turn(u.yaw,face,dt*.9)
  w.dust?.(new V(u.pos.x-sin(u.yaw)*3,u.pos.y+.4,u.pos.z-cos(u.yaw)*3))
  if(u.actT<=0){u.act='charge';u.actT=1.7;u.charged=false}
  turret=u.yaw
 }else if(u.act==='charge'){
  drive=15;turret=u.yaw
  w.dust?.(new V(u.pos.x-sin(u.yaw)*3.5,u.pos.y+.4,u.pos.z-cos(u.yaw)*3.5))
  const d=hypot(w.player.x-u.pos.x,w.player.z-u.pos.z)
  if(!u.charged&&d<4.4&&abs(w.player.y-u.pos.y)<3){u.charged=true;w.hooks.hurt?.(36,new V(sin(u.yaw),.3,cos(u.yaw)))}
  if(u.crashed||u.actT<=0){
   u.act='stun';u.stun=u.crashed?2.8:1.4;u.actT=u.stun;u.crashed=false
   if(u.stun>2)w.hooks.notify?.('Engine vent exposed  /  Hit the rear',2.2)
   w.hooks.fx?.wave(new V(u.pos.x,u.pos.y+1,u.pos.z),7)
  }
 }else if(u.act==='stun'||u.act==='stagger'){
  turret=u.tur
  if(u.actT<=0){u.act='move';u.actT=1}
 }
 // Hull motion and collisions. Crushing barrels is allowed and dangerous.
 u.speed+=clamp(drive-u.speed,-dt*(u.act==='charge'?30:7),dt*(u.act==='charge'?16:4))
 const mv=u.speed*dt
 u.pos.x+=sin(u.yaw)*mv;u.pos.z+=cos(u.yaw)*mv
 const pushed=u.act==='enter'?false:w.collide(u.pos,u.radius*.9,u,true)
 if(pushed&&u.act==='charge')u.crashed=true
 if(abs(u.speed)>1){
  for(const o of w.units)if(o.alive&&o.type==='barrel'&&hypot(o.pos.x-u.pos.x,o.pos.z-u.pos.z)<u.radius+.6)w.hurtUnit(o,99,{source:'crush'})
 }
 w.applyGroundPhysics?.(u,dt)
 u.group.position.copy(u.pos);u.hull.rotation.y=0;u.group.rotation.y=u.yaw
 for(const wh of u.wheels)wh.rotation.x+=mv*1.4
 u.tur=turn(u.tur,turret,dt*(u.phase===3?1.5:1.1))
 u.turret.rotation.y=wrap(u.tur-u.yaw)
 // Laser sight
 u.laser.visible=u.act==='aim'&&u.locked
 if(u.laser.visible){
  const a=u.muzzle.getWorldPosition(new V()),b=u.aimPoint,l=a.distanceTo(b)
  u.laser.scale.set(.06,.06,l);u.laser.position.copy(a).lerp(b,.5);u.laser.lookAt(b)
 }
}
function startCharge(u,w,k){u.act='rev';u.actT=1.25*k;w.hooks.notify?.('Tank revving  /  Sidestep the charge',1.8);w.hooks.sound?.combat('charge');u.locked=false}
function fireShell(u,w){
 const o=u.muzzle.getWorldPosition(new V()),tgt=u.aimPoint.clone()
 if(!u.locked)tgt.copy(w.player)
 tgt.y=max(tgt.y,u.pos.y+.2)
 const dir=new V().subVectors(tgt,o);const dist=dir.length();dir.normalize()
 // Realistic fiery fireball shell + bright directional muzzle flash (no cloud-like smoke puff!)
 w.fireBolt(o,dir,{speed:54,dmg:0,owner:u,color:0xff5a12,shell:true,life:dist/54+.6,blast:{r:8,dmg:60,player:30}})
 w.hooks.fx?.flash(o,0xff9a28,5.2,.14)
 w.hooks.fx?.hit?.(o,dir,.9)
 w.hooks.sound?.impact?.(true);w.hooks.kick?.(.06,.12)
 w.hooks.sound?.combat('hostile')
 u.locked=false;u.glow.visible=false
}

// ---- Urban & Canyon Scenery (Missions 2 & 3) -----------------------------------------
const torusCache=new Map()
const torusGeo=(r,t)=>{const k=r+'|'+t;let g=torusCache.get(k);if(!g)torusCache.set(k,g=new T.TorusGeometry(r,t,10,36));return g}

export function cityGround(w,sx,sz,cx=0,cz=0){
 const m=new T.Mesh(unitBox,triMat('urbanGround',0x8d9299,'asphalt',{scale:.09,rough:.92,metal:.05}))
 m.scale.set(sx,40,sz);m.position.set(cx,w.floor-20,cz);m.receiveShadow=true;w.root.add(m)
 w.addSolid(cx-sx/2,w.floor-40,cz-sz/2,cx+sx/2,w.floor,cz+sz/2,{walk:false,mesh:m,ground:true})
 return m
}

export function skyline(w,x,z,sx,sz,h,{accent=0x4cc9ff,tone=0x2a3542}={}){
 const g=new T.Group();w.root.add(g)
 const shell=mat('sky_'+tone,tone,.42,.62)
 const win=mat('win_'+accent,0x1d2b38,.2,.75,{emissive:accent,emissiveIntensity:.28})
 B(shell,sx,h,sz,x,w.floor+h/2,z,g)
 const bands=max(2,Math.floor(h/9))
 for(let i=0;i<bands;i++){
  const y=w.floor+5+i*(h-8)/bands
  B(win,sx+.2,2.2,sz+.2,x,y,z,g)
 }
 B(palette.steel(),sx+.6,.5,sz+.6,x,w.floor+h+.25,z,g)
 w.addSolid(x-sx/2,w.floor,z-sz/2,x+sx/2,w.floor+h+.5,z+sz/2,{walk:true,mesh:g})
 return g
}

export function canyonWall(w,x0,z0,x1,z1,{h=34,th=18}={}){
 const cx=(x0+x1)/2,cz=(z0+z1)/2,lx=abs(x1-x0)+th,lz=abs(z1-z0)+th
 const m=triMat('redrock',0xaa6644,'sand',{scale:.09,rough:.98,metal:0})
 const cap=triMat('redcap',0xc27b52,'sand',{scale:.12,rough:.98,metal:0})
 const g=new T.Group();w.root.add(g)
 B(m,lx,h,lz,cx,w.floor+h/2,cz,g)
 B(cap,lx*.86,h*.28,lz*.86,cx,w.floor+h+h*.14,cz,g)
 w.addSolid(cx-lx/2,w.floor,cz-lz/2,cx+lx/2,w.floor+h*1.28,cz+lz/2,{walk:true,mesh:g})
 return g
}

export function bridge(w,x,z,sx,sz,h=10){
 const g=new T.Group();w.root.add(g)
 B(palette.conc(),sx,1.2,sz,x,w.floor+h,z,g)
 B(palette.steel(),sx,.9,.5,x,w.floor+h+1.05,z-sz/2+.25,g)
 B(palette.steel(),sx,.9,.5,x,w.floor+h+1.05,z+sz/2-.25,g)
 for(const px of [-sx*.38,0,sx*.38])for(const pz of [-sz*.36,sz*.36])B(palette.conc(),2.2,h,2.2,x+px,w.floor+h/2,z+pz,g)
 w.addSolid(x-sx/2,w.floor+h-.6,z-sz/2,x+sx/2,w.floor+h+.6,z+sz/2,{walk:true,mesh:g})
 return g
}

// ---- Aerial navigation ring ----------------------------------------------------------
export function ring(w,x,y,z,{r=9,yaw=0,color=0x5cf0ff}={}){
 const g=new T.Group();g.position.set(x,w.floor+y,z);g.rotation.y=yaw;w.root.add(g)
 const mOuter=new T.MeshBasicMaterial({color,transparent:true,opacity:.85,toneMapped:false})
 const mInner=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.22,side:T.DoubleSide,depthWrite:false,toneMapped:false})
 const tor=new T.Mesh(torusGeo(r,.42),mOuter);g.add(tor)
 const disc=new T.Mesh(new T.CircleGeometry(r-.4,28),mInner);g.add(disc)
 const item={
  pos:new V(x,w.floor+y,z),r,group:g,passed:false,active:false,
  setActive(on){
   this.active=on;g.visible=!this.passed
   mOuter.color.setHex(on?0x5cf0ff:0xffa040)
   mOuter.opacity=on?.92:.28;mInner.opacity=on?.22:.04
  },
  pass(){
   this.passed=true;this.active=false;g.visible=false
   w.hooks.fx?.flash(this.pos,0x5cf0ff,6,.18);w.hooks.sound?.click?.()
  }
 }
 w.effects.push({group:g,update(dt,t){
  if(!g.visible)return
  const sc=item.active?1+.05*sin(t*5):1
  tor.scale.setScalar(sc);tor.rotation.z+=dt*(item.active?1.4:.3)
 }})
 item.setActive(false)
 return item
}

// ---- Protectable HQ tower (allied structure) -----------------------------------------
export function hqStructure(w,x,z,{name='Aegis Spire HQ',hp=1200,sx=24,sz=24,h=46}={}){
 const u=base(w,'hq',{w,team:'ally',hp,maxHp:hp,radius:max(sx,sz)*.6,height:h,shape:'box',name,blocks:true,blastMul:.65})
 place(u,x,z,0)
 const coreMat=new T.MeshStandardMaterial({color:0x2b3e52,roughness:.32,metalness:.72})
 const glowMat2=new T.MeshStandardMaterial({color:0x1b3044,emissive:0x4ce8ff,emissiveIntensity:1.1,roughness:.2,metalness:.5})
 B(coreMat,sx,h,sz,0,h/2,0,u.group)
 for(let i=0;i<5;i++)B(glowMat2,sx+.4,1.2,sz+.4,0,7+i*8,0,u.group)
 B(palette.steel(),sx*.65,5,sz*.65,0,h+2.5,0,u.group)
 C(glowMat2,.6,14,0,h+11,0,u.group)
 u.min=new V(x-sx/2,w.floor,z-sz/2);u.max=new V(x+sx/2,w.floor+h,z+sz/2)
 u.solid=w.addSolid(u.min.x,w.floor,u.min.z,u.max.x,u.max.y,u.max.z,{walk:true,owner:u})
 u.glowMat=glowMat2
 u.onHit=()=>{
  if(w.time-(u.warnT||-9)>4){u.warnT=w.time;w.say(name+' taking fire  /  '+Math.max(0,Math.round(100*u.hp/u.maxHp))+'% integrity',2)}
 }
 u.update=dt=>{
  if(!u.alive)return
  const f=u.hp/u.maxHp
  glowMat2.emissive.setHex(f<.35?0xff4a2a:f<.7?0xffb84a:0x4ce8ff)
  glowMat2.emissiveIntensity=.8+.4*sin(w.time*4)+(u.flash||0)*2
  u.flash=max(0,u.flash-dt*5)
  if(f<.5&&!u.smokeA){u.smokeA=blaze(w,new V(x+sx*.3,w.floor+h*.5,z+sz*.3),{size:1.3})}
 }
 u.onDeath=()=>{
  w.explode(new V(x,w.floor+16,z),24,0,{source:'hq',player:0})
  blaze(w,new V(x,w.floor+8,z),{size:2.4})
 }
 return u
}

// ---- Civilian transport vehicle (allied) ---------------------------------------------
export function civilianCar(w,x,z,{route=null,speed=6.5,hp=90,yaw=0,name='Civilian transport'}={}){
 const u=base(w,'civilian',{w,team:'ally',hp,maxHp:hp,radius:2.2,height:1.9,blocks:true,blastMul:.7,name,route,leg:0,speed})
 place(u,x,z,yaw)
 const paint=mat('civ_'+u.id,[0xd8dfe6,0x4a7ea8,0xd6c39a][u.id%3],.38,.45)
 B(paint,2.1,.85,4.8,0,.8,0,u.group);B(paint,1.9,.65,2.5,0,1.48,-.2,u.group)
 B(palette.glass(),1.92,.45,2.3,0,1.46,-.15,u.group)
 B(mat('hl',0xffffff,.2,0,{emissive:0xfff2cc,emissiveIntensity:1.5}),1.6,.18,.1,0,.78,2.42,u.group)
 B(palette.lamp(),1.6,.16,.1,0,.78,-2.42,u.group)
 for(const s of [-1,1])for(const z0 of [-1.45,1.45])C(palette.dark(),.36,.24,s*1.05,.36,z0,u.group).rotation.z=PI/2
 u.update=dt=>{
  if(!u.alive)return
  u.age+=dt
  if(w.dormant)return
  if(u.route&&u.route.length){
   const p=u.route[u.leg%u.route.length],dx=p[0]-u.pos.x,dz=p[1]-u.pos.z,d=hypot(dx,dz)
   if(d<3)u.leg=(u.leg+1)%u.route.length
   const h=atan2(dx,dz)
   u.yaw=turn(u.yaw,h,dt*2.4)
   u.pos.x+=sin(u.yaw)*u.speed*dt;u.pos.z+=cos(u.yaw)*u.speed*dt
  }
  w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
 }
 u.onDeath=()=>{
  w.explode(new V(u.pos.x,u.pos.y+1,u.pos.z),7,0,{source:'civ',player:0})
  burnOut(u,w,u.group);blaze(w,new V(u.pos.x,w.floor+.6,u.pos.z),{size:.9})
 }
 return u
}

// ---- Anti-aircraft / defensive turret ------------------------------------------------
export function turret(w,x,y,z,{name='AA turret',hp=160,range=125,aa=true,fireRate=.14,dmg=6}={}){
 const u=base(w,'turret',{w,hp,maxHp:hp,radius:2.2,height:3.2,blocks:true,targetable:true,blastMul:1,name,
  range,aa,fireRate,dmg,rest:rnd(.8,1.8),burst:0,fireT:0})
 u.pos.set(x,w.floor+y,z);u.group.position.copy(u.pos)
 B(palette.conc(),3.6,1.2,3.6,0,.6,0,u.group)
 const head=new T.Group();head.position.set(0,1.5,0);u.group.add(head);u.head=head
 B(palette.olive(),2.1,1.1,2.4,0,.45,0,head)
 B(palette.red(),1.2,.25,.15,0,.7,1.22,head)
 for(const sx of [-.45,.45])C(palette.steel(),.13,3.2,sx,.55,1.8,head).rotation.x=PI/2
 const tip=S(palette.lamp(),.24,0,.55,3.4,head);u.tip=tip
 u.update=dt=>{
  if(!u.alive)return
  u.age+=dt;u.flash=max(0,u.flash-dt*5)
  if(w.dormant)return
  // Choose nearest aerial ally if AA, otherwise player.
  let tgt=w.chest(),tgtUnit=null,bestD=u.pos.distanceTo(tgt)
  if(u.aa){
   for(const a of w.units){
    if(!a.alive||a.team!=='ally'||a.type!=='ally')continue
    const d=u.pos.distanceTo(a.pos)
    if(d<u.range&&d<bestD*1.15){bestD=d;tgt=a.pos.clone().add(new V(0,1,0));tgtUnit=a}
   }
  }
  const dx=tgt.x-u.pos.x,dz=tgt.z-u.pos.z,dy=tgt.y-(u.pos.y+2)
  const h=atan2(dx,dz)
  u.yaw=turn(u.yaw,h,dt*2.4);head.rotation.y=u.yaw
  const dist=hypot(dx,dy,dz)
  if(dist<u.range){
   if(u.burst>0){
    u.fireT-=dt
    if(u.fireT<=0){
     u.burst--;u.fireT=u.fireRate
     const o=new V(u.pos.x+sin(u.yaw)*2.8,u.pos.y+2.1,u.pos.z+cos(u.yaw)*2.8)
     const dir=tgt.clone().sub(o).normalize()
     const sp=.035;dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
     w.fireBolt(o,dir,{speed:84,dmg:u.dmg,owner:u,color:0xff763a,life:u.range/84+.3})
     w.hooks.fx?.flash(o,0xff9640,1.4,.05);w.hooks.sound?.combat('hostile')
     if(u.burst<=0)u.rest=rnd(1.5,2.4)
    }
   }else{u.rest-=dt;if(u.rest<=0){u.burst=4;u.fireT=.2}}
  }
 }
 u.onDeath=()=>{
  w.explode(new V(u.pos.x,u.pos.y+1.4,u.pos.z),10,45,{source:'turret',player:18})
  burnOut(u,w,u.group);blaze(w,new V(u.pos.x,u.pos.y+1,u.pos.z),{size:1})
 }
 return u
}

// ---- Hunter drone (flying unit using real supplied m14Drone GLB!) --------------------
export function drone(w,x,y,z,{name='Hunter drone',hp=95,targetFn=null,speed=22}={}){
 const u=base(w,'drone',{w,hp,maxHp:hp,radius:3.6,height:3.6,flying:true,blocks:false,targetable:true,blastMul:1.2,name,
  targetFn,speed,rest:rnd(.5,1.2),bob:rnd(0,6)})
 u.pos.set(x,w.floor+y,z);u.group.position.copy(u.pos)
 const flashMats=[]
 let hull=null
 const dKey=hasModel('m14Drone')?'m14Drone':(hasModel('gargoyle')?'gargoyle':null)
 if(dKey){
  const g=plain(dKey)
  if(g){
   _botBox.setFromObject(g);_botBox.getSize(_botSz)
   const kScale=clamp(5.4/max(0.15,_botSz.y),0.6,26)
   g.scale.setScalar(kScale)
   g.updateMatrixWorld(true)
   _botBox.setFromObject(g);_botBox.getCenter(_botC)
   g.position.set(-_botC.x,-_botC.y,-_botC.z)
   g.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=false;o.receiveShadow=false;o.frustumCulled=true
    o.userData.sharedTemplateGeo=true
    if(o.material){
     o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()
     o.userData.clonedMats=true
     for(const m of [].concat(o.material)){
      if(m&&'emissive' in m){m.emissive=new T.Color(0xff7a3a);m.emissiveIntensity=0;flashMats.push(m)}
     }
    }
   })
   u.group.add(g)
  }
 }
 if(!u.group.children.length){
  u.group.scale.setScalar(3.2)
  hull=new T.MeshStandardMaterial({color:0x363c44,roughness:.35,metalness:.75,emissive:0xff7a3a,emissiveIntensity:0})
  B(hull,2.1,.7,2.4,0,.7,0,u.group)
  for(const s of [-1,1]){B(palette.steel(),1.2,.2,.7,s*1.5,.75,-.1,u.group);C(palette.hot(),.22,.35,s*1.9,.55,-.1,u.group)}
  S(palette.lamp(),.35,0,.72,1.22,u.group)
  u.hullMat=hull
 }
 u.update=dt=>{
  if(!u.alive)return
  u.age+=dt;u.flash=max(0,u.flash-dt*6)
  if(hull)hull.emissiveIntensity=u.flash*1.5
  for(const m of flashMats)m.emissiveIntensity=u.flash*1.4
  if(w.dormant)return
  const ally=u.targetFn?.(w,u)
  const tgt=ally&&ally.alive?new V(ally.pos.x,ally.pos.y+1.5,ally.pos.z):w.chest()
  const desired=tgt.clone().add(new V(sin(w.time*1.6+u.bob)*14,ally?8:6+sin(w.time*2.1+u.bob)*3,cos(w.time*1.6+u.bob)*14))
  const to=desired.clone().sub(u.pos),d=to.length()
  if(d>1){to.multiplyScalar(1/d);u.pos.addScaledVector(to,min(d,max(u.speed,d*0.75)*dt))}
  const floorY=w.groundAt?w.groundAt(u.pos.x,u.pos.z):w.floor
  u.pos.y=max(floorY+4,u.pos.y)
  u.yaw=turn(u.yaw,aimFlat(u.pos,tgt),dt*5.5)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
  u.group.rotation.z=sin(w.time*2.2+u.bob)*.14
  u.rest-=dt
  const dist=u.pos.distanceTo(tgt)
  if(u.rest<=0&&dist<95){
   u.rest=rnd(.95,1.65)
   const o=new V(u.pos.x+sin(u.yaw)*1.8,u.pos.y+1.0,u.pos.z+cos(u.yaw)*1.8)
   const dir=tgt.clone().sub(o).normalize()
   w.fireBolt(o,dir,{speed:62,dmg:ally?7:6,owner:u,color:0xff4a3a,life:2.0})
   w.hooks.fx?.flash(o,0xff5a3a,1.6,.08);w.hooks.sound?.combat('hostile')
  }
 }
 u.onDeath=()=>{
  w.explode(u.pos.clone().add(new V(0,.7,0)),8,32,{source:'drone',player:12})
  u.group.visible=false
 }
 return u
}

// ---- Armored Gunship / Alien Fighter (uses real supplied GLBs — NO box placeholders!) ----
const _craftPool=['multiroleFighter','crescentShip','scoutSaucer','vtolJet','stealthJet']
export function gunship(w,x,y,z,{name='Valkyrie Gunship',hp=850,boss=true,center=null,radius=65,alt=28,targetFn=null,onPhase=null}={}){
 const u=base(w,'gunship',{w,hp,maxHp:hp,radius:6.4,height:5.2,blocks:false,targetable:true,blastMul:.95,name,boss,
  center:(center?center.clone():new V(x,w.floor,z)),orbitR:radius,orbitAlt:alt,angle:atan2(z-(center?.z??z),x-(center?.x??x)),
  phase:1,act:'orbit',actT:2.2,burst:0,fireT:0,salvos:0,targetFn,onPhase,rotors:[]})
 u.pos.set(x,w.floor+y,z);u.group.position.copy(u.pos)
 const armorM=new T.MeshStandardMaterial({color:0x323b42,roughness:.38,metalness:.72,emissive:0xff7a3a,emissiveIntensity:0})
 const podM=new T.MeshStandardMaterial({color:0xff6a1a,emissive:0xff4a10,emissiveIntensity:1.5,roughness:.3})
 const hull=new T.Group();u.group.add(hull);u.hull=hull;u.armorMat=armorM;u.podMat=podM
 const craftFlash=[]
 const availCraft=_craftPool.filter(k=>hasModel(k))
 if(availCraft.length){
  const ck=availCraft[(u.id||0)%availCraft.length]
  const sc=plain(ck)
  if(sc){
   _botBox.setFromObject(sc);_botBox.getSize(_botSz)
   sc.scale.setScalar(16.5/max(_botSz.x,_botSz.z,0.1))
   sc.updateMatrixWorld(true)
   _botBox.setFromObject(sc);_botBox.getCenter(_botC)
   sc.position.set(-_botC.x,-_botBox.min.y,-_botC.z)
   sc.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=false;o.receiveShadow=false;o.userData.sharedTemplateGeo=true
    if(o.material){
     o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()
     o.userData.clonedMats=true
     for(const m of [].concat(o.material)){
      if(m&&'emissive' in m){m.emissive=new T.Color(0xff7a3a);m.emissiveIntensity=0;craftFlash.push(m)}
     }
    }
   })
   hull.add(sc)
  }
 }
 if(!hull.children.length){
  B(armorM,4.2,2.4,11.5,0,2.2,0,hull)
  B(palette.glass(),3.1,1.3,3.2,0,2.7,4.2,hull)
  B(palette.steel(),13.5,.5,2.8,0,2.4,.2,hull)
 }
 u.core=S(podM,.85,0,1.0,-.4,hull)
 u.craftFlash=craftFlash
 u.armor=(info,u)=>{
  const p=info?.point;if(!p)return 1
  const dx=p.x-u.pos.x,dz=p.z-u.pos.z,dy=p.y-u.pos.y
  const side=abs(dx*cos(u.yaw)-dz*sin(u.yaw))
  // Glowing wing missile pods and belly reactor core take bonus damage.
  if(side>2.8||dy<1.6)return u.act==='stagger'?2.2:1.65
  return u.act==='stagger'?1.5:.75
 }
 u.onHit=()=>{
  if(!u.boss)return
  const f=u.hp/u.maxHp
  if(u.phase===1&&f<.65){u.phase=2;u.act='stagger';u.actT=2.2;w.say(name+' damaged  /  Missile pods armed',2.6);u.onPhase?.(2,u)}
  else if(u.phase===2&&f<.3){u.phase=3;u.act='stagger';u.actT=2.4;w.say(name+' critical  /  Reactor core exposed',2.6);u.onPhase?.(3,u)}
 }
 u.update=dt=>{
  if(!u.alive)return
  u.age+=dt;u.flash=max(0,u.flash-dt*5);armorM.emissiveIntensity=u.flash*1.4
  podM.emissiveIntensity=(u.act==='lock'||u.act==='stagger'?2.6:1.2)+.5*sin(w.time*8)
  for(const r of u.rotors)r.rotation.y+=dt*22
  if(w.dormant)return
  const ally=u.targetFn?.(w,u)
  const tgt=ally&&ally.alive?new V(ally.pos.x,ally.pos.y+2,ally.pos.z):w.chest()
  const rate=u.phase===3?.68:u.phase===2?.52:.4
  u.angle+=dt*rate*(u.act==='stagger'?.25:1)
  const wantAlt=u.act==='stagger'?max(14,u.orbitAlt-8):u.orbitAlt+sin(w.time*1.3)*4
  const gx=u.center.x+cos(u.angle)*u.orbitR,gz=u.center.z+sin(u.angle)*u.orbitR,gy=w.floor+wantAlt
  const to=new V(gx-u.pos.x,gy-u.pos.y,gz-u.pos.z),d=to.length()
  const spd=u.boss?(u.phase===3?26:21):19
  if(d>.5)u.pos.addScaledVector(to.multiplyScalar(1/d),min(d,spd*dt))
  u.yaw=turn(u.yaw,aimFlat(u.pos,tgt),dt*2.4)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
  hull.rotation.z=clamp(sin(u.angle)*.18,-.22,.22)
  u.actT-=dt
  if(u.act==='stagger'){
   if(u.actT<=0){u.act='orbit';u.actT=2.5}
   return
  }
  if(u.act==='orbit'){
   u.fireT-=dt
   if(u.fireT<=0&&u.pos.distanceTo(tgt)<160){
    u.fireT=u.phase===3?.18:.26
    const o=new V(u.pos.x+sin(u.yaw)*5.5,u.pos.y+1.8,u.pos.z+cos(u.yaw)*5.5)
    const dir=tgt.clone().sub(o).normalize()
    const sp=.04;dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
    w.fireBolt(o,dir,{speed:78,dmg:ally?12:5,owner:u,color:0xffa040,life:2.4})
    w.hooks.fx?.flash(o,0xff9a3a,1.8,.05);w.hooks.sound?.combat('hostile')
   }
   if(u.actT<=0){
    u.act='lock';u.actT=u.phase===3?1.2:1.6;u.salvos=u.boss?(u.phase>=2?3:2):1
    if(u.boss)w.hooks.sound?.combat('charge')
   }
  }else if(u.act==='lock'){
   if(u.actT<=0){
    for(let i=0;i<u.salvos;i++){
     const side=(i%2?1:-1)*4.2
     const o=new V(u.pos.x+cos(u.yaw)*side,u.pos.y+1.5,u.pos.z-sin(u.yaw)*side)
     const spread=new V((i-(u.salvos-1)/2)*3.5,0,(i-(u.salvos-1)/2)*2)
     const dir=tgt.clone().add(spread).sub(o).normalize()
     w.fireBolt(o,dir,{speed:46,dmg:0,owner:u,color:0xff3c1a,shell:true,life:3.8,blast:{r:6.5,dmg:42,player:20}})
    }
    w.hooks.sound?.impact?.(true)
    u.act='orbit';u.actT=u.phase===3?2.8:3.8
   }
  }
 }
 u.onDeath=()=>{
  const c=u.pos.clone().add(new V(0,2,0))
  w.explode(c,16,90,{source:'gunship',player:24})
  w.explode(c.clone().add(new V(3,-1,-2)),11,45,{source:'gunship',delay:.22,player:10})
  u.group.visible=false
 }
 return u
}

// ---- Moving weapons convoy truck -----------------------------------------------------
export function convoyTruck(w,x,z,{route=[],speed=11.5,hp=210,name='Weapons convoy',onEscape=null}={}){
 const u=base(w,'convoy',{w,hp,maxHp:hp,radius:3.2,height:3.2,blocks:true,targetable:true,blastMul:1.1,name,
  route,leg:0,speed,escaped:false,onEscape,wheels:[],rest:1.2})
 place(u,x,z,route.length?atan2(route[0][0]-x,route[0][1]-z):0)
 const body=new T.Group();u.group.add(body)
 B(palette.olive(),2.8,.45,7.8,0,.95,0,body)
 B(palette.olive(),2.6,1.6,2.4,0,1.9,2.6,body);B(palette.glass(),2.4,.7,.1,0,2.3,3.82,body)
 B(palette.crate(),2.4,1.6,4.6,0,2.0,-1.2,body)
 B(palette.hot(),1.6,.45,3.8,0,2.95,-1.2,body)
 for(const sx of [-1.25,1.25])for(const z0 of [-2.8,-.6,2.7]){
  const wh=C(palette.dark(),.56,.42,sx,.56,z0,body);wh.rotation.z=PI/2;u.wheels.push(wh)
 }
 u.update=dt=>{
  if(!u.alive||u.escaped)return
  u.age+=dt;u.flash=max(0,u.flash-dt*5)
  if(w.dormant)return
  if(u.leg<u.route.length){
   const p=u.route[u.leg],dx=p[0]-u.pos.x,dz=p[1]-u.pos.z,d=hypot(dx,dz)
   if(d<4){
    u.leg++
    if(u.leg>=u.route.length){u.escaped=true;u.group.visible=false;u.onEscape?.(u);return}
   }else{
    u.yaw=turn(u.yaw,atan2(dx,dz),dt*2.4)
    const mv=u.speed*dt
    u.pos.x+=sin(u.yaw)*mv;u.pos.z+=cos(u.yaw)*mv
    for(const wh of u.wheels)wh.rotation.x+=mv*1.8
   }
  }
  w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
  if(u.hp<u.maxHp*.55&&!u.burn){u.burn=blaze(w,new V(u.pos.x,w.floor+2.6,u.pos.z),{size:.8})}
  if(u.burn)u.burn.group.position.set(u.pos.x,w.floor+2.6,u.pos.z)
  u.rest-=dt
  const dp=u.pos.distanceTo(w.player)
  if(u.rest<=0&&dp<55){
   u.rest=rnd(1.5,2.4)
   const o=new V(u.pos.x,u.pos.y+2.9,u.pos.z)
   const dir=w.chest().sub(o).normalize()
   w.fireBolt(o,dir,{speed:56,dmg:4,owner:u,color:0xffb850,life:1.4})
  }
 }
 u.onDeath=()=>{
  w.explode(new V(u.pos.x,u.pos.y+1.6,u.pos.z),13,95,{source:'convoy',player:22})
  w.scorch(u.pos,5);burnOut(u,w,body)
  u.burn?.group.removeFromParent();blaze(w,new V(u.pos.x,w.floor+1.2,u.pos.z),{size:1.3})
 }
 return u
}

// ---- Allied fighter pilot (friendly jet orbiting canyon) -----------------------------
export function allyJet(w,x,y,z,{name='Viper-1',center=null,radius=140,alt=48,phase=0,hp=260}={}){
 const u=base(w,'ally',{w,team:'ally',hp,maxHp:hp,radius:3.5,height:2.2,blocks:false,blastMul:.6,name,
  center:(center?center.clone():new V(x,w.floor,z)),orbitR:radius,orbitAlt:alt,angle:phase,rest:rnd(1.2,2.4)})
 u.pos.set(x,w.floor+y,z);u.group.position.copy(u.pos)
 const hull=new T.Group();u.group.add(hull)
 const glb=attachVehicleGlb(hull,'vtolJet',11.5,0,0)
 const glow=mat('allyGlow',0x5cf0ff,.2,0,{emissive:0x5cf0ff,emissiveIntensity:2.4})
 if(!glb){
  const jetM=mat('allyJet',0xcad6e2,.35,.68)
  B(jetM,1.5,.9,8.4,0,1,0,hull)
  B(jetM,8.6,.18,2.6,0,.95,-.5,hull)
  B(jetM,.22,2.1,2.2,0,1.9,-3.4,hull)
  B(palette.glass(),1.1,.55,2.2,0,1.5,1.6,hull)
 }
 C(glow,.38,1.2,0,1.2,-5.6,hull).rotation.x=PI/2
 u.onHit=()=>{
  if(w.time-(u.warnT||-9)>5){u.warnT=w.time;w.say(name+' taking fire  /  Clear AA & gunships',2.2)}
 }
 u.update=dt=>{
  if(!u.alive)return
  u.age+=dt;u.angle+=dt*.28
  const nx=u.center.x+cos(u.angle)*u.orbitR,nz=u.center.z+sin(u.angle)*u.orbitR
  const ny=w.floor+u.orbitAlt+sin(w.time*.9+phase)*5
  const dx=nx-u.pos.x,dz=nz-u.pos.z
  u.yaw=atan2(dx,dz)
  u.pos.set(nx,ny,nz)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
  hull.rotation.z=.32
  if(w.dormant)return
  u.rest-=dt
  if(u.rest<=0){
   u.rest=rnd(2.2,3.4)
   const foe=w.units.find(e=>e.alive&&e.team!=='ally'&&(e.type==='gunship'||e.type==='turret'||e.type==='apc')&&e.pos.distanceTo(u.pos)<180)
   if(foe){
    const o=u.pos.clone().add(new V(0,.5,0))
    const dir=foe.pos.clone().add(new V(0,1.5,0)).sub(o).normalize()
    w.fireBolt(o,dir,{speed:95,dmg:14,owner:u,team:'ally',color:0x5cf0ff,life:2.2})
   }
  }
 }
 u.onDeath=()=>{
  w.explode(u.pos.clone(),12,0,{source:'ally',player:0})
  u.group.visible=false
  w.say(name+' shot down!',2.8)
 }
 return u
}

// ---- Destructible Enemy Server / Defense Installations (real uploaded GLBs) ----
// Supports mortarTower (mortar-tower.glb), teslaTower (tesla-tower.glb), spawnPortal (enemy-spawn-portal.glb).
// Fully integrated with Iron Man combat, Stormbreaker, electrical sparks, fire, smoke, gravity debris & mission objectives!
const STRUCT_SPECS={
 mortarTower:{model:'mortarTower',name:'Invasion Mortar Relay',hp:75,radius:4.8,height:55.5,scale:1.0,range:115,cool:3.4,electric:false,isHub:false},
 teslaTower:{model:'teslaTower',name:'Invasion Server Relay',hp:80,radius:4.8,height:55.5,scale:1.0,range:90,cool:2.4,electric:true,isHub:false},
 spawnPortal:{model:'spawnPortal',name:'Invasion Server Core',hp:95,radius:7.5,height:55.5,scale:1.0,range:0,cool:0,electric:true,isHub:true}
}
export function enemyStructure(w,kind,x,z,{yaw=0,objective='servers'}={}){
 const spec=STRUCT_SPECS[kind]||STRUCT_SPECS.teslaTower
 const u=base(w,'server',{w,hp:spec.hp,maxHp:spec.hp,radius:spec.radius,height:spec.height,
  blocks:true,targetable:true,blastMul:1.15,name:spec.name,kind,rest:rnd(1.0,2.2)})
 place(u,x,z,yaw)
 const relay=createInvasionRelay(!!spec.isHub)
 relay.mesh.scale.setScalar(spec.scale)
 u.group.add(relay.mesh)
 u.update=dt=>{
  relay.tick(w.time)
  if(!u.onRooftop)w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos)
  if(!u.alive){
   if(u.fallTilt<1.18){
    u.fallTilt=min(1.18,(u.fallTilt||0)+dt*2.4)
    u.group.rotation.z=u.fallTilt*.85
    u.group.position.y=max((w.groundAt?w.groundAt(u.pos.x,u.pos.z):w.floor)-.3,u.pos.y-u.fallTilt*.6)
   }
   return
  }
  if(w.dormant||!spec.range)return
  u.rest-=dt
  if(u.rest<=0){
   const dist=u.pos.distanceTo(w.player)
   if(dist<spec.range){
    u.rest=spec.cool
    const o=new V(u.pos.x,u.pos.y+spec.height*.78,u.pos.z)
    const dir=new V().subVectors(w.chest(),o).normalize()
    if(spec.electric){
     w.fireBolt(o,dir,{speed:72,dmg:9,owner:u,color:0x5ceeff,life:1.6})
     w.hooks.fx?.flash(o,0x5ceeff,3.2,.14)
    }else{
     w.fireBolt(o,dir,{speed:38,dmg:0,owner:u,color:0xff6a1a,shell:true,life:2.8,blast:{r:5.5,dmg:28,player:14}})
     w.hooks.fx?.flash(o,0xff7a2a,3.0,.14)
    }
    w.hooks.sound?.combat('hostile')
   }else u.rest=.6
  }
 }
 u.onDeath=()=>{
  const c=new V(u.pos.x,u.pos.y+spec.height*.45,u.pos.z)
  w.explode(c,12,75,{source:'server',player:18})
  if(spec.electric)w.hooks.fx?.flash(c,0x66f0ff,9,.28)
  w.scorch(u.pos,5.2)
  burnOut(u,w,u.group)
  spawnFallingDebris(w,c,9,{color:spec.electric?0x2d4354:0x36383e,scale:.65,electric:spec.electric})
  u.fire=blaze(w,new V(u.pos.x,u.pos.y+1.2,u.pos.z),{size:1.35,attach:u,offsetY:1.1})
  u.fallTilt=0
  if(objective){const o=w.obj?.(objective);if(o)w.progress?.(objective,(o.count||0)+1)}
  w.say(spec.name+' destroyed!',2.2)
 }
 return u
}
