import * as T from 'three'
import {missionHud} from './missions37-hud.js'
import {escape01} from './missions37-m01.js'
import {arsenal03} from './missions37-m03.js'
import {factories04} from './missions37-m04.js'
import {compound05} from './missions37-m05.js'
import {fortress06} from './missions37-m06.js'
import {arctic07} from './missions37-m07.js'
import {destroyer08} from './missions37-m08.js'
import {defense09} from './missions37-m09.js'
import {rescue10} from './missions37-m10.js'
import {island11} from './missions37-m11.js'
import {tether12} from './missions37-m12.js'
import {doom13} from './missions37-m13.js'
import {ageOfUltron13} from './age-of-ultron/mission13.js'
import {warOfDestruction14} from './mission14/mission14.js'
import {cageMatch15} from './mission15/mission15.js'
import {createBattlefieldDestruction} from './age-of-ultron/destruction.js'
import {createGeminiDirector} from './age-of-ultron/gemini-director.js'
import {loadMissionAssets,hasModel,isSettled} from './missions37-assets.js'
import {giantMonster,monster,available as monsterReady} from './missions37-monsters.js'
import {apc,enemyStructure,soldier} from './missions37-kit.js'
import {MISSION_STORY} from './missions37-story.js'
import {
 ALLOWED_CHEAT_CODES,
 sanitizeAndVerifySavedProgress,
 serializeSealedProgress,
 validateCheatAttempt,
 getCheatCooldownSec,
 recordSecurityEvent,
 syncCheatWithBackend,
 syncCompletionWithBackend
} from './security.js'
const V=T.Vector3
const {sin,cos,atan2,hypot,min,max,abs,sqrt,random}=Math
const clamp=(x,a,b)=>max(a,min(x,b))
const UP=new V(0,1,0)

// Pure-combat campaign missions (no lap/ring courses). Every mission uses real 3D
// compound models or the full Free-Flight City.
export const registry=Object.freeze([escape01,arsenal03,factories04,compound05,fortress06,arctic07,destroyer08,defense09,rescue10,island11,tether12,doom13,ageOfUltron13,warOfDestruction14,cageMatch15])
const MISSION_ORDER=Object.freeze(registry.map(m=>m.id))

const KEY='aegis.missions37'
export const CHEAT_CODE=ALLOWED_CHEAT_CODES[0]
function loadProgress(){
 try{
  const p=JSON.parse(globalThis.localStorage?.getItem(KEY)||'null')
  return sanitizeAndVerifySavedProgress(p,MISSION_ORDER)
 }catch{}
 return sanitizeAndVerifySavedProgress(null,MISSION_ORDER)
}
function saveProgress(p){
 try{
  globalThis.localStorage?.setItem(KEY,JSON.stringify(serializeSealedProgress(p,MISSION_ORDER)))
 }catch{}
}

// ---- Geometry helpers -------------------------------------------------------
function rayBox(o,d,limit,mn,mx,r){
 if(mx.x<mn.x||mx.y<mn.y||mx.z<mn.z)return null
 let t0=0,t1=limit,entered=false,nx=0,ny=0,nz=0
 for(let i=0;i<3;i++){
  const k=i===0?'x':i===1?'y':'z',oi=o[k],di=d[k],lo=mn[k]-r,hi=mx[k]+r
  if(abs(di)<1e-9){if(oi<lo||oi>hi)return null;continue}
  let ta=(lo-oi)/di,tb=(hi-oi)/di,s=-1
  if(ta>tb){const q=ta;ta=tb;tb=q;s=1}
  if(ta>t0){t0=ta;entered=true;nx=ny=nz=0;if(i===0)nx=s;else if(i===1)ny=s;else nz=s}
  if(tb<t1)t1=tb
  if(t0>t1)return null
 }
 return entered?{t:t0,n:new V(nx,ny,nz)}:null
}
function rayCyl(o,d,limit,cx,cz,rad,y0,y1){
 const ox=o.x-cx,oz=o.z-cz,a=d.x*d.x+d.z*d.z
 let t=Infinity,n=null
 const c=ox*ox+oz*oz-rad*rad
 if(a>1e-9){
  const b=ox*d.x+oz*d.z,disc=b*b-a*c
  if(c<=0&&o.y>=y0&&o.y<=y1)return null
  if(disc>=0){
   const t0=(-b-sqrt(disc))/a
   if(t0>=0&&t0<=limit){
    const y=o.y+d.y*t0
    if(y>=y0&&y<=y1){t=t0;n=new V(ox+d.x*t0,0,oz+d.z*t0).multiplyScalar(1/rad)}
   }
  }
 }
 if(d.y<0&&o.y>y1){
  const tc=(y1-o.y)/d.y
  if(tc>=0&&tc<t&&tc<=limit){
   const x=ox+d.x*tc,z=oz+d.z*tc
   if(x*x+z*z<=rad*rad){t=tc;n=UP.clone()}
  }
 }
 return n&&t<=limit?{t,n}:null
}
const _sdAb=new V(),_sdAp=new V()
function segDist(a,b,p){
 _sdAb.subVectors(b,a);const l2=_sdAb.lengthSq()
 const t=l2?clamp(_sdAp.subVectors(p,a).dot(_sdAb)/l2,0,1):0
 return _sdAp.copy(a).addScaledVector(_sdAb,t).distanceTo(p)
}

