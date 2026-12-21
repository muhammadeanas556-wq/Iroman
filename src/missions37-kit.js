import * as T from 'three'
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
export const palette={
 sand:()=>mat('sand',0xb89c6a,.95,0),wall:()=>mat('wall',0x9c8761,.9,.02),dark:()=>mat('dark',0x2b2d2f,.7,.5),
 steel:()=>mat('steel',0x59605f,.55,.65),olive:()=>mat('olive',0x59603f,.8,.2),uniform:()=>mat('uniform',0x6d6a49,.9,0),
 vest:()=>mat('vest',0x3f3b2c,.85,.05),skin:()=>mat('skin',0xa9825f,.9,0),band:()=>mat('band',0xb2301c,.8,0),
 crate:()=>mat('crate',0x6a5638,.9,0),red:()=>mat('red',0xa8321f,.7,.35),stripe:()=>mat('stripe',0xe0b43a,.7,.1),
 burnt:()=>mat('burnt',0x151413,.95,.2),glass:()=>mat('glass',0x233039,.3,.6),
 hot:()=>mat('hot',0xff6a1a,.5,0,{emissive:0xff4a0a,emissiveIntensity:1.6}),
 lamp:()=>mat('lamp',0xff3a14,.5,0,{emissive:0xff2a08,emissiveIntensity:2.2}),
 tarp:()=>mat('tarp',0x7b7757,.95,0),conc:()=>mat('conc',0x8b877c,.95,.02)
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
function place(u,x,z,yaw=0){u.pos.set(x,u.w.floor,z);u.yaw=yaw;u.group.position.copy(u.pos);u.group.rotation.y=yaw}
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
 const m=new T.Mesh(unitBox,new T.MeshStandardMaterial({color,roughness:1,metalness:0}))
 m.scale.set(sx,40,sz);m.position.set(cx,w.floor-20,cz);m.receiveShadow=true;w.root.add(m)
 w.addSolid(cx-sx/2,w.floor-40,cz-sz/2,cx+sx/2,w.floor,cz+sz/2,{walk:false,mesh:m,ground:true})
 return m
}
export function road(w,x0,z0,x1,z1,width=9){
 const len=hypot(x1-x0,z1-z0),m=new T.Mesh(unitBox,mat('road',0x6a6359,1,0))
 m.scale.set(width,.05,len);m.position.set((x0+x1)/2,w.floor+.03,(z0+z1)/2)
 m.rotation.y=atan2(x1-x0,z1-z0);m.receiveShadow=true;w.root.add(m);return m
}
export function rocks(w,count,area,seed=7){
 const m=mat('rock',0x8b7b5f,1,0);let s=seed
 const next=()=>(s=(s*16807)%2147483647)/2147483647
 const inst=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),m,count),d=new T.Object3D()
 for(let i=0;i<count;i++){
  const x=area.x0+next()*(area.x1-area.x0),z=area.z0+next()*(area.z1-area.z0),k=.5+next()*2.2
  d.position.set(x,w.floor+k*.3,z);d.scale.set(k,k*.7,k*(.7+next()*.6));d.rotation.set(next(),next()*6,next())
  d.updateMatrix();inst.setMatrixAt(i,d.matrix)
 }
 inst.castShadow=inst.receiveShadow=true;w.root.add(inst);return inst
}

// ---- Fire and smoke ---------------------------------------------------------
export function blaze(w,p,{size=1,smoke=true}={}){
 const g=new T.Group();g.position.copy(p);w.root.add(g)
 const flames=[0,1,2].map(i=>{
  const f=part(unitCone,palette.hot(),.5*size,1.6*size,.5*size,(i-1)*.45*size,.8*size,(i%2-.5)*.4*size,g);f.castShadow=false;return f
 })
 const puffs=smoke?[0,1,2,3].map(i=>{
  const s=part(unitSphere,mat('smoke',0x25201c,1,0,{transparent:true,opacity:.5,depthWrite:false}),1,1,1,0,0,0,g)
  s.castShadow=false;s.userData.t=i/4;return s
 }):[]
 const fx={group:g,update(dt,t){
  flames.forEach((f,i)=>{f.scale.y=(1.2+.6*sin(t*11+i*2.1))*size;f.scale.x=f.scale.z=(.45+.12*sin(t*13+i))*size})
  for(const s of puffs){
   s.userData.t=(s.userData.t+dt*.28)%1;const k=s.userData.t
   s.position.set(sin(k*5+s.id)*.5*size*k,1.6*size+k*5.5*size,cos(k*4+s.id)*.5*size*k)
   s.scale.setScalar((.7+k*2.2)*size);s.material.opacity=.5*(1-k)
  }
 }}
 w.effects.push(fx);return fx
}

// ---- Soldiers -----------------------------------------------------------------
const ROLES={
 rifle:{hp:46,speed:4.4,burst:3,gap:.2,rest:[1.0,1.8],dmg:5,spread:.045,near:9,far:22,sight:52},
 heavy:{hp:120,speed:3.1,burst:6,gap:.13,rest:[1.8,2.6],dmg:5,spread:.07,near:7,far:16,sight:44,scale:1.18}
}
function soldierModel(role){
 const g=new T.Group(),k=ROLES[role].scale||1
 const body=new T.Group();body.scale.setScalar(k);g.add(body)
 const legs=[-1,1].map(s=>{
  const l=new T.Group();l.position.set(s*.13,.92,0);body.add(l)
  B(palette.uniform(),.17,.5,.2,0,-.25,0,l);B(palette.dark(),.19,.45,.28,0,-.7,.03,l);return l
 })
 B(palette.vest(),.5,.62,.3,0,1.27,0,body);B(palette.uniform(),.46,.28,.26,0,.99,0,body)
 B(palette.band(),.1,.16,.32,-.28,1.35,0,body)
 S(palette.skin(),.12,0,1.72,0,body);const hel=S(palette.vest(),.15,0,1.77,0,body);hel.scale.y=.7
 const arms=[-1,1].map(s=>{
  const a=new T.Group();a.position.set(s*.3,1.5,0);body.add(a)
  B(palette.uniform(),.12,.5,.13,0,-.22,0,a);return a
 })
 const rifle=new T.Group();rifle.position.set(0,1.28,.3);body.add(rifle)
 B(palette.dark(),.08,.1,role==='heavy'?.95:.75,0,0,.18,rifle)
 if(role==='heavy'){B(palette.steel(),.5,.55,.18,0,1.3,-.17,body);B(palette.dark(),.2,.22,.2,0,.2,.35,rifle)}
 return {group:g,body,legs,arms,rifle}
}
export function soldier(w,x,z,o={}){
 const role=o.role||'rifle',R=ROLES[role]
 const u=base(w,'soldier',{w,hp:R.hp,radius:.45*(R.scale||1),height:1.9*(R.scale||1),role,R})
 const model=soldierModel(role);u.model=model;u.group.add(model.group)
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
  if(u.deadAge>11)u.group.visible=false
  return
 }
 u.age+=dt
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
  if(can)can=w.los(new V(u.pos.x,u.pos.y+1.6,u.pos.z),w.chest())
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
    u.burst--;u.fireT=R.gap
    const o=new V(u.pos.x+sin(u.yaw)*.6,u.pos.y+1.4,u.pos.z+cos(u.yaw)*.6)
    const dir=new V().subVectors(w.chest(),o).normalize()
    const sp=R.spread+dist*.0011
    dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
    w.fireBolt(o,dir,{speed:58,dmg:R.dmg,owner:u,color:0xffb347})
    w.hooks.fx?.flash(o,0xffa850,.8,.05);w.hooks.sound?.combat('hostile')
   }
   if(u.burst<=0)u.rest=rnd(R.rest[0],R.rest[1])
  }else{
   u.rest-=dt
   if(u.rest<=0&&u.seen&&dist<R.far+14){u.burst=R.burst;u.fireT=.38;u.raise=0}
  }
 }
 u.raise=clamp(u.raise+(u.state==='engage'&&(u.burst>0||u.rest<.45)?dt*5:-dt*4),0,1)
 if(speed&&u.state!=='engage')u.yaw=turn(u.yaw,heading,dt*(u.state==='idle'?2.2:5))
 if(speed){
  const s=abs(speed),sx=sin(heading)*sign(speed),sz=cos(heading)*sign(speed)
  u.pos.x+=sx*s*dt;u.pos.z+=sz*s*dt
  w.collide(u.pos,u.radius,u)
  u.walk+=s*dt*1.9
 }
 // Detect wedged soldiers and give them a sidestep.
 u.stuck=speed&&u.lastMove!==undefined&&u.lastMove<.0008?u.stuck+dt:0
 u.lastMove=hypot(u.pos.x-(u.px??u.pos.x),u.pos.z-(u.pz??u.pos.z));u.px=u.pos.x;u.pz=u.pos.z
 if(u.stuck>.7){u.strafe=-u.strafe;u.strafeT=1.2;u.stuck=0;if(u.route)u.leg++}
 u.pos.y=w.floor
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
 // Pose: walk cycle plus raised rifle.
 const sw=speed?sin(u.walk)*.7:0
 m.legs[0].rotation.x=sw;m.legs[1].rotation.x=-sw
 m.arms[0].rotation.x=-.5-u.raise*.9+sw*.12;m.arms[1].rotation.x=-.6-u.raise*.95-sw*.12
 m.rifle.rotation.x=-u.raise*.12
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