export function makeMissions(scene,hooks){
 const root=new T.Group();root.name='Missions';root.visible=false;scene.add(root)
 const hud=missionHud(hooks.camera)
 const progress=loadProgress()
 const CORE_ASSETS=['demon','cyclops','gargoyle','lurker','brute']
 let assetsOk=typeof document==='undefined',corePromise=null
 function warmCore(){
  if(typeof document==='undefined')return Promise.resolve({})
  if(!corePromise)corePromise=loadMissionAssets(CORE_ASSETS).then(r=>{assetsOk=true;return r})
  return corePromise
 }
 const ready={then:(res,rej)=>warmCore().then(res,rej)}
 function assetsFor(id){
  const m=registry.find(e=>e.id===id)
  if(m?.skipAutoExtras)return [...(m.assets||[])]
  return [...CORE_ASSETS,'scoutTank','mortarTower','teslaTower','spawnPortal',...(m?.assets||[])]
 }
 function hasAssetsFor(id){
  if(typeof document==='undefined')return true
  return assetsFor(id).every(k=>isSettled(k))
 }
 function ensureAssets(id,opts={}){
  if(typeof document==='undefined')return Promise.resolve()
  return loadMissionAssets(assetsFor(id),opts)
 }
 function getDef(id){
  const i=registry.findIndex(e=>e.id===id)
  return i>=0?{def:registry[i],index:i}:null
 }
 function isCompleted(id){
  return progress.completed.includes(id)||Boolean(progress.best[id])
 }
 function isUnlocked(id){
  const i=registry.findIndex(e=>e.id===id)
  if(i<0)return false
  if(progress.cheatUnlocked)return true
  if(i===0)return true
  if(i<progress.unlocked)return true
  const prev=registry[i-1]
  return Boolean(prev&&isCompleted(prev.id))
 }
 function getMissionStatus(id){
  if(isCompleted(id))return 'completed'
  if(isUnlocked(id))return 'unlocked'
  return 'locked'
 }
 function getMissionEntries(){
  return registry.map((m,i)=>{
   const completed=isCompleted(m.id)
   const unlocked=isUnlocked(m.id)
   return {
    id:m.id,
    number:i+1,
    title:m.title,
    location:m.location,
    briefing:m.briefing||'',
    objectives:(m.objectives||[]).filter(o=>!o.hidden).map(o=>({kind:o.kind,text:o.text})),
    locked:!unlocked,
    unlocked,
    completed,
    cheatUnlocked:Boolean(progress.cheatUnlocked),
    status:completed?'completed':unlocked?'unlocked':'locked',
    best:progress.best[m.id]?'Best '+Math.floor(progress.best[m.id].time/60)+':'+String(Math.floor(progress.best[m.id].time%60)).padStart(2,'0'):''
   }
  })
 }
 const player=new V(),chestV=new V()
 const w={
  root,hooks,units:[],solids:[],effects:[],rubble:[],marks:[],objectives:[],nextId:1,floor:0,time:0,
  player,origin:new V(),bounds:{x0:-1e9,x1:1e9,z0:-1e9,z1:1e9},
  pilot:{flying:false,vel:new V(),boost:0,landed:true},
  dormant:false,phase:'',prompt:null,alertLevel:0,stats:null,boss:null,onBossPhase:null
 }
 let def=null,index=0,state='idle',intro=0,end=null,ending=0,blastId=0,aiTick=0
 const bolts=[],puffs=[],decals=[],blasts=new Map(),timers=[]
 // Drifting dust haze around the pilot (a cheap volumetric cue).
 const DN=240,dp=new Float32Array(DN*3),dseed=Float32Array.from({length:DN},()=>random())
 let dust=null
 if(typeof document!=='undefined'){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')
  if(g){const gr=g.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,'rgba(255,240,210,.9)');gr.addColorStop(1,'rgba(255,240,210,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)}
  dust=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(dp,3)),new T.PointsMaterial({map:new T.CanvasTexture(c),color:0xd9c29a,size:3.4,transparent:true,opacity:.2,depthWrite:false,sizeAttenuation:true}))
  dust.frustumCulled=false;dust.visible=false;scene.add(dust)
 }
 const boltMat=color=>new T.MeshBasicMaterial({color,toneMapped:false})

 // ---- World building blocks -------------------------------------------------
 w.addSolid=(x0,y0,z0,x1,y1,z1,o={})=>{
  const s={min:new V(x0,y0,z0),max:new V(x1,y1,z1),walk:o.walk!==false,mesh:o.mesh,ground:!!o.ground,owner:o.owner}
  w.solids.push(s);return s
 }
 w.groundAt=(x,z)=>{
  if(def?.inCity&&hooks.cityGround){
   const g=hooks.cityGround(x,z)
   if(Number.isFinite(g))return g
  }
  return w.floor
 }
 // Unified gravity, falling, crater entry & slope climbing for all ground units (monsters, soldiers, tanks, bosses).
 w.applyGroundPhysics=(u,dt,opts={})=>{
  if(!u||!u.pos)return
  const grav=opts.gravity??28
  const maxStep=opts.maxStep??12
  if(u.vx||u.vz){
   const damp=Math.exp(-6.5*dt)
   u.pos.x+=(u.vx||0)*dt;u.pos.z+=(u.vz||0)*dt
   u.vx=(u.vx||0)*damp;u.vz=(u.vz||0)*damp
   if(abs(u.vx)<.04)u.vx=0
   if(abs(u.vz)<.04)u.vz=0
   w.collide(u.pos,u.radius||.7,u)
  }
  const gy=w.groundAt(u.pos.x,u.pos.z)
  if(!Number.isFinite(u.pos.y))u.pos.y=gy
  if(u.pos.y>gy+.06||(u.vy||0)>0){
   u.vy=max(-48,(u.vy||0)-grav*dt)
   u.pos.y+=u.vy*dt
   if(u.pos.y<=gy){u.pos.y=gy;u.vy=0;u.grounded=true}
   else u.grounded=false
  }else if(u.pos.y<gy){
   const diff=gy-u.pos.y
   u.pos.y=diff>1.5?gy:min(gy,u.pos.y+max(maxStep,diff*14)*dt)
   u.vy=0;u.grounded=true
  }else{
   u.pos.y=gy;u.vy=0;u.grounded=true
  }
 }
 w.at=(x,y,z)=>new V(x,y,z).add(w.origin)
 w.chest=()=>chestV.set(player.x,player.y+1.1,player.z)
 w.later=(sec,fn)=>timers.push({t:sec,fn})
 const _jarvisSpoken=new Set()
 let _jarvisNextT=0
 w.jarvis=(msg,key=null,sec=4.6,force=false)=>{
  if(!msg)return
  if(key&&_jarvisSpoken.has(key))return
  if(!force&&w.time<_jarvisNextT)return
  if(key)_jarvisSpoken.add(key)
  _jarvisNextT=w.time+3.8
  hud?.sayJarvis?.(msg,sec)
  if(typeof window!=='undefined'&&window.speechSynthesis&&!hooks.muted?.()){
   try{
    window.speechSynthesis.cancel()
    const ut=new SpeechSynthesisUtterance(msg)
    ut.rate=1.02;ut.pitch=0.92;ut.volume=0.85
    window.speechSynthesis.speak(ut)
   }catch{}
  }
 }
 w.say=(text,sec=2.4)=>hooks.notify?.(text,sec)
 w.mark=(pos,label,kind)=>{if(w.marks.length<3)w.marks.push({pos,label,kind})}
 w.obj=id=>w.objectives.find(o=>o.id===id)
 w.count=(type,dead=true)=>w.units.filter(u=>u.type===type&&u.alive===!dead).length
 w.alive=type=>w.units.filter(u=>u.alive&&(!type||u.type===type))
 w.progress=(id,n)=>{const o=w.obj(id);if(!o||o.done)return;o.count=clamp(n,0,o.max);if(o.count>=o.max)w.complete(id)}
 w.reveal=id=>{const o=w.obj(id);if(o&&o.hidden){o.hidden=false;if(o.announce!==false)w.say('New objective  /  '+o.text,2.4)}}
 // Helper: ensure any enemy, giant, factory, or server spawns OUTSIDE buildings (or on a real rooftop).
 const _extO=new V(),_extD=new V(0,-1,0),_extH=new V()
 function isSpotClear(x,z,r){
  const gy=w.groundAt(x,z)
  if(def?.inCity&&hooks.cityBlock){
   // Check from sky downward: if roof height is > gy+4, point is inside a building footprint!
   _extO.set(x,240,z)
   const topHit=hooks.cityBlock(_extO,_extD,240-gy-2,0)
   if(topHit&&topHit.point&&topHit.point.y>gy+4)return false
   // Check horizontal clearance in 4 directions around the spawn point
   _extO.set(x,gy+2.2,z)
   for(const [dx,dz] of _D4){
    _extH.set(dx,0,dz)
    const h=hooks.cityBlock(_extO,_extH,r+2.2,0)
    if(h&&h.distance<r+1.6)return false
   }
  }
  return true
 }
 function findExteriorSpot(x,z,r=4){
  if(isSpotClear(x,z,r))return {x,z,y:w.groundAt(x,z)}
  for(let ring=1;ring<=8;ring++){
   const rad=ring*14
   const steps=8+ring*4
   for(let s=0;s<steps;s++){
    const a=s*Math.PI*2/steps
    const tx=clamp(x+cos(a)*rad,w.bounds.x0+20,w.bounds.x1-20)
    const tz=clamp(z+sin(a)*rad,w.bounds.z0+20,w.bounds.z1-20)
    if(isSpotClear(tx,tz,r))return {x:tx,z:tz,y:w.groundAt(tx,tz)}
   }
  }
  return {x,z,y:w.groundAt(x,z)}
 }
 function findRooftopSpot(x,z,r=4){
  if(!def?.inCity||!hooks.cityBlock)return null
  for(let ring=0;ring<=4;ring++){
   const rad=ring*22
   const steps=ring===0?1:8
   for(let s=0;s<steps;s++){
    const a=s*Math.PI*2/steps
    const tx=x+cos(a)*rad,tz=z+sin(a)*rad
    _extO.set(tx,240,tz)
    const hit=hooks.cityBlock(_extO,_extD,230,0)
    if(hit&&hit.point&&hit.normal?.y>.85&&hit.point.y>w.floor+10&&hit.point.y<140){
     return {x:tx,z:tz,y:hit.point.y}
    }
   }
  }
  return null
 }
 w.findExteriorSpot=findExteriorSpot
 w.findRooftopSpot=findRooftopSpot
 w.complete=id=>{
  const o=w.obj(id);if(!o||o.done)return
  o.done=true;o.count=o.max
  if(o.kind==='main'){
   hooks.sound?.click?.()
   w.say('Objective complete  /  '+o.text,2.2)
   const mainRem=w.objectives.filter(x=>x.kind==='main'&&!x.done&&!x.hidden).length
   if(mainRem===0)w.jarvis('Sir, all primary objectives have been completed.','all_main_done',4.5,true)
   else w.jarvis(`Sir, objective complete. ${mainRem} primary ${mainRem===1?'target remains':'targets remain'}.`,'obj_'+id,4.0)
  }else{
   w.say('Bonus complete  /  '+o.text,2.6)
  }
 }
 w.fail=(reason)=>finish(false,reason)

 // line of sight against static world + real Free-Flight City buildings when inCity
 const _losD=new V()
 w.los=(a,b)=>{
  _losD.subVectors(b,a);const l=_losD.length();if(l<.01)return true
  _losD.multiplyScalar(1/l)
  for(const s of w.solids){if(s.ground||s.max.y<a.y-.5&&s.max.y<b.y-.5)continue;if(rayBox(a,_losD,l-.1,s.min,s.max,0))return false}
  if(def?.inCity&&hooks.cityBlock&&hooks.cityBlock(a,_losD,l-.1,0))return false
  return true
 }
 const _colO=new V(),_colD=new V()
 const _D4=[[1,0],[-1,0],[0,1],[0,-1]]
 const _D8=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]
 w.collide=(pos,r,self,hard=false)=>{
  let pushed=false
  const y=pos.y, hSpan=max(1.7,self?.height||2.4)
  for(const s of w.solids){
   if(!s.walk||s.min.y>y+hSpan||s.max.y<y+.3)continue
   const cx=clamp(pos.x,s.min.x,s.max.x),cz=clamp(pos.z,s.min.z,s.max.z)
   let dx=pos.x-cx,dz=pos.z-cz,d2=dx*dx+dz*dz
   if(d2>=r*r)continue
   pushed=true
   if(d2>1e-8){const d=sqrt(d2),k=(r-d)/d;pos.x+=dx*k;pos.z+=dz*k}
   else{
    const l=pos.x-s.min.x,rr=s.max.x-pos.x,t=pos.z-s.min.z,b=s.max.z-pos.z,m=min(l,rr,t,b)
    if(m===l)pos.x=s.min.x-r;else if(m===rr)pos.x=s.max.x+r;else if(m===t)pos.z=s.min.z-r;else pos.z=s.max.z+r
   }
  }
  for(const u of w.units){
   if(u===self||!u.blocks||u.solid||(!u.alive&&!u.wreck))continue
   if(u.type==='barrel'&&self&&(self.type==='tank'||self.type==='apc'))continue
   const dx=pos.x-u.pos.x,dz=pos.z-u.pos.z,d2=dx*dx+dz*dz,rr=r+u.radius
   if(d2>=rr*rr||d2<1e-12)continue
   const d=sqrt(d2)
   pushed=true;const k=(rr-d)/d;pos.x+=dx*k;pos.z+=dz*k
  }
  if(def?.inCity&&hooks.cityBlock){
   // Zero-allocation city building collision: 8-dir for giant/boss units or hard spawns, 4-dir for regular units
   const dirs=(hard||self?.giant||self?.boss)?_D8:_D4
   const hLevels=(hard&&hSpan>4)?[1.1,min(6.5,hSpan*.45)]:[min(2.2,max(1.1,hSpan*.35))]
   for(let li=0;li<hLevels.length;li++){
    _colO.set(pos.x,pos.y+hLevels[li],pos.z)
    for(let di=0;di<dirs.length;di++){
     const dx=dirs[di][0],dz=dirs[di][1]
     _colD.set(dx,0,dz)
     const h=hooks.cityBlock(_colO,_colD,r+.2,0)
     if(h&&h.distance<r+.14){
      const push=r+.16-h.distance
      pos.x-=dx*push;pos.z-=dz*push;_colO.x=pos.x;_colO.z=pos.z;pushed=true
     }
    }
   }
  }
  const b=w.bounds
  pos.x=clamp(pos.x,b.x0,b.x1);pos.z=clamp(pos.z,b.z0,b.z1)
  return pushed
 }
 w.attackEnvironment=(pt,radius,dmg,dir)=>{
  if(def?.inCity&&hooks.cityDamage){
   hooks.cityDamage(pt,max(3.2,radius),dir||new V(0,-1,0))
  }
  for(const u of w.units){
   if(!u.alive||u.type!=='server')continue
   if(u.pos.distanceTo(pt)<=radius+u.radius+1.5){
    u.hp=max(0,u.hp-dmg)
    u.flash=1
    if(u.hp<=0&&u.alive){u.alive=false;u.onDeath?.()}
   }
  }
 }
 w.noise=(p,radius,src)=>{
  for(const u of w.units){
   if(!u.alive||u.type!=='soldier'||u===src||u.state==='engage'&&src?.state!=='engage')continue
   if(u.state==='engage')continue
   if(hypot(u.pos.x-p.x,u.pos.z-p.z)<radius){u.state='alert';u.alertT=7;if(u.last)u.last.copy(player);else u.last=player.clone();u.aggro=max(u.aggro||0,.7)}
  }
 }

  // ---- Visual effects owned by the mission world (pooled, device-capped, zero GPU leaks) ----
  const isMobEnv=()=>typeof navigator!=='undefined'&&(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent||'')||(navigator.maxTouchPoints>1&&globalThis.innerWidth<1024))
  const puffGeo=new T.SphereGeometry(1,10,8),discGeo=new T.CircleGeometry(1,24).rotateX(-Math.PI/2)
  const boltCoreGeo=new T.SphereGeometry(.42,10,8),boltHaloGeo=new T.SphereGeometry(.78,10,8)
  const boltTailGeo=new T.ConeGeometry(.48,2.2,8).rotateX(-Math.PI/2),boltBoxGeo=new T.BoxGeometry(.07,.07,1.3)
  const scorchMat=new T.MeshBasicMaterial({color:0x0b0a09,transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  let blastsThisFrame=0
  function puff(p,size,color,life,rise=0,emissive=false){
   const maxPuffs=isMobEnv()?42:110
   let q=puffs.find(s=>!s.live)
   if(!q){
    if(puffs.length>=maxPuffs)return
    const m=emissive?new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false}):new T.MeshBasicMaterial({color,transparent:true,depthWrite:false})
    const mesh=new T.Mesh(puffGeo,m);mesh.userData.clonedMats=true
    q={mesh,live:false};puffs.push(q);root.add(mesh)
   }
   Object.assign(q,{live:true,t:0,life,size,rise})
   q.mesh.material.color.setHex(color);q.mesh.position.copy(p);q.mesh.visible=true
   return q
  }
  w.dust=p=>{if(random()<.5)puff(p,1.4+random()*.8,0xb59f78,1.1,.9)}
  w.scorch=(p,r)=>{
   const maxDecals=isMobEnv()?18:36
   let m
   if(decals.length>=maxDecals){
    m=decals.shift()
   }else{
    m=new T.Mesh(discGeo,scorchMat)
    root.add(m)
   }
   m.position.set(p.x,w.groundAt(p.x,p.z)+.05,p.z);m.scale.setScalar(r);m.rotation.y=random()*6;m.visible=true
   decals.push(m)
  }

 // ---- Damage ---------------------------------------------------------------------
 function kill(u,info){
  if(!u||u._destroyed)return
  u._destroyed=true
  u.alive=false;u.hp=0;u.deadAge=0
  if(u.team!=='ally'){
   if(u.type==='soldier'||u.type==='drone'||u.type==='turret'||u.type==='battlesuit'||u.type==='dragon'){
    w.stats.kills++
    if(info?.blastId)blasts.set(info.blastId,(blasts.get(info.blastId)||0)+1)
   }else if(u.type==='apc'||u.type==='convoy'||u.type==='gunship'||u.type==='jet'||u.type==='submarine'||u.type==='fortress')w.stats.vehicles++
   else if(u.type==='depot'||u.type==='factory'||u.type==='silo'||u.type==='reactor'||u.type==='jammer')w.stats.depots++
  }
  u.onDeath?.(info)
  def?.onKill?.(w,u,info)
 }
 w.hurtUnit=(u,amount,info={})=>{
  if(!u.alive||u.invuln||state==='complete'||state==='failed')return 0
  const k=info.exactDamage?(u.type==='cannon'&&u.shielded?.08:1):(u.armor?u.armor(info,u):1)
  const a=info.exactDamage?amount*k:amount*k*(info.blast&&!u.armor?u.blastMul:info.blast&&u.armor?u.blastMul:1)
  u.hp=max(0,u.hp-a);u.flash=1
  if(info.point&&hooks.fx&&!info.blast){hooks.fx.flash(info.point,k<.5?0x9ab0c0:0xffb060,k<.5?.8:1.1,.06)}
  if(k<.45&&info.point&&u.boss&&u.type==='tank'&&w.time-(u.deflectT||-9)>2.5){u.deflectT=w.time;w.say('Armor deflects  /  Flank the tank',1.2)}
  if(u.hp>0)u.onHit?.(info)
  else kill(u,info)
  return a
 }
 // Player weapons arrive here from breakAt. A shot that hits a unit carries it
 // in `contact`; area attacks hit everything inside the radius.
 function strike(point,r,dir,contact,sustained){
  if(state!=='active'&&state!=='intro')return 0
  let n=0
  const direct=sustained?12*(r/5.15):25*(r/3.88)
  const area=sustained?6*(r/2.4):30*(r/4)
  const cu=contact?.unit
  if(cu&&cu.alive&&cu.team!=='ally'){w.hurtUnit(cu,direct,{point,dir,source:'player'});n++}
  for(const u of w.units){
   if(!u.alive||u===cu||u.team==='ally')continue
   if(contact&&!sustained&&!cu&&r>3)continue
   const g=gap(u,point)
   if(g>r*(contact?.35:.8))continue
   w.hurtUnit(u,area*(1-g/(r+.01)*.5),{point,dir,source:'player'});n++
  }
  if(n){w.noise(player,38,null)}
  return n
 }
 function gap(u,p){
  if(u.shape==='box'){
   const dx=max(u.min.x-p.x,0,p.x-u.max.x),dy=max(u.min.y-p.y,0,p.y-u.max.y),dz=max(u.min.z-p.z,0,p.z-u.max.z)
   return hypot(dx,dy,dz)
  }
  const h=max(0,hypot(p.x-u.pos.x,p.z-u.pos.z)-u.radius)
  const v=max(0,u.pos.y-p.y,p.y-(u.pos.y+u.height))
  return hypot(h,v)
 }
 w.gap=gap
 w.explode=(p,radius,dmg,o={})=>{
  if(o.delay){w.later(o.delay,()=>w.explode(p,radius,dmg,{...o,delay:0}));return}
  const id=++blastId;blasts.set(id,0)
  const mob=isMobEnv()
  const maxVfxPerFrame=mob?3:5
  blastsThisFrame++
  if(blastsThisFrame<=maxVfxPerFrame){
   hooks.fx?.flash(p,0xff9a3c,radius*.55,.32);hooks.fx?.wave(p,radius)
   hooks.boom?.(p,UP,max(1.2,radius/5));hooks.sound?.impact?.(true)
   hooks.kick?.(.14*min(1,40/max(8,p.distanceTo(player))),.22)
   const fireN=mob?2:4,smokeN=mob?2:3
   for(let i=0;i<fireN;i++)puff(new V(p.x+(random()-.5)*radius*.4,p.y+random()*radius*.2,p.z+(random()-.5)*radius*.4),radius*(.35+random()*.25),0xff9a2a,.55,radius*.5,true)
   for(let i=0;i<smokeN;i++)puff(new V(p.x+(random()-.5)*radius*.4,p.y+1,p.z+(random()-.5)*radius*.4),radius*(.4+random()*.3),0x2a2522,2.4,radius*.9)
  }else{
   // Throttle excess chain-reaction VFX in the same frame so GPU never spikes while damage still applies!
   hooks.fx?.flash(p,0xff9a3c,radius*.4,.18)
  }
  for(const u of w.units){
   if(!u.alive||u===o.skip)continue
   if(o.source==='player'&&u.team==='ally')continue
   const g=gap(u,p)
   if(g>radius)continue
   const f=1-g/radius
   w.hurtUnit(u,dmg*(.3+.7*f),{point:p.clone(),blast:true,blastId:id,source:o.source})
   if(u.alive&&(u.type==='soldier'||u.type==='loki')&&!u.solid){
    const dx=u.pos.x-p.x,dz=u.pos.z-p.z,l=hypot(dx,dz)||1
    const kb=(u.boss?4.5:11.5)*f
    u.vx=(u.vx||0)+(dx/l)*kb;u.vz=(u.vz||0)+(dz/l)*kb
    if(!u.boss)u.vy=max(u.vy||0,4.5*f)
   }
   if(u.type==='barrel'&&!u.alive)u.fuse=.07+g*.018
  }
  const d=p.distanceTo(chestV.set(player.x,player.y+1,player.z))
  if(d<radius*1.05&&o.player!==0){
   const dir=new V().subVectors(chestV,p).normalize()
   const loss=hooks.hurt?.(Math.max(1,Math.round((o.player??dmg*.3)*(1-d/(radius*1.05)))),dir)
   if(loss)w.stats.damage+=loss
  }
  w.later(.02,()=>{
   const kills=blasts.get(id)||0
   blasts.delete(id)
   w.stats.bestBlast=max(w.stats.bestBlast,kills)
   if(kills>0)def?.onBlast?.(w,{kills,radius,source:o.source})
  })
 }

 // ---- Projectiles (pooled shared geometries + zero leak cleanup) ---
 w.fireBolt=(origin,dir,o)=>{
  let b=bolts.find(q=>!q.live&&q.shell===!!o.shell)
  if(!b){
   const maxBolts=isMobEnv()?48:96
   if(bolts.length>=maxBolts)return
   let mesh
   if(o.shell){
    mesh=new T.Group()
    const core=new T.Mesh(boltCoreGeo,boltMat(0xfff0a8));core.userData.clonedMats=true
    const halo=new T.Mesh(boltHaloGeo,new T.MeshBasicMaterial({color:o.color||0xff5a12,transparent:true,opacity:.72,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));halo.userData.clonedMats=true
    const tail=new T.Mesh(boltTailGeo,new T.MeshBasicMaterial({color:0xff7a18,transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));tail.userData.clonedMats=true
    tail.position.z=-1.1
    mesh.add(core,halo,tail)
    mesh.userData.haloMat=halo.material
   }else{
    mesh=new T.Mesh(boltBoxGeo,boltMat(o.color));mesh.userData.clonedMats=true
   }
   b={mesh,live:false,shell:!!o.shell,from:new V(),pos:new V(),vel:new V()};bolts.push(b);root.add(mesh)
  }
  if(b.shell&&b.mesh.userData.haloMat)b.mesh.userData.haloMat.color.setHex(o.color||0xff5a12)
  else if(b.mesh.material)b.mesh.material.color.setHex(o.color)
  b.live=true;b.age=0;b.life=o.life||2.2;b.dmg=o.dmg;b.owner=o.owner;b.blast=o.blast;b.source=o.source||null;b.team=o.team||o.owner?.team||'enemy'
  b.pos.copy(origin);b.vel.copy(dir).multiplyScalar(o.speed)
  b.mesh.visible=true;b.mesh.position.copy(origin)
  b.mesh.lookAt(origin.x+dir.x,origin.y+dir.y,origin.z+dir.z)
  return b
 }
 const _bDir=new V(),_bA=new V(),_bE=new V(),_bP=new V()
 function updateBolts(dt){
  for(const b of bolts){
   if(!b.live)continue
   b.age+=dt
   const step=b.vel.length()*dt
   _bDir.copy(b.vel).normalize()
   _bA.copy(b.pos);_bE.copy(_bA).addScaledVector(_bDir,step)
   let hit=null,hitUnit=null,t=step
   for(const s of w.solids){
    if(s.owner&&s.owner===b.owner)continue
    const h=rayBox(_bA,_bDir,t,s.min,s.max,.04);if(h&&h.t<t){t=h.t;hit=h;hitUnit=null}
   }
   for(const u of w.units){
    if(u===b.owner||(!u.alive&&!u.wreck))continue
    if(!u.blocks&&!(u.alive&&u.team!==b.team))continue
    if(u.solid&&u.team===b.team)continue
    let h=null
    if(u.shape==='box')h=rayBox(_bA,_bDir,t,u.min,u.max,.08)
    else h=rayCyl(_bA,_bDir,t,u.pos.x,u.pos.z,u.radius+.08,u.pos.y,u.pos.y+u.height)
    if(h&&h.t<t){t=h.t;hit=h;hitUnit=u}
   }
   // REALISTIC BUILDING COVER: enemy projectiles collide with solid city buildings and CANNOT shoot through walls!
   let hitCity=null
   if(def?.inCity&&hooks.cityBlock){
    const ch=hooks.cityBlock(_bA,_bDir,t,0)
    if(ch&&ch.distance<t){
     t=ch.distance
     hit={t:ch.distance,n:ch.normal||UP}
     hitCity=ch
     hitUnit=null
    }
   }
   // The pilot is a vertical capsule (allied bolts never harm the pilot, and solid walls block damage!).
   const near=b.team==='ally'?Infinity:segDist(_bA,_bE,chestV.set(player.x,player.y+1,player.z))
   const hitPlayer=near<(b.shell?1.5:.62)&&!(hit&&hit.t<=step)
   if(hitPlayer){
    b.live=false;b.mesh.visible=false
    const sh=w.s?.shieldT>0?.28:1
    if(b.shell)w.explode(chestV.clone(),b.blast.r,b.blast.dmg,{source:'shell',player:Math.round((b.blast.player??18)*sh)})
    else{
     const loss=hooks.hurt?.(Math.max(1,Math.round(b.dmg*sh)),_bDir);if(loss)w.stats.damage+=loss
     hooks.fx?.flash(chestV,w.s?.shieldT>0?0x4cf0ff:0xff5421,1,.08)
    }
    continue
   }
   if(hit){
    _bP.copy(_bA).addScaledVector(_bDir,t)
    b.live=false;b.mesh.visible=false
    if(hitCity&&hooks.cityDamage){
     // Repeated enemy fire damages the building wall, carving an actual visible opening over time!
     hooks.cityDamage(_bP,b.shell?Math.max(3.8,b.blast.r*0.7):2.1,_bDir)
     hooks.fx?.hit?.(_bP,hit.n,.35)
    }
    if(b.shell)w.explode(_bP.clone(),b.blast.r,b.blast.dmg,{source:b.source||(b.team==='ally'?'ally':'shell'),player:b.team==='ally'?0:b.blast.player})
    else if(!hitCity){
     if(hitUnit&&hitUnit.alive&&hitUnit.team!==b.team)w.hurtUnit(hitUnit,b.dmg,{point:_bP.clone(),dir:_bDir.clone(),source:b.team})
     hooks.fx?.hit?.(_bP,hit.n,.25)
    }
    continue
   }
   b.pos.copy(_bE);b.mesh.position.copy(_bE)
   b.mesh.lookAt(_bE.x+_bDir.x,_bE.y+_bDir.y,_bE.z+_bDir.z)
   if(b.age>b.life){
    b.live=false;b.mesh.visible=false
    if(b.shell)w.explode(_bE.clone(),b.blast.r,b.blast.dmg,{source:'shell',player:b.blast.player})
   }
  }
 }

 // ---- Ray casting for player weapons and the capsule sweep -----------------------------
 function ray(o,d,limit=Infinity,r=0,body=false){
  if(state==='idle'||!root.visible)return null
  let best=null,t=limit
  for(const s of w.solids){
   if(s.mesh&&s.mesh.visible===false)continue
   let h=rayBox(o,d,t,s.min,s.max,r)
   if(!h&&body&&s.ground&&d.y<0&&o.x>=s.min.x-r&&o.x<=s.max.x+r&&o.z>=s.min.z-r&&o.z<=s.max.z+r&&o.y<=s.max.y+r&&o.y>=s.max.y+r-.15)h={t:0,n:UP.clone()}
   if(h&&h.t<=t){t=h.t;best={distance:h.t,normal:h.n,solid:s}}
  }
  for(const u of w.units){
   if(u.group?.visible===false||(body&&u.solid))continue
   const alive=u.alive
   let h=null
   if(u.shape==='box'){if(!alive)continue;h=rayBox(o,d,t+.02,u.min,u.max,r)}
   else if(body){if(!u.blocks||(!alive&&!u.wreck))continue;h=rayCyl(o,d,t,u.pos.x,u.pos.z,u.radius+r,u.pos.y-r,u.pos.y+u.height+r)}
   else{
    if(!alive&&!(u.blocks&&u.wreck))continue
    h=rayCyl(o,d,t+.02,u.pos.x,u.pos.z,u.radius+r,u.pos.y-r,u.pos.y+u.height+r)
   }
   if(h&&h.t<=t+.02){t=min(t,h.t);best={distance:h.t,normal:h.n,unit:alive&&!body?u:undefined}}
  }
  if(!best)return null
  best.point=o.clone().addScaledVector(d,best.distance)
  return best
 }
 function target(from,dir,len,cone=.52){
  if(state!=='active')return null
  let best=null,score=-Infinity
  for(const u of w.units){
   if(!u.alive||u.team==='ally'||!(u.targetable||u.type==='soldier'||u.type==='apc'||u.type==='tank'))continue
   const to=new V(u.pos.x,u.pos.y+u.height*.55,u.pos.z).sub(from),dist=to.length()
   if(dist>len||dist<.01)continue
   const dot=to.multiplyScalar(1/dist).dot(dir),s=dot*.7+.3*(1-dist/len)
   if(dot<cone||s<=score)continue
   if(!w.los(from,new V(u.pos.x,u.pos.y+u.height*.55,u.pos.z)))continue
   best=new V(u.pos.x,u.pos.y+u.height*.55,u.pos.z);score=s
  }
  return best
 }

 // ---- Lifecycle -------------------------------------------------------------------------
 function wipe(){
  def?.cleanup?.(w)
  try{w._autoDestruction?.dispose?.()}catch{}
  if(w.destruction&&w.destruction!==w._autoDestruction){try{w.destruction?.dispose?.()}catch{}}
  for(const u of w.units){
   if(u.mixer){
    try{u.mixer.stopAllAction();if(u.model)u.mixer.uncacheRoot(u.model)}catch{}
   }
  }
  // Dispose per-mission cloned materials & disposable geometries (meshes + points) to prevent mobile GPU leaks!
  root.traverse(o=>{
   if(o.isMesh||o.isPoints){
    if(o.userData?.clonedMats){
     for(const m of [].concat(o.material||[]))m?.dispose?.()
    }
    if(o.geometry&&!o.userData?.sharedTemplateGeo&&o.geometry!==puffGeo&&o.geometry!==discGeo&&o.geometry!==boltCoreGeo&&o.geometry!==boltHaloGeo&&o.geometry!==boltTailGeo&&o.geometry!==boltBoxGeo){
     if(o.geometry.userData?.disposable)o.geometry.dispose()
    }
   }
  })
  root.clear()
  w.units.length=w.solids.length=w.effects.length=w.rubble.length=w.marks.length=w.objectives.length=0
  if(w._blazes)w._blazes.length=0
  bolts.length=puffs.length=decals.length=timers.length=0
  blasts.clear();blastsThisFrame=0
  _jarvisSpoken.clear();_jarvisNextT=0
  if(typeof window!=='undefined'&&window.speechSynthesis){try{window.speechSynthesis.cancel()}catch{}}
  w.boss=null;w.prompt=null;w.phase='';w.dormant=false;w.onBossPhase=null;w.destruction=null;w._autoDestruction=null;w._mainBeacon=null
 }
 function start(id,opts={}){
  const i=registry.findIndex(m=>m.id===id);if(i<0)return null
  wipe()
  def=registry[i];index=i;state='intro';end=null;ending=0;blastId=0
  w.time=0;w.nextId=1
  w.stats={kills:0,vehicles:0,depots:0,damage:0,bestBlast:0,time:0}
  w.origin.set(...def.origin)
  w.floor=w.origin.y
  w.selectedHeroId=opts.heroId||'ironman'
  w.selectedHeroName=opts.heroName||'Iron Man'
  w.objectives=def.objectives.map(o=>({count:0,max:1,hidden:false,...o,done:false,failed:false}))
  root.visible=true
  const spawn=def.build(w)
  // Global Gemini AI Tactical Director active across ALL 13 missions (low-frequency 12s cycle, zero per-frame lag!)
  if(!w.director){
   w.director=createGeminiDirector({onCallout:msg=>w.say?.(msg,2.6)})
  }
  // Spawn 2-3 Building-Sized Giant Monster Titans (16.2 - 18.8m tall, power 70-100+) in EVERY mission!
  // Reuses already-loaded mission monster models so zero extra VRAM or load time is added.
  if(!def.skipAutoExtras){
   const GIANT_POOL=[
    ['forestGolem','Colossus Golem Titan'],
    ['hellforged','Infernal Behemoth Titan'],
    ['malgorath','Hellfire Colossus Titan'],
    ['doomreaver','Gilded Doomreaver Titan'],
    ['ignaroth','Molten Behemoth Titan'],
    ['rhaum','Hellforged Titan'],
    ['ironvex','Bronze Colossus Titan'],
    ['cyclops','Cyclops Dread Titan'],
    ['brute','Lava Behemoth Titan'],
    ['umbraxon','Thornborn Titan'],
    ['flameBull','Infernal Beast Titan'],
    ['voidNemesis','Abyssal Titan'],
    ['demon','Horned Dread Titan'],
    ['gargoyle','Stone Gargoyle Titan'],
    ['lurker','Deep Lurker Titan']
   ].filter(([k])=>monsterReady(k))
   if(GIANT_POOL.length){
    const isAoU=def.id==='age_of_ultron'
    const count=isAoU?7:(i<4?2:3)
    const basePos=spawn?.pos||w.origin
    const yaw0=spawn?.yaw||0
    const fwdX=-Math.sin(yaw0),fwdZ=-Math.cos(yaw0)
    const sideX=Math.cos(yaw0),sideZ=-Math.sin(yaw0)
    const slots=isAoU?[
     {f:58,s:-26,h:17.8},
     {f:76,s:28,h:18.6},
     {f:104,s:0,h:19.6},
     {f:84,s:-74,h:16.8},
     {f:92,s:76,h:17.2},
     {f:132,s:-44,h:16.4},
     {f:138,s:46,h:20.2}
    ]:[
     {f:68,s:-26,h:16.2},
     {f:88,s:28,h:17.6},
     {f:114,s:0,h:18.8}
    ]
    const baseHp=80
    const baseDmg=isAoU?24:Math.min(30,22+Math.floor(i*0.6))
    for(let g=0;g<count;g++){
     const [gk,gname]=GIANT_POOL[(isAoU?g:(i*2+g))%GIANT_POOL.length]
     const sl=slots[g]
     const gx=basePos.x+fwdX*sl.f+sideX*sl.s
     const gz=basePos.z+fwdZ*sl.f+sideZ*sl.s
     const spot=findExteriorSpot(gx,gz,4.5)
     const placed=giantMonster(w,gk,spot.x,spot.z,{name:gname,hp:baseHp,targetHeight:sl.h,dmg:baseDmg+Math.min(6,g*2)})
     if(placed?.pos){
      placed.pos.y=spot.y
      if(placed.group)placed.group.position.copy(placed.pos)
     }
    }
   }
  }
  if(def.inCity&&!w.destruction&&typeof document!=='undefined'){
   const cx=spawn?.pos?.x??w.origin.x,cz=spawn?.pos?.z??w.origin.z
   const autoD=createBattlefieldDestruction(w,{cityGround:hooks.cityGround,breakAt:hooks.breakAt,debris:hooks.debris})
   autoD.seedInitialStreetDamage([{x:cx,z:cz-32},{x:cx-58,z:cz-64},{x:cx+58,z:cz-64}])
   w.destruction=autoD;w._autoDestruction=autoD
  }
  // Place destructible military tanks (real 3D tank GLBs) & destructible enemy server/defense installations
  // (mortar-tower.glb, tesla-tower.glb, enemy-spawn-portal.glb) with live mission objective tracking!
  if(!def.skipAutoExtras){
   const basePos=spawn?.pos||w.origin
   const yaw0=spawn?.yaw||0
   const fwdX=-sin(yaw0),fwdZ=-cos(yaw0)
   const sideX=cos(yaw0),sideZ=-sin(yaw0)
   const existingTanks=w.units.filter(u=>u.type==='apc'||u.type==='tank').length
   const needTanks=max(0,2-existingTanks)
   for(let tk=0;tk<needTanks;tk++){
    const fDist=46+tk*26,sOff=tk%2?-18:20
    const tx=basePos.x+fwdX*fDist+sideX*sOff
    const tz=basePos.z+fwdZ*fDist+sideZ*sOff
    apc(w,tx,tz,{yaw:yaw0+Math.PI,name:'Armored Battle Tank'})
   }
   const structDefs=[
    ['teslaTower',135,-120],
    ['mortarTower',-145,110],
    ['spawnPortal',165,145]
   ]
   for(const [skind,fDist,sOff] of structDefs){
    const rawX=basePos.x+fwdX*fDist+sideX*sOff
    const rawZ=basePos.z+fwdZ*fDist+sideZ*sOff
    // Place mortarTower on an actual rooftop when available; keep servers outside buildings!
    const roof=skind==='mortarTower'?findRooftopSpot(rawX,rawZ,5.5):null
    const spot=roof||findExteriorSpot(rawX,rawZ,6.5)
    const srv=enemyStructure(w,skind,spot.x,spot.z,{yaw:yaw0+Math.PI,objective:'servers'})
    if(srv?.pos){
     srv.pos.set(spot.x,spot.y,spot.z)
     if(roof)srv.onRooftop=true
     if(srv.group)srv.group.position.copy(srv.pos)
     const prevDeath=srv.onDeath
     srv.onDeath=()=>{
      prevDeath?.()
      const rem=w.units.filter(u=>u.alive&&u.type==='server').length
      if(rem>0)w.jarvis(`Sir, server installation destroyed. ${rem} ${rem===1?'target remains':'targets remain'}.`,null,3.8,true)
      else w.jarvis('Sir, all enemy server installations are offline.', 'servers_clear',4.2,true)
     }
    }
   }
   if(!w.obj('servers')){
    w.objectives.push({id:'servers',kind:'side',text:'Destroy enemy server & defense installations',count:0,max:structDefs.length,hidden:false,done:false,failed:false})
   }
   // Reinforce EVERY mission with additional bigger enemies spread across multiple battlefield zones!
   const extraCount=def.id==='age_of_ultron'?12:(6+min(6,i))
   const monKinds=['demon','nyxarion','auric','flameBull','umbraxon','cyclops','gargoyle','lurker','brute'].filter(k=>monsterReady(k))
   const zones=[
    [34,-18],[44,18],[58,-28],[66,24],[82,-16],[94,16],
    [40,-38],[54,36],[74,-34],[88,32],[104,-20],[112,20]
   ]
   for(let e=0;e<extraCount;e++){
    const [fDist,sOff]=zones[e%zones.length]
    const exRaw=basePos.x+fwdX*fDist+sideX*sOff
    const ezRaw=basePos.z+fwdZ*fDist+sideZ*sOff
    const spot=findExteriorSpot(exRaw,ezRaw,4.5)
    const placed=monKinds.length&&(e%2===0)
     ?monster(w,monKinds[(i+e)%monKinds.length],spot.x,spot.z,{yaw:yaw0+Math.PI})
     :soldier(w,spot.x,spot.z,{role:e%3===0?'heavy':'rifle',yaw:yaw0+Math.PI})
    if(placed?.pos){
     placed.pos.y=spot.y
     if(placed.group)placed.group.position.copy(placed.pos)
    }
   }
  }
  // Global Exterior & Structure Separation Sanitizer: guarantees NO enemy/server/defense starts inside buildings or overlaps!
  if(def.inCity&&hooks.cityBlock){
   const placedMajors=[]
   for(const u of w.units){
    if(!u||!u.pos||u.flying||u.onRooftop||u.team==='ally')continue
    const isMajor=u.type==='server'||u.type==='factory'||u.type==='silo'||u.type==='reactor'||u.type==='jammer'
    const isTurret=u.type==='turret'
    let spot=null
    if(isTurret){
     if(!isSpotClear(u.pos.x,u.pos.z,3.5)){
      const roof=findRooftopSpot(u.pos.x,u.pos.z,3.5)
      if(roof){spot=roof;u.onRooftop=true}
      else spot=findExteriorSpot(u.pos.x,u.pos.z,4)
     }
    }else if(isMajor){
     let tooClose=false
     for(const p of placedMajors){
      if(hypot(u.pos.x-p.x,u.pos.z-p.z)<28){tooClose=true;break}
     }
     if(tooClose||!isSpotClear(u.pos.x,u.pos.z,max(4.5,u.radius||4.5))){
      for(let tries=0;tries<10;tries++){
       const ang=tries*0.95+(u.id||0)*0.7
       const d=34+tries*16
       const cand=findExteriorSpot(u.pos.x+cos(ang)*d,u.pos.z+sin(ang)*d,max(4.5,u.radius||4.5))
       if(placedMajors.every(p=>hypot(cand.x-p.x,cand.z-p.z)>=28)){spot=cand;break}
      }
     }
     placedMajors.push(spot||{x:u.pos.x,z:u.pos.z})
    }else if(u.type==='soldier'||u.type==='apc'||u.type==='tank'){
     if(!isSpotClear(u.pos.x,u.pos.z,max(2.5,u.radius||2.5))){
      spot=findExteriorSpot(u.pos.x,u.pos.z,max(3.0,u.radius||3.0))
     }
    }
    if(spot){
     u.pos.set(spot.x,spot.y??w.groundAt(spot.x,spot.z),spot.z)
     if(u.group)u.group.position.copy(u.pos)
    }
   }
  }
  w.checkpoint=spawn
  intro=opts.quick?2.6:def.introSeconds
  w.dormant=true
  hud?.begin(def,i)
  hooks.notify?.('Mission '+String(i+1).padStart(2,'0')+'  /  '+def.title,3.2)
  return spawn
 }
 function finish(success,reason){
  if(state==='complete'||state==='failed')return
  state=success?'complete':'failed'
  w.stats.time=w.time
  const secondary=w.objectives.filter(o=>o.kind==='side'),got=secondary.filter(o=>o.done).length
  const nextDef=registry[index+1]||null
  let unlockedNext=null
  if(success){
   const wasNextLocked=nextDef?!isUnlocked(nextDef.id):false
   const prev=progress.best[def.id]
   const best={time:prev?min(prev.time,w.time):w.time,side:prev?max(prev.side,got):got}
   progress.best[def.id]=best
   if(!progress.completed.includes(def.id))progress.completed.push(def.id)
   if(nextDef)progress.unlocked=max(progress.unlocked,min(registry.length,index+2))
   saveProgress(progress)
   syncCompletionWithBackend({
    missionId:def.id,
    durationSec:w.time,
    kills:w.stats.kills,
    damageTaken:w.stats.damage,
    token:progress.token
   }).then(res=>{
    if(res?.ok&&res.token){progress.token=res.token;saveProgress(progress)}
   })
   if(nextDef&&wasNextLocked){
    unlockedNext={number:index+2,id:nextDef.id,title:nextDef.title}
   }
  }
  const t=Math.floor(w.time)
  const rows=[['Time',Math.floor(t/60)+':'+String(t%60).padStart(2,'0')],['Enemies eliminated',w.stats.kills],['Vehicles destroyed',w.stats.vehicles]]
  if(def.statRows)rows.push(...def.statRows(w))
  rows.push(['Bonus objectives',got+' / '+secondary.length],['Damage taken',Math.round(w.stats.damage)])
  const buttons=[]
  if(success&&nextDef)buttons.push({label:'Next mission  /  '+nextDef.title,primary:true,run:()=>hooks.launch?.(nextDef.id)})
  buttons.push({label:success?'Replay mission':'Retry mission',primary:!success||!nextDef,run:()=>hooks.launch?.(def.id)})
  buttons.push({label:'Return to Hangar',run:()=>hooks.hangar?.()})
  buttons.push({label:'Main menu',run:()=>hooks.exit?.()})
  const story=MISSION_STORY[def.id]
  const failWhy=!success
   ?(reason||'Mission objective failed.')+'  Incomplete primary targets: '+(w.objectives.filter(o=>o.kind==='main'&&!o.done&&!o.hidden).map(o=>`${o.text} (${o.count}/${o.max})`).join(', ')||'Check mission timer or protected asset.')
   :''
  if(success&&story?.outro)w.jarvis(story.outro,'outro_'+def.id,5.2,true)
  else if(!success)w.jarvis('Sir, mission failed. '+(reason||'A critical objective was lost.'),'fail_'+def.id,5.0,true)
  end={success,title:def.title,stats:rows,note:success?(story?.outro||def.outro||''):failWhy,unlockedNext,buttons}
  hud?.finish(end,buttons)
  if(success){
   const banner=unlockedNext
    ?`MISSION COMPLETED  /  NEW MISSION UNLOCKED: Mission ${String(unlockedNext.number).padStart(2,'0')} — ${unlockedNext.title}`
    :'MISSION COMPLETED'
   hooks.notify?.(banner,4.2)
  }else{
   hooks.notify?.('Mission failed',3)
  }
  if(hud?.open)openSelect()
  w.prompt=null;w.marks.length=0
  if(success&&typeof document!=='undefined')document.exitPointerLock?.()
 }
 function update(dt,pos,pilot){
  if(state==='idle')return
  blastsThisFrame=0
  dt=min(dt,.05)
  player.copy(pos)
  if(pilot){w.pilot.flying=!!pilot.flying;w.pilot.boost=pilot.boost||0;w.pilot.landed=pilot.landed!==false;if(pilot.vel)w.pilot.vel.copy(pilot.vel)}
  w.time+=dt
  w.marks.length=0
  const over=state==='complete'||state==='failed'
   const story=MISSION_STORY[def.id]
   if(state==='intro'){
    intro-=dt
    if(intro<=0){
     state='active';w.dormant=false;def.onStart?.(w)
     const mainTxt=w.objectives.find(o=>o.kind==='main'&&!o.hidden)?.text||def.title
     const lead=story?.intro||`Sir, ${def.title} is live. Primary objective: ${mainTxt}. Follow the red pulsing target icon.`
     w.jarvis(lead,'mission_start',6.5,true)
    }
   }
  if(!over){
   aiTick++
   for(const u of w.units){
    if(!u.update)continue
    if(u.alive&&u.pos&&u.grounded!==false&&!u.vy){
     const d2=(u.pos.x-player.x)**2+(u.pos.z-player.z)**2
     if(!u.boss){
      if(d2>150*150){if(((aiTick+u.id)&3)!==0)continue;try{u.update(dt*4)}catch(err){console.warn('[Mission] Unit update recovered:',err)}continue}
      if(d2>75*75){if(((aiTick+u.id)&1)!==0)continue;try{u.update(dt*2)}catch(err){console.warn('[Mission] Unit update recovered:',err)}continue}
     }else if(d2>140*140&&u.act!=='attack'){
      if(((aiTick+u.id)&1)!==0)continue;try{u.update(dt*2)}catch(err){console.warn('[Mission] Unit update recovered:',err)}continue
     }
    }
    try{u.update(dt)}catch(err){console.warn('[Mission] Unit update recovered:',err)}
    if((u.type==='barrel'||u.type==='depot')&&u.alive&&u.pos){
     const gy=w.groundAt(u.pos.x,u.pos.z)
     if(u.pos.y>gy+.08||(u.vy||0)>0){
      u.vy=max(-42,(u.vy||0)-26*dt)
      u.pos.y=max(gy,u.pos.y+u.vy*dt)
      if(u.pos.y<=gy)u.vy=0
      if(u.group)u.group.position.y=u.pos.y
     }
    }
   }
   // Ground-settle any mission solid/prop left floating over a newly blasted crater!
   if((aiTick&3)===0&&w.solids.length){
    for(const s of w.solids){
     if(s.ground||!s.mesh||s.mesh.visible===false||s.min.y>w.floor+1.2)continue
     const cx=(s.min.x+s.max.x)*.5,cz=(s.min.z+s.max.z)*.5
     const gy=w.groundAt(cx,cz)
     if(s.min.y>gy+.12||(s._vy||0)<0){
      s._vy=max(-42,(s._vy||0)-26*(dt*4))
      const dy=max(gy-s.min.y,s._vy*(dt*4))
      s.min.y+=dy;s.max.y+=dy;s.mesh.position.y+=dy
      if(s.min.y<=gy+.02)s._vy=0
     }
    }
   }
   try{def.update?.(w,dt)}catch(err){console.warn('[Mission] Script update recovered:',err)}
   try{if(def.id!=='age_of_ultron')w.director?.update(dt,w,index+1)}catch(err){console.warn('[Mission] Director recovered:',err)}
   try{w._autoDestruction?.update(dt,w.time)}catch(err){console.warn('[Mission] Destruction recovered:',err)}
   if(state==='active'&&def.isComplete?.(w))finish(true)
   if(pos.y<w.floor-22&&w.checkpoint){hooks.teleport?.(w.checkpoint.pos,w.checkpoint.yaw);w.say('Out of bounds  /  Returning to the camp',2)}
  }else{
   for(const u of w.units)if(u.type==='soldier'||u.type==='barrel'||u.type==='depot'||u.type==='tower'){try{u.update?.(dt)}catch{}}
  }
  try{updateBolts(dt)}catch(err){console.warn('[Mission] Bolts recovered:',err)}
  if(dust){
   dust.visible=!def?.inCity
   if(dust.visible){
    for(let i=0;i<DN;i++){
     const k=dseed[i]
     dp[i*3]+=(2.2+k*1.5)*dt;dp[i*3+2]+=(.6+k)*dt*.5;dp[i*3+1]+=Math.sin(w.time*.7+i)*dt*.2
     const rx=dp[i*3]-player.x,rz=dp[i*3+2]-player.z
     if(rx>48||rx<-48||!rx)dp[i*3]=player.x-48+k*6
     if(rz>48||rz<-48||!rz)dp[i*3+2]=player.z+(k*96-48)
     if(dp[i*3+1]<w.floor+.4||dp[i*3+1]>w.floor+18)dp[i*3+1]=w.floor+.6+((i*37)%17)
    }
    dust.geometry.attributes.position.needsUpdate=true
   }
  }
  for(let i=w.effects.length-1;i>=0;i--){const ef=w.effects[i];if(ef)try{ef.update(dt,w.time)}catch(err){console.warn('[Mission] Effect recovered:',err)}}
  for(const q of puffs){
   if(!q.live)continue
   q.t+=dt;const k=q.t/q.life
   if(k>=1){q.live=false;q.mesh.visible=false;continue}
   q.mesh.position.y+=q.rise*dt;q.mesh.scale.setScalar(q.size*(.5+k*1.1));q.mesh.material.opacity=(1-k)*(q.rise>3?.8:.55)
  }
  for(let i=timers.length-1;i>=0;i--){timers[i].t-=dt;if(timers[i].t<=0){const f=timers.splice(i,1)[0].fn;try{f()}catch(err){console.warn('[Mission] Timer recovered:',err)}}}
   // Alert level for the HUD: 0 hidden, 1 suspicious, 2 engaged.
   let lvl=0,nearGiant=false,nearFlyer=false
   for(const u of w.units){
    if(!u.alive||u.team==='ally')continue
    if(u.type==='soldier')lvl=max(lvl,u.state==='engage'?2:u.state==='alert'?1:0)
    if(state==='active'&&u.pos){
     const d2=(u.pos.x-player.x)**2+(u.pos.z-player.z)**2
     if((u.giant||u.boss)&&d2<110*110)nearGiant=true
     if(u.flying&&d2<120*120)nearFlyer=true
    }
   }
   if(state==='active'){
    if(nearGiant)w.jarvis('Sir, a hostile giant is approaching your position.','warn_giant',4.0)
    else if(nearFlyer)w.jarvis('Sir, incoming aerial enemies detected. Stay airborne and evade.','warn_flyer',4.0)
   }
   w.alertLevel=lvl
  // Dedicated 3D Red Pulsing MAIN OBJECTIVE Beacon (unmistakably identifies the primary target!)
  let mainBeacon=w._mainBeacon
  if(state==='active'&&!over){
   let pTarget=w.marks.find(m=>m.kind==='main'||m.kind==='primary')
   if(!pTarget){
    const fallbackU=w.units.find(u=>u.alive&&u.boss)||w.units.find(u=>u.alive&&(u.type==='silo'||u.type==='reactor'||u.type==='factory'||u.type==='jammer'))||w.units.find(u=>u.alive&&u.type==='server')
    if(fallbackU?.pos){
     pTarget={pos:new V(fallbackU.pos.x,fallbackU.pos.y+(fallbackU.height||10)+6,fallbackU.pos.z),label:'MAIN TARGET: '+(fallbackU.name||fallbackU.type.toUpperCase()),kind:'primary'}
     w.marks.unshift(pTarget)
    }
   }else{
    pTarget.kind='primary'
   }
   if(pTarget?.pos){
    if(!mainBeacon){
     const bg=new T.Group()
     const beamM=new T.MeshBasicMaterial({color:0xff1f3a,transparent:true,opacity:0.28,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false})
     const beam=new T.Mesh(new T.CylinderGeometry(1.1,2.2,110,12,1,true),beamM)
     beam.position.y=55
     const ringM=new T.MeshBasicMaterial({color:0xff2842,transparent:true,opacity:0.9,depthWrite:false,side:T.DoubleSide,toneMapped:false})
     const ring=new T.Mesh(new T.RingGeometry(3.2,4.6,24).rotateX(-Math.PI/2),ringM)
     ring.position.y=1.2
     bg.add(beam,ring);bg.userData.ring=ring;bg.userData.beamM=beamM
     root.add(bg)
     mainBeacon=w._mainBeacon=bg
    }
    mainBeacon.visible=true
    const pulse=1+0.18*sin(w.time*5.2)
    mainBeacon.position.set(pTarget.pos.x,w.groundAt(pTarget.pos.x,pTarget.pos.z),pTarget.pos.z)
    mainBeacon.userData.ring.scale.setScalar(pulse)
    mainBeacon.userData.beamM.opacity=0.2+0.12*sin(w.time*4.0)
   }else if(mainBeacon){
    mainBeacon.visible=false
   }
  }else if(mainBeacon){
   mainBeacon.visible=false
  }
  if(hud&&!over){
   const b=w.boss&&w.boss.alive?w.boss:null
   hud.paint({
    dt,time:w.time,phaseLabel:w.phase,objectives:w.objectives,prompt:state==='intro'?null:w.prompt,introSeconds:def.introSeconds,
    alert:state==='active'&&lvl?{level:lvl,text:lvl===2?'ENGAGED':'SUSPICIOUS'}:null,
    boss:b?{name:b.bossLabel?b.bossLabel():b.name,hp:b.hp/b.maxHp,phase:b.phase,hint:b.hint?.(w)||def.bossHint?.(w,b)||''}:null,
    marks:w.marks,eye:new V(player.x,player.y+1.6,player.z)
   })
  }
 }
 function clear(){
  if(state==='idle')return
  state='idle';def=null;wipe();root.visible=false;hud?.clear()
  if(dust)dust.visible=false
 }
 function openSelect(){
  // On mobile/low-end devices, do NOT eagerly load 5 heavy core monster GLBs just for opening the mission list!
  // Assets load cleanly on-demand for the exact mission the player selects, preventing iPhone Safari OOM crashes.
  const isMob=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent||'')||(navigator.maxTouchPoints>1&&innerWidth<1024)
  if(!isMob)warmCore()
  hud?.list(
   getMissionEntries(),
   id=>{
    if(!isUnlocked(id)){
     recordSecurityEvent('locked_mission_click',{missionId:id})
     hooks.notify?.('Mission locked  /  Complete previous mission to unlock',2.4)
     return
    }
    hooks.launch?.(id)
   },
   undefined,
   {
    cheatUnlocked:Boolean(progress.cheatUnlocked),
    onCheatSubmit:code=>{
     const wait=getCheatCooldownSec()
     if(wait>0){
      hooks.notify?.(`Too many invalid attempts  /  Wait ${wait}s`,2.4)
      return {ok:false,message:`Too many attempts. Wait ${wait}s.`}
     }
     const ok=applyCheatCode(code)
     if(ok){
      hooks.sound?.click?.()
      hooks.notify?.('CHEAT ACTIVATED  /  ALL MISSIONS UNLOCKED',3.4)
      return {ok:true,message:'ALL MISSIONS UNLOCKED'}
     }
     const nextWait=getCheatCooldownSec()
     return {ok:false,message:nextWait>0?`Too many attempts. Wait ${nextWait}s.`:'Invalid cheat code'}
    }
   }
  )
 }
 function unlockAll(opts={fromCheat:true}){
  if(opts?.fromCheat!==false)progress.cheatUnlocked=true
  progress.unlocked=max(progress.unlocked,registry.length)
  saveProgress(progress)
  if(hud?.open)openSelect()
  return {unlocked:progress.unlocked,cheatUnlocked:progress.cheatUnlocked}
 }
 function applyCheatCode(raw){
  const check=validateCheatAttempt(raw)
  if(!check.ok)return false
  unlockAll({fromCheat:true})
  syncCheatWithBackend(check.code,progress.token).then(res=>{
   if(res?.ok&&res.token){progress.token=res.token;saveProgress(progress)}
  })
  return true
 }
 return {
  start,update,clear,ray,target,openSelect,unlockAll,applyCheatCode,isUnlocked,isCompleted,getMissionStatus,getMissionEntries,progress,ready,ensureAssets,hasAssetsFor,getDef,
  loading:{
   show:(title,kicker)=>hud?.showLoading?.(title,kicker),
   update:(pct,stage)=>hud?.updateLoading?.(pct,stage),
   error:(msg,onRetry,onCancel)=>hud?.showLoadingError?.(msg,onRetry,onCancel),
   hide:()=>hud?.hideLoading?.(),
   get open(){return !!hud?.loadingOpen}
  },
  get assetsReady(){return assetsOk},
  get inCity(){return !!def?.inCity},
  damage:(p,r,d,contact,sustained)=>strike(p,r,d,contact,sustained),
  get active(){return state!=='idle'},
  get fighting(){return state==='intro'||state==='active'},
  get state(){return state},
  get id(){return def?.id},
  get world(){return w},
  get spawn(){return w.checkpoint},
  get selecting(){return !!hud?.open},
  stats:()=>({state,id:def?.id,phase:w.phase,time:w.time,...w.stats,objectives:w.objectives.map(o=>({id:o.id,done:o.done,count:o.count,max:o.max,hidden:o.hidden})),
   enemies:w.units.filter(u=>u.alive&&u.type==='soldier').length,alert:w.alertLevel,boss:w.boss?{hp:w.boss.hp,phase:w.boss.phase,act:w.boss.act}:null}),
  dispose(){clear();root.removeFromParent();if(dust)dust.removeFromParent();hud?.dispose()}
 }
}