// ---- Armoured personnel carrier -------------------------------------------------------
export function apc(w,x,z,o={}){
 const u=base(w,'apc',{w,hp:300,radius:3,height:2.8,blocks:true,blastMul:.8,name:'Armored carrier',
  route:o.route||null,leg:0,speed:0,state:o.route?'patrol':'park',alert:false,burst:0,fireT:0,rest:2,turret:0,wheels:[]})
 place(u,x,z,o.yaw||0)
 const body=new T.Group();u.group.add(body);u.body=body
 B(palette.olive(),2.8,1.2,6.2,0,1.05,0,body);B(palette.olive(),2.5,.7,3.4,0,1.9,-.7,body)
 B(palette.dark(),2.9,.5,6.4,0,.4,0,body);B(palette.glass(),2.0,.3,.1,0,1.95,1.0,body)
 for(const s of [-1,1])for(const z0 of [-2.2,-.7,.8,2.3]){
  const wh=C(palette.dark(),.58,.4,s*1.5,.58,z0,body);wh.rotation.z=PI/2;u.wheels.push(wh)
 }
 const tur=new T.Group();tur.position.set(0,2.4,-.6);body.add(tur);u.tur=tur
 B(palette.olive(),1.3,.55,1.4,0,.15,0,tur);C(palette.dark(),.09,1.6,0,.2,1.0,tur).rotation.x=PI/2
 B(palette.band(),.9,.3,.05,0,.1,.7,tur)
 u.update=dt=>apcAI(u,w,dt)
 u.onHit=()=>{u.alert=true}
 u.onDeath=()=>{
  const c=new V(u.pos.x,u.pos.y+1.5,u.pos.z)
  w.explode(c,11,58,{source:'apc',player:28})
  w.scorch(u.pos,4.5)
  burnOut(u,w,body)
  u.fire=blaze(w,new V(u.pos.x,w.floor+1,u.pos.z),{size:1.1})
 }
 return u
}
export function burnOut(u,w,group){
 group.traverse(o=>{if(o.isMesh)o.material=palette.burnt()})
 u.wreck=true
}
function apcAI(u,w,dt){
 if(!u.alive){u.tur.rotation.y+=dt*.2;return}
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
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
 for(const wh of u.wheels)wh.rotation.x+=mv*1.7
 // Turret tracks the player and fires measured bursts.
 const local=wrap(face-u.yaw)
 u.tur.rotation.y=turn(u.tur.rotation.y,u.alert?local:0,dt*2.1)
 if(u.alert&&u.sees&&dist<54){
  if(u.burst>0){
   u.fireT-=dt
   if(u.fireT<=0){
    u.burst--;u.fireT=.1
    const a=u.yaw+u.tur.rotation.y,o=new V(u.pos.x+sin(a)*1.5,u.pos.y+2.8,u.pos.z+cos(a)*1.5)
    const dir=new V().subVectors(w.chest(),o).normalize();const sp=.05+dist*.0009
    dir.x+=rnd(-sp,sp);dir.y+=rnd(-sp,sp);dir.z+=rnd(-sp,sp);dir.normalize()
    w.fireBolt(o,dir,{speed:66,dmg:4,owner:u,color:0xffc060});w.hooks.sound?.combat('hostile')
    if(u.burst<=0)u.rest=rnd(1.6,2.6)
   }
  }else{u.rest-=dt;if(u.rest<=0){u.burst=8;u.fireT=.5}}
 }
}

// ---- Boss: armoured tank -----------------------------------------------------------------
export function tank(w,x,z,yaw=0){
 const u=base(w,'tank',{w,hp:1000,radius:4.2,height:3.6,blocks:true,blastMul:.55,name:'Warlord tank',boss:true,
  phase:1,act:'enter',actT:0,speed:0,shells:0,aimPoint:new V(),stun:0,tur:yaw,locked:false,dmgSince:0,wheels:[]})
 place(u,x,z,yaw)
 const hull=new T.Group();u.group.add(hull);u.hull=hull
 B(palette.olive(),4.4,1.35,7.8,0,1.3,0,hull);B(palette.olive(),3.6,.5,6.2,0,2.15,-.4,hull)
 for(const s of [-1,1]){
  B(palette.dark(),1.1,1.35,8.6,s*2.55,.9,0,hull)
  for(let i=0;i<7;i++){const r=C(palette.steel(),.55,.2,s*2.55,.65,-3.4+i*1.15,hull);r.rotation.z=PI/2;u.wheels.push(r)}
 }
 B(palette.steel(),3.4,.12,1.8,0,2.45,-2.9,hull)  // engine deck
 u.vent=B(palette.hot(),2.8,.1,1.2,0,2.52,-2.95,hull);u.vent.material=palette.hot().clone();u.vent.material.emissiveIntensity=.25
 B(palette.red(),1.2,.5,.1,0,1.3,-3.95,hull)
 const tur=new T.Group();tur.position.set(0,2.5,.3);u.group.add(tur);u.turret=tur
 B(palette.olive(),3.2,1.1,3.6,0,.55,0,tur);B(palette.olive(),2.2,.5,2.2,0,1.3,-.2,tur)
 const barrel=C(palette.steel(),.2,5.2,0,.65,3.9,tur);barrel.rotation.x=PI/2;u.barrel=barrel
 u.muzzle=new T.Group();u.muzzle.position.set(0,.65,6.5);tur.add(u.muzzle)
 u.glow=S(palette.lamp().clone(),.36,0,0,0,u.muzzle);u.glow.visible=false
 C(palette.dark(),.07,1.3,.9,1.45,.2,tur)  // coax
 u.laser=new T.Mesh(unitBox,new T.MeshBasicMaterial({color:0xff2a10,transparent:true,opacity:.75,toneMapped:false,depthWrite:false}))
 u.laser.visible=false;w.root.add(u.laser)
 u.armor=(info,u)=>{
  const p=info?.point;if(!p)return u.stun>0?1.6:.55
  const dx=p.x-u.pos.x,dz=p.z-u.pos.z,l=hypot(dx,dz)||1,f=(dx*sin(u.yaw)+dz*cos(u.yaw))/l
  let k=f>.45?.3:f<-.45?(p.y-u.pos.y>1.6?2.3:1.5):.75
  if(info.blast)k=1
  if(u.stun>0)k*=1.8
  if(u.armorNote!==(k<.5)){u.armorNote=k<.5}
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
  w.explode(c,13,120,{source:'tank',player:34})
  w.explode(new V(c.x+2,c.y,c.z-2),9,60,{source:'tank',delay:.3,player:12})
  w.scorch(u.pos,7)
  burnOut(u,w,u.group);u.glow.visible=false
  u.fire=blaze(w,new V(u.pos.x,w.floor+2.3,u.pos.z),{size:1.8})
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
 if(!u.alive)return
 u.age+=dt;u.stun=max(0,u.stun-dt)
 const dist=hypot(w.player.x-u.pos.x,w.player.z-u.pos.z),face=aimFlat(u.pos,w.player)
 const enrage=u.phase===3?.72:u.phase===2?.88:1
 const dmgState=u.stun>0
 u.vent.material.emissiveIntensity=dmgState?2.6:.25+.1*sin(w.time*3)
 u.actT-=dt
 let drive=0,turret=face
 if(u.act==='enter'){
  const dx=u.enterTo.x-u.pos.x,dz=u.enterTo.z-u.pos.z
  u.yaw=turn(u.yaw,atan2(dx,dz),dt*.7);drive=hypot(dx,dz)>3?10:0
  if(!drive){u.act='move';u.actT=1}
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
 w.fireBolt(o,dir,{speed:52,dmg:0,owner:u,color:0xff7a2a,shell:true,life:dist/52+.6,blast:{r:8,dmg:60,player:34}})
 w.hooks.fx?.flash(o,0xffa040,4,.12);w.hooks.sound?.impact?.(true);w.hooks.kick?.(.06,.12)
 w.hooks.sound?.combat('hostile')
 u.locked=false;u.glow.visible=false
}
