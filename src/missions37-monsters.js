import * as T from 'three'
import {instance,hasModel} from './missions37-assets.js'
import {buildTonyAnimationClips} from './tony-anims.js'
const V=T.Vector3
const {PI,sin,cos,atan2,hypot,min,max,abs,random}=Math
const clamp=(x,a,b)=>max(a,min(x,b))
const wrap=a=>atan2(sin(a),cos(a))
const turn=(a,b,r)=>a+clamp(wrap(b-a),-r,r)
const rnd=(a,b)=>a+(b-a)*random()
const aimFlat=(a,b)=>atan2(b.x-a.x,b.z-a.z)

// Monster roster with increased visual sizes & proportionally scaled hitboxes (NO battery icons!):
//  - Small monsters  : 25-30 HP, enlarged ~1.3x (~2.7-3.0m height) for crisp aerial targeting
//  - Medium monsters : 40-50 HP, enlarged ~1.3x (~3.2-3.6m height)
//  - Large monsters  : 60-80 HP, enlarged ~1.28x (~4.0-4.5m height)
//  - Boss monsters   : 100 HP, towering oversized (~5.4-6.0m height) with matching collision bounds
export const KINDS={
 // --- Small monsters (25-30 HP) --- FAST AGGRESSIVE PURSUERS
 gargoyle:{model:'gargoyle',tier:'small',style:'leaper',hp:25,scale:1.32,radius:.92,height:2.85,walk:3.8,run:11.8,reach:3.2,windup:.36,dmg:9,leap:18,leapRange:[9,26],cool:[.65,1.15],sight:88,hint:'Leaper'},
 lurker:{model:'lurker',tier:'small',style:'spitter',hp:25,scale:1.34,radius:.82,height:2.75,walk:3.5,run:10.6,reach:2.9,windup:.44,dmg:8,range:[11,30],cool:[1.1,1.8],sight:92,hint:'Acid spitter'},
 nyxarion:{model:'nyxarion',tier:'small',style:'charger',hp:30,scale:1.40,radius:.90,height:2.85,walk:3.9,run:12.4,rush:16.5,reach:3.2,windup:.36,dmg:11,cool:[.65,1.1],sight:92,hint:'Violet Eclipse'},
 aetherion:{model:'aetherion',tier:'small',style:'spitter',hp:30,scale:1.42,radius:.90,height:2.90,walk:3.6,run:10.8,reach:3.0,windup:.42,dmg:9,range:[11,32],cool:[1.05,1.7],sight:94,hint:'Violet Seraph'},
 protector:{model:'protector',tier:'small',style:'leaper',hp:30,scale:1.42,radius:.92,height:2.95,walk:3.7,run:11.5,reach:3.2,windup:.38,dmg:11,leap:18,leapRange:[9,26],cool:[.7,1.2],sight:92,hint:'Fallen Seraph'},

 // --- Medium monsters (40-50 HP) --- RELENTLESS HUNTERS
 demon:{model:'demon',tier:'medium',style:'charger',hp:40,scale:1.42,radius:.96,height:3.20,walk:3.6,run:11.8,rush:15.8,reach:3.5,windup:.36,dmg:13,cool:[.6,1.1],sight:92,hint:'Charger'},
 auric:{model:'auric',tier:'medium',style:'charger',hp:45,scale:1.62,radius:1.08,height:3.30,walk:3.5,run:11.0,rush:15.0,reach:3.6,windup:.4,dmg:15,cool:[.68,1.2],sight:90,hint:'Gilded Conqueror'},
 voidNemesis:{model:'voidNemesis',tier:'medium',style:'spitter',hp:45,scale:1.66,radius:1.06,height:3.38,walk:3.3,run:10.2,reach:3.4,windup:.44,dmg:13,range:[12,34],cool:[1.05,1.75],sight:94,hint:'Abyssal Angel'},
 flameBull:{model:'flameBull',tier:'medium',style:'charger',hp:50,scale:1.72,radius:1.22,height:3.48,walk:3.8,run:12.6,rush:17.2,reach:3.9,windup:.38,dmg:17,slam:4.2,cool:[.75,1.25],sight:92,hint:'Infernal Beast',resist:true},
 umbraxon:{model:'umbraxon',tier:'medium',style:'bruiser',hp:50,scale:1.76,radius:1.22,height:3.58,walk:3.1,run:9.2,reach:4.1,windup:.54,dmg:19,slam:4.4,cool:[.9,1.45],sight:88,hint:'Thornborn Colossus',resist:true},

 // --- Large monsters (60-80 HP) --- HEAVY MOMENTUM BRUISERS
 brute:{model:'brute',tier:'large',style:'thrower',hp:65,scale:1.78,radius:1.28,height:4.00,walk:3.0,run:8.6,reach:4.4,windup:.62,dmg:21,slam:4.6,range:[12,34],cool:[1.45,2.2],sight:90,hint:'Fireball thrower',resist:true},
 cyclops:{model:'cyclops',tier:'large',style:'bruiser',hp:75,scale:1.84,radius:1.38,height:4.25,walk:3.1,run:9.0,reach:4.7,windup:.58,dmg:23,slam:4.8,cool:[.92,1.55],sight:88,hint:'Heavy strike',resist:true},
 ironvex:{model:'ironvex',tier:'large',style:'bruiser',hp:75,scale:2.08,radius:1.46,height:4.30,walk:3.0,run:8.8,reach:4.8,windup:.6,dmg:23,slam:5.0,cool:[.95,1.6],sight:90,hint:'Bronze Colossus',resist:true},
 rhaum:{model:'rhaum',tier:'large',style:'thrower',hp:80,scale:2.14,radius:1.50,height:4.40,walk:3.0,run:8.6,reach:4.6,windup:.62,dmg:25,slam:4.8,range:[13,36],cool:[1.4,2.1],sight:92,hint:'Hellforged Colossus',resist:true},
 ignaroth:{model:'ignaroth',tier:'large',style:'thrower',hp:80,scale:2.18,radius:1.52,height:4.50,walk:3.1,run:8.8,reach:4.7,windup:.62,dmg:25,slam:5.0,range:[13,38],cool:[1.35,2.0],sight:94,hint:'Molten Behemoth',resist:true},

 // --- Boss-class towering oversized monsters (100 HP, 5.4-6.0m tall) ---
 forestGolem:{model:'forestGolem',tier:'boss',boss:true,style:'bruiser',hp:100,scale:2.80,radius:2.05,height:5.70,walk:3.4,run:9.8,reach:5.6,windup:.6,dmg:27,slam:6.0,cool:[.9,1.45],sight:110,hint:'Forest Guardian Golem',resist:true},
 doomreaver:{model:'doomreaver',tier:'boss',boss:true,style:'charger',hp:100,scale:2.72,radius:1.95,height:5.50,walk:3.8,run:11.6,rush:15.8,reach:5.4,windup:.46,dmg:25,slam:5.6,cool:[.78,1.3],sight:112,hint:'Gilded Doomreaver',resist:true},
 hellforged:{model:'hellforged',tier:'boss',boss:true,style:'thrower',hp:100,scale:2.92,radius:2.15,height:5.95,walk:3.3,run:9.5,reach:5.6,windup:.6,dmg:27,slam:6.0,range:[14,42],cool:[1.25,1.85],sight:115,hint:'Infernal Titan',resist:true},
 malgorath:{model:'malgorath',tier:'boss',boss:true,style:'thrower',hp:100,scale:2.86,radius:2.10,height:5.80,walk:3.3,run:9.8,reach:5.6,windup:.58,dmg:27,slam:5.8,range:[14,42],cool:[1.2,1.8],sight:115,hint:'Hellfire Colossus',resist:true}
}
export const available=kind=>!!(KINDS[kind]&&hasModel(KINDS[kind].model))

// Building-Sized Giant Monster Titan (18.0 - 22.0 m tall, power level 65-100+, seismic shockwave slams!)
// Reuses already-loaded mission monster GPU meshes/materials for ZERO extra VRAM or FPS drop!
export function giantMonster(w,kind,x,z,{name='Colossus Titan',hp=75,targetHeight=24.5,dmg=26}={}){
 const K=KINDS[kind]
 if(!K||!hasModel(K.model))return null
 const u=monster(w,kind,x,z,{hp,boss:true,name})
 if(!u)return null
 const mult=clamp(targetHeight/max(2.2,K.height),3.2,8.5)
 u.giant=true;u.boss=true;u.name=name;u.hp=hp;u.maxHp=hp
 u.radius=clamp(K.radius*mult*.72,3.6,5.4)
 u.height=targetHeight
 u.model.scale.setScalar(K.scale*mult)
 u.baseScale=K.scale*mult
 // Clone & supercharge Titan combat stats (building-sized reach, seismic shockwave slam, heavy damage!)
 u.K={...K,
  boss:true,resist:true,
  reach:max(8.5,K.reach*2.1),
  slam:max(10.5,(K.slam||5.0)*2.0),
  dmg:max(dmg,K.dmg+10),
  sight:145,
  walk:K.walk*1.18,
  run:K.run*1.18,
  windup:max(.58,K.windup)
 }
 u.onDeath=()=>{
  u.play('Die',.12,1,true);u.leapOn=false
  if(u.teleRing)u.teleRing.visible=false
  w.explode(u.pos.clone().add(new V(0,targetHeight*.4,0)),22,70,{source:'giant',player:12})
  w.hooks.kick?.(.28,.55)
  w.say(name+' DEFEATED!',2.4)
 }
 return u
}

// Giant boss-scale real 3D monster — exact 100 HP & clearly oversized!
export function bossMonster(w,kind,x,z,{name='Overlord',hp=100,scale=null,onPhase=null}={}){
 const K=KINDS[kind]||KINDS.hellforged
 const u=monster(w,kind,x,z,{yaw:0})
 if(!u){
  const gy=w.groundAt?w.groundAt(x,z):w.floor
  const g=new T.Group();w.root.add(g)
  const fb={type:'soldier',team:'enemy',alive:true,hp:100,maxHp:100,pos:new V(x,gy,z),vy:0,vx:0,vz:0,grounded:true,yaw:0,group:g,id:w.nextId++,
   flash:0,age:0,armor:null,blastMul:1,radius:1.8,height:5.0,shape:'cyl',w,kind,boss:true,name,phase:1,act:'fight',
   update(dt){w.applyGroundPhysics?.(fb,dt);g.position.copy(fb.pos)},onHit(){}}
  w.units.push(fb);return fb
 }
 const bossHp=hp??100
 u.boss=true;u.name=name;u.hp=bossHp;u.maxHp=bossHp;u.phase=1
 // Ensure boss monsters are towering giants (~26-38m tall) without runaway double-scaling
 const extraScale=scale!=null?scale:(K.boss?1.0:1.28)
 if(extraScale!==1.0){
  u.radius=min(6.4,u.radius*extraScale*.75);u.height*=extraScale
  u.baseScale=u.K.scale*extraScale
  u.model.scale.setScalar(u.baseScale)
  u.K={...u.K,reach:u.K.reach*extraScale,slam:u.K.slam?u.K.slam*extraScale:u.K.slam}
 }
 u.bossLabel=()=>name+'  —  '+Math.max(0,Math.ceil(u.hp))+' / '+u.maxHp+' HP'
 const prevHit=u.onHit
 u.onHit=info=>{
  prevHit?.(info)
  const f=u.hp/u.maxHp
  if(u.phase===1&&f<.65){u.phase=2;u.play('Roar',.12,1.6,true);w.say(name+' enraged!',2.2);onPhase?.(2,u)}
  else if(u.phase===2&&f<.3){u.phase=3;u.play('Roar',.12,1.8,true);w.say(name+' critical!',2.2);onPhase?.(3,u)}
 }
 u.onDeath=()=>{
  u.play('Die',.12,1,true);u.leapOn=false
  w.explode(u.pos.clone().add(new V(0,2.8,0)),16,60,{source:'boss',player:14})
 }
 return u
}

function dealToPlayer(u,w,n,dir){
 const loss=w.hooks.hurt?.(n,dir);if(loss)w.stats.damage+=loss
}
export function monster(w,kind,x,z,o={}){
 const baseK=KINDS[kind];const inst=baseK&&instance(baseK.model);if(!inst)return null
 // Global GIANT cinematic scale (Ben 10 / Kaiju presence) across ALL missions: zero small monsters!
 const isFlyer=kind==='gargoyle'||kind==='aetherion'||kind==='protector'||!!baseK.flying
 const szMul=o.sizeMul??(isFlyer?5.5:6.5)
 const scaledR=min(6.4,baseK.radius*szMul*0.60)
 const K=szMul===1?baseK:{...baseK,scale:baseK.scale*szMul,radius:scaledR,height:baseK.height*szMul,reach:baseK.reach*szMul,slam:baseK.slam?baseK.slam*szMul:baseK.slam}
 const gy=w.groundAt?w.groundAt(x,z):w.floor
 const g=new T.Group();w.root.add(g)
 const hp=o.hp??K.hp
 const u={type:'soldier',team:'enemy',alive:true,flying:isFlyer,boss:!!(o.boss??K.boss),name:o.name||K.hint||kind,hp,maxHp:hp,
  pos:new V(x,isFlyer?gy+18+rnd(0,14):gy,z),vx:0,vy:0,vz:0,grounded:!isFlyer,yaw:o.yaw||0,group:g,id:w.nextId++,flash:0,age:0,
  flyAlt:isFlyer?18+rnd(0,18):0,flyPhase:rnd(0,6.28),flyAngle:rnd(0,6.28),flyDir:random()<.5?-1:1,flyRad:rnd(22,42),flyAltOff:rnd(-4,16),diveCD:rnd(2.5,5),diveT:0,
  armor:null,blastMul:1,radius:K.radius,height:K.height,shape:'cyl',w,kind,K,role:kind,state:'idle',act:'move',actT:0,
  route:o.route||null,leg:0,wait:rnd(0,2),last:new V(),aggro:0,alertT:0,seen:0,look:rnd(0,.22),
  strafe:random()<.5?-1:1,strafeT:rnd(1,2.5),cool:rnd(.3,1.1),stagger:0,hitPitch:0,hitRoll:0,deadAge:0,mats:inst.mats,hold:!!o.hold,
  walkPhase:rnd(0,6.28),moveSpeed:0,curSpeed:0,dieFall:0,atkCombo:0,hasClips:inst.clips.length>0,baseScale:K.scale}
 w.units.push(u)
 const model=inst.scene;model.scale.setScalar(K.scale);g.add(model);u.model=model
 // Collect Mixamo bones for our 13 rigged 18-bone humanoid monster GLBs and bind real mocap Idle/Walk/Sprint!
 const rigBones={},rigRest={}
 let bonePrefix=''
 if(!u.hasClips){
  model.traverse(o=>{
   if(!o.isBone)return
   if(!bonePrefix&&o.name.startsWith('mixamorig'))bonePrefix=o.name.startsWith('mixamorig:')?'mixamorig:':'mixamorig'
   const short=o.name.replace(/^mixamorig:?/,'')
   if(!rigBones[short]){rigBones[short]=o;rigRest[short]=o.quaternion.clone()}
  })
 }
 u.rigBones=rigBones.Hips?rigBones:null;u.rigRest=rigRest
 g.position.copy(u.pos);g.rotation.y=u.yaw
 // Readable Attack Preparation Telegraph Ring (visible ONLY during attack windup!)
 const teleMat=new T.MeshBasicMaterial({color:0xff4422,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,toneMapped:false})
 const teleRing=new T.Mesh(new T.RingGeometry(0.65,1.0,22).rotateX(-PI/2),teleMat)
 teleRing.position.y=0.14;teleRing.visible=false;g.add(teleRing)
 u.teleRing=teleRing;u.teleMat=teleMat
 const mixer=new T.AnimationMixer(model),acts={}
 for(const c of inst.clips){
  const a=mixer.clipAction(c);acts[c.name]=a
  if(['Attack','Roar','Die'].includes(c.name)){a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true}
 }
 // Bind real retargeted mocap Idle / Walk / Run(Sprint) clips to 18-bone Mixamo monsters!
 if(!u.hasClips&&u.rigBones){
  const mocap=buildTonyAnimationClips(u.rigBones.Hips.position,bonePrefix)
  acts.Idle=mixer.clipAction(mocap.idle)
  acts.Walk=mixer.clipAction(mocap.walk)
  acts.Run=mixer.clipAction(mocap.sprint)
  u.hasMocap=true
 }
 u.mixer=mixer;u.acts=acts
 const play=(name,fade=.2,speed=1,restart=false)=>{
  const a=acts[name];if(!a){u.cur=name;return}
  if(u.cur===name&&!restart){a.timeScale=speed;return}
  const prev=acts[u.cur];a.reset();a.timeScale=speed;a.setEffectiveWeight(1).fadeIn(fade).play()
  if(prev&&prev!==a)prev.fadeOut(fade)
  u.cur=name
 }
 u.play=play;play('Idle',0)
 if(u.hasClips)mixer.update(rnd(0,2))
 u.onHit=info=>{
  if(!u.alive)return
  if(u.state!=='engage'){u.state='engage';u.act='move';u.actT=0;u.last.copy(w.player);w.noise(u.pos,32,u)}
  // Directional hit reaction (pitch & roll away from impact vector!)
  const dx=u.pos.x-w.player.x,dz=u.pos.z-w.player.z,l=hypot(dx,dz)||1
  const relF=(dx*sin(u.yaw)+dz*cos(u.yaw))/l
  const relS=(dx*cos(u.yaw)-dz*sin(u.yaw))/l
  u.hitPitch=-relF*(K.resist?.16:.30)
  u.hitRoll=relS*(K.resist?.12:.24)
  if(!K.resist&&u.act!=='attack'&&u.act!=='leap'){u.stagger=.26}else{u.stagger=max(u.stagger,.12)}
  if(info?.point&&!info.blast){
   const k=K.resist?.9:2.8
   u.vx=(u.vx||0)+(dx/l)*k;u.vz=(u.vz||0)+(dz/l)*k
  }
 }
 u.onDeath=()=>{
  play('Die',.12,1,true);u.leapOn=false
  if(u.teleRing)u.teleRing.visible=false
 }
 u.update=dt=>monsterAI(u,w,dt)
 return u
}

function drive(u,w,heading,speed,dt){
 // Smooth acceleration & deceleration (no instant robotic velocity snapping!)
 u.curSpeed+=(speed-u.curSpeed)*min(1,dt*7.5)
 const sp=u.curSpeed
 if(sp<.05){u.moveSpeed=0;return}
 // Monster-to-monster separation steering (skip when far from player to avoid O(N^2) overhead)
 let sepX=0,sepZ=0
 const pDist2=(u.pos.x-w.player.x)**2+(u.pos.z-w.player.z)**2
 if(pDist2<95*95){
  for(const o of w.units){
   if(o===u||!o.alive||o.team!==u.team)continue
   const dx=u.pos.x-o.pos.x,dz=u.pos.z-o.pos.z
   const minD=u.radius+o.radius+.75
   const d2=dx*dx+dz*dz
   if(d2>1e-4&&d2<minD*minD){
    const d=Math.sqrt(d2),push=(minD-d)/minD
    sepX+=(dx/d)*push*1.4;sepZ+=(dz/d)*push*1.4
   }
  }
 }
 let hx=sin(heading)+sepX,hz=cos(heading)+sepZ
 if(u.avoidT>0){
  u.avoidT-=dt
  const ah=atan2(hx,hz)+u.avoidDir*1.12
  hx=sin(ah);hz=cos(ah)
 }
 const hl=hypot(hx,hz)||1;hx/=hl;hz/=hl
 const x0=u.pos.x,z0=u.pos.z
 u.pos.x+=hx*sp*dt;u.pos.z+=hz*sp*dt
 w.collide(u.pos,u.radius,u)
 const moved=hypot(u.pos.x-x0,u.pos.z-z0)
 u.moveSpeed=moved/max(dt,1e-4)
 // Proactive obstacle avoidance: quickly steer around walls/corners instead of pushing!
 if(sp>1&&moved<sp*dt*.45){
  u.stuckT=(u.stuckT||0)+dt
  if(u.stuckT>.18&&!(u.avoidT>0)){u.avoidT=.95;u.avoidDir=u.avoidDir?-u.avoidDir:(random()<.5?-1:1);u.stuckT=0}
 }else u.stuckT=max(0,(u.stuckT||0)-dt*1.5)
}
function locomote(u,speed){
 const K=u.K
 const realSpd=u.moveSpeed
 if(speed<.15&&realSpd<.2){u.play('Idle',.22)}
 else if(realSpd<K.walk*1.55){u.play('Walk',.18,clamp(realSpd/max(.4,K.walk),.55,1.55))}
 else{u.play('Run',.16,clamp(realSpd/max(.8,K.run),.65,1.5))}
}
const _me=new T.Euler(),_mq=new T.Quaternion(),_mtq=new T.Quaternion(),_monLos=new T.Vector3()
// Modular Fire-Breath Particle Stream (replaces round projectile balls; easy to swap custom fire assets later)
function spawnFireBreath(w,origin,aim,dist,dmg,owner){
 const flameCount=min(14,max(7,Math.round(dist*0.42)))
 const stepLen=min(dist+2,26)/flameCount
 const p=origin.clone()
 for(let i=0;i<flameCount;i++){
  p.copy(origin).addScaledVector(aim,i*stepLen)
  p.x+=rnd(-0.45,0.45)*(0.3+i/flameCount)
  p.y+=rnd(-0.35,0.45)*(0.3+i/flameCount)
  p.z+=rnd(-0.45,0.45)*(0.3+i/flameCount)
  const col=i<3?0xfff08a:(i<8?0xff7a18:0xd93812)
  const sz=(0.55+i*0.14)*(owner?.giant?1.65:1.0)
  w.hooks.fx?.flash?.(p,col,sz*1.8,0.16)
  w.dust?.(p.clone().add(new V(0,0.4,0)))
 }
 const hitPt=origin.clone().addScaledVector(aim,min(dist,26))
 w.attackEnvironment?.(hitPt,owner?.giant?6.5:4.0,dmg*0.65,aim)
 w.scorch?.(new V(hitPt.x,w.groundAt?w.groundAt(hitPt.x,hitPt.z):w.floor,hitPt.z),owner?.giant?4.6:3.0)
 if(dist<=28){
  const toP=w.chest().sub(origin)
  const along=toP.dot(aim)
  if(along>0&&along<28){
   const perp=toP.addScaledVector(aim,-along).length()
   if(perp<2.6+(along*0.12))dealToPlayer(owner,w,dmg,aim)
  }
 }
}
function setMonBone(u,name,rx,ry,rz,a){
 const b=u.rigBones?.[name],r0=u.rigRest?.[name];if(!b||!r0)return
 _mq.setFromEuler(_me.set(rx,ry,rz,'XYZ'))
 _mtq.copy(r0).multiply(_mq)
 b.quaternion.slerp(_mtq,a)
}
// Real 18-bone skeletal locomotion, weapon-arm swings, hit stagger & death collapse for rigged monsters!
function animateProceduralMonster(u,dt){
 if(u.hasClips)return
 if(!u.alive){
  u.dieFall=min(1,u.dieFall+dt*2.4)
  u.model.rotation.x=-1.42*u.dieFall*u.dieFall
  u.model.position.y=.18*u.dieFall
  u.model.rotation.z=.15*u.dieFall
  return
 }
 const spd=u.moveSpeed||0
 const baseSc=u.baseScale||(u.baseScale=u.model.scale.x)
 if(u.rigBones){
  // Use real retargeted mocap AnimationMixer for grounded Idle/Walk/Sprint (zero sliding!),
  // and layer crisp 18-bone weapon-arm swings during attack, roar, and hit stagger!
  // Skip expensive skeletal mixer update when very far from player
  const pDist2=(u.pos.x-w.player.x)**2+(u.pos.z-w.player.z)**2
  if(u.hasMocap&&u.act!=='attack'&&u.act!=='roar'){
   if(pDist2<145*145)u.mixer.update(dt)
   if(u.stagger>0){
    const stA=clamp(u.stagger/.25,0,1)
    setMonBone(u,'Spine',-0.28*stA,0,0,0.45)
   }
   u.model.position.set(0,0,0);u.model.rotation.set(0,0,0);u.model.scale.set(baseSc,baseSc,baseSc)
   return
  }
  const a=clamp(1-Math.exp(-14*max(0.005,dt)),0.18,1)
  let hRx=0,hRy=0,spRx=0,spRy=0,lAX=0,lAZ=-0.12,lFX=-0.2,rAX=0,rAZ=0.12,rFX=-0.2,lUX=0,lLX=0,rUX=0,rLX=0
  // Scale-normalized stride frequency so feet stay firmly grounded on BOTH small and giant monsters (zero foot sliding!)
  const strideScale=clamp(1/Math.sqrt(max(2.5,u.height)/3.4),0.38,1.0)
  if(spd>.2){
   const runK=clamp(spd/max(2.5,u.K.walk),0.5,1.45)
   u.walkPhase+=dt*(4.2+spd*0.58)*strideScale
   const s=sin(u.walkPhase),c=cos(u.walkPhase)
   hRx=clamp(spd*0.018,0.05,0.24);hRy=s*0.10*runK;spRy=-s*0.15*runK
   lUX=-s*0.70*runK;rUX=s*0.70*runK
   lLX=max(0,-c*0.86*runK)+0.08;rLX=max(0,c*0.86*runK)+0.08
   lAX=s*0.56*runK;rAX=-s*0.56*runK
   lFX=-0.28-max(0,-s*0.42*runK);rFX=-0.28-max(0,s*0.42*runK)
  }else{
   u.walkPhase+=dt*2.2
   const br=sin(u.walkPhase)
   spRx=br*0.035;lAZ=-0.14+br*0.02;rAZ=0.14-br*0.02
  }
  if(u.act==='attack'){
   const p=clamp(u.atkT/max(.1,u.K.windup),0,1.45)
   const combo=(u.atkCombo||0)%3
   const isSlam=combo===2||(u.K.style==='bruiser'&&combo===0)
   if(p<1){
    if(isSlam){
     // Attack Style 3: Overhead double-hand heavy slam windup
     spRx=-0.26*p;spRy=0
     rAX=-2.35*p;rFX=-0.35*p;lAX=-2.35*p;lFX=-0.35*p
    }else if(combo===1){
     // Attack Style 2: Wide sweeping arm swing windup
     spRx=-0.12*p;spRy=-0.62*p
     rAX=-1.25*p;rAZ=0.65*p;rFX=-0.25*p;lAX=0.35*p
    }else{
     // Attack Style 1: Heavy right-hand punch windup
     spRx=-0.18*p;spRy=-0.48*p
     rAX=-1.95*p;rFX=-0.85*p;lAX=-0.55*p;lFX=-0.45*p
    }
   }else{
    const f=clamp((p-1)/0.45,0,1),sw=1-f
    if(isSlam){
     spRx=0.46*sw;spRy=0
     rAX=-2.35*(1-sw*0.85)+0.55*sw;rFX=-0.15
     lAX=-2.35*(1-sw*0.85)+0.55*sw;lFX=-0.15
    }else if(combo===1){
     spRx=0.22*sw;spRy=0.72*sw
     rAX=-1.25*(1-sw*0.75)+0.4*sw;rAZ=-0.55*sw;rFX=-0.12
    }else{
     spRx=0.34*sw;spRy=0.58*sw
     rAX=-1.35*sw;rFX=-0.10*sw
    }
   }
  }else if(u.act==='roar'){
   spRx=-0.28;lAX=-1.6;lAZ=0.35;rAX=-1.6;rAZ=-0.35
  }
  if(u.stagger>0)spRx-=0.28*clamp(u.stagger/.25,0,1)
  setMonBone(u,'Hips',hRx,hRy,0,a)
  setMonBone(u,'Spine',spRx*0.5,spRy*0.5,0,a)
  setMonBone(u,'Spine1',spRx*0.5,spRy*0.5,0,a)
  setMonBone(u,'LeftArm',lAX,0,lAZ,a);setMonBone(u,'LeftForeArm',lFX,0,0,a)
  setMonBone(u,'RightArm',rAX,0,rAZ,a);setMonBone(u,'RightForeArm',rFX,0,0,a)
  setMonBone(u,'LeftUpLeg',lUX,0,0,a);setMonBone(u,'LeftLeg',lLX,0,0,a)
  setMonBone(u,'RightUpLeg',rUX,0,0,a);setMonBone(u,'RightLeg',rLX,0,0,a)
  u.model.position.set(0,0,0);u.model.rotation.set(0,0,0);u.model.scale.set(baseSc,baseSc,baseSc)
  return
 }
 if(spd>.2){
  // Grounded natural locomotion for quadrupeds (ZERO bouncing/hopping!)
  u.walkPhase+=dt*(3.6+spd*0.85)
  const s=sin(u.walkPhase)
  u.model.position.y=0
  u.model.rotation.z=s*(u.giant?.045:.08)
  u.model.rotation.y=cos(u.walkPhase)*(u.giant?.07:.12)
  u.model.rotation.x=clamp(spd*.032,0,.20)
  u.model.scale.set(baseSc,baseSc,baseSc)
 }else{
  u.walkPhase+=dt*2.2
  const br=sin(u.walkPhase)
  u.model.position.y=0
  u.model.rotation.z=sin(u.walkPhase*.5)*.02
  u.model.rotation.y=0
  u.model.rotation.x=0
  u.model.scale.set(baseSc,baseSc*(1+br*.015),baseSc)
 }
 if(u.act==='attack'){
  const p=clamp(u.atkT/max(.1,u.K.windup),0,1.4)
  u.model.rotation.x=p<1?-.32*p:.52*(1-(p-1)/.4)
  u.model.rotation.y=p<1?-.28*p:.38*(1-(p-1)/.4)
  u.model.position.z=p>=1?.62*(1-(p-1)/.4):-.18*p
 }else if(u.act==='roar'){
  u.model.rotation.x=-.26*abs(sin(u.age*12))
  u.model.scale.set(baseSc*1.04,baseSc*1.06,baseSc*1.04)
  u.model.position.z=0
 }else{
  u.model.position.z=0
 }
}
function monsterAI(u,w,dt){
 const K=u.K
 if(u.hasClips)u.mixer.update(dt)
 if(!u.alive){
  u.deadAge+=dt
  // Dead monsters still settle into craters under gravity instead of floating!
  w.applyGroundPhysics?.(u,dt)
  animateProceduralMonster(u,dt)
  u.group.position.copy(u.pos)
  if(u.deadAge>12)u.group.visible=false
  return
 }
 u.age+=dt
 u.flash=max(0,u.flash-dt*6)
 for(const m of u.mats)if(m.emissive)m.emissiveIntensity=u.flash*1.3
 u.stagger=max(0,u.stagger-dt)
 if(u.hasClips){
  const stK=clamp(u.stagger/.26,0,1)
  u.model.rotation.x=(u.hitPitch||-.16)*stK
  u.model.rotation.z=(u.hitRoll||0)*stK
 }
 if(u.teleRing){
  const showTele=u.act==='attack'&&!u.struck
  u.teleRing.visible=showTele
  if(showTele){
   const wp=clamp(u.atkT/max(.1,u.K.windup),0,1)
   const sc=(u.K.slam||u.K.reach)*(0.45+0.6*wp)
   u.teleRing.scale.setScalar(sc)
   u.teleMat.opacity=0.25+0.55*wp
  }
 }
 if(w.dormant){
  w.applyGroundPhysics?.(u,dt)
  u.group.position.copy(u.pos)
  return
 }
 // Dynamic target selection: prioritize Iron Man (player) aggressively across ALL missions!
 // Only ~30% of monsters (deterministic by id) engage AI Avenger teammates when much closer.
 let targetPos=w.player,targetAlly=null
 const playerDist=hypot(w.player.x-u.pos.x,w.player.z-u.pos.z)
 if(w.allyUnits?.length&&(u.id%3===0||playerDist>65)){
  let bestD=playerDist
  for(const ally of w.allyUnits){
   if(!ally?.pos)continue
   const ad=hypot(ally.pos.x-u.pos.x,ally.pos.z-u.pos.z)
   if(ad<bestD*0.72&&ad<55){bestD=ad;targetPos=ally.pos;targetAlly=ally}
  }
 }
 u._targetAlly=targetAlly
 const P=targetPos,dx=P.x-u.pos.x,dz=P.z-u.pos.z,dist=hypot(dx,dz),face=aimFlat(u.pos,P)
 u.look-=dt
 if(u.look<=0){
  u.look=.16+random()*.08
  const aggroRange=u.giant||u.boss?420:220
  const nearPlayer=dist<aggroRange
  let can=nearPlayer
  if(can&&dist>42&&dist<130&&u.state==='idle'&&!u.giant){
   can=w.los(_monLos.set(u.pos.x,u.pos.y+K.height*.8,u.pos.z),w.chest())||dist<145
  }
  u.seen=can?1:0
  if(can){
   u.last.copy(P)
   if(u.state!=='engage'){u.aggro+=1;aggro(u,w)}
  }else if(u.state==='engage'&&(u.giant||u.boss||dist<360)){
   // Persistent pursuit: giants & engaged enemies NEVER lose Iron Man when he flies away and returns!
   u.last.copy(P);u.seen=1
  }else u.aggro=max(0,u.aggro-.1)
 }
 // Dedicated AGGRESSIVE AERIAL PREDATOR AI for flying monsters
 // Works at ANY altitude (both city AND airborne Helicarrier!) with banking turns, velocity inertia & dive attacks!
 if(u.flying&&u.alive){
  u.state='engage'
  u.cool-=dt;u.diveCD-=dt
  const gy=w.groundAt?w.groundAt(u.pos.x,u.pos.z):w.floor
  const P=w.player
  const dist3=hypot(P.x-u.pos.x,P.y-u.pos.y,P.z-u.pos.z)
  if(!u.flyVel)u.flyVel=new V()
  // Advance each flyer's unique flanking orbit angle so multiple flyers swarm from different sides
  u.flyAngle+=u.flyDir*dt*(dist3>85?0.45:1.15)
  const diving=u.diveT>0
  if(diving)u.diveT-=dt
  else if(u.diveCD<=0&&dist3<105&&dist3>14){
   u.diveT=1.35;u.diveCD=rnd(2.4,3.8);u.play('Attack',.1,1.35,true)
  }
  const chaseR=diving?3.5:u.flyRad*0.85
  const goalX=P.x+cos(u.flyAngle)*chaseR
  const goalZ=P.z+sin(u.flyAngle)*chaseR
  // Track player altitude directly (fixed cap from absolute 145 -> relative gy + 185 so Helicarrier Y=240 works!)
  const goalY=max(gy+8,min(gy+185,P.y+(diving?1.2:u.flyAltOff*0.65+sin(w.time*1.8+u.flyPhase)*7)))
  const tx=goalX-u.pos.x,ty=goalY-u.pos.y,tz=goalZ-u.pos.z
  const tLen=hypot(tx,ty,tz)||1
  const targetSpd=diving?46:(dist3>85?42:28)
  const accel=clamp(dt*(diving?5.2:3.6),0,1)
  u.flyVel.x+=((tx/tLen)*targetSpd-u.flyVel.x)*accel
  u.flyVel.y+=((ty/tLen)*targetSpd-u.flyVel.y)*accel
  u.flyVel.z+=((tz/tLen)*targetSpd-u.flyVel.z)*accel
  u.pos.addScaledVector(u.flyVel,dt)
  u.pos.y=max(gy+7,u.pos.y)
  w.collide(u.pos,u.radius,u)
  const moveYaw=u.flyVel.lengthSq()>9?atan2(u.flyVel.x,u.flyVel.z):aimFlat(u.pos,P)
  const desiredYaw=diving?aimFlat(u.pos,P):moveYaw
  const yawDiff=wrap(desiredYaw-u.yaw)
  u.yaw=turn(u.yaw,desiredYaw,dt*(diving?7.5:5.8))
  // Natural banking roll into turns & dive pitch
  u.model.rotation.z=clamp(-yawDiff*1.1,-0.65,0.65)+(diving?sin(w.time*6)*.08:sin(w.time*3.2+u.flyPhase)*.14)
  u.model.rotation.x=diving?.52:clamp(-u.flyVel.y*0.015,-0.32,0.35)
  if(!diving)u.play('Run',.16,1.25)
  if(diving&&dist3<max(9.5,u.radius+4.0)){
   u.diveT=0
   dealToPlayer(u,w,max(12,u.K.dmg),new V(P.x-u.pos.x,0,P.z-u.pos.z).normalize())
   w.hooks.fx?.flash(w.chest(),0xff6a28,3.6,.14)
  }
  if(u.cool<=0&&dist3<190){
   u.cool=rnd(0.95,1.6)
   const o=new V(u.pos.x,u.pos.y+u.height*.48,u.pos.z)
   const aim=new V().subVectors(w.chest(),o).normalize()
   if(w.los(o,w.chest())){
    w.fireBolt(o,aim,{speed:72,dmg:max(10,u.K.dmg),owner:u,color:0xff6a28,life:3.0})
    w.hooks.fx?.flash(o,0xff7a2a,3.0,.12)
    w.hooks.sound?.combat?.('hostile')
   }
  }
  if(u.mixer&&u.hasClips)u.mixer.update(dt)
  u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
  return
 }
 let speed=0,heading=u.yaw
 if(u.state==='idle'){
  if(u.route){
   const p=u.route[u.leg%u.route.length],ex=p[0]-u.pos.x,ez=p[1]-u.pos.z,d=hypot(ex,ez)
   if(u.wait>0)u.wait-=dt
   else if(d<.9){u.leg++;u.wait=rnd(1.2,2.8)}
   else{heading=atan2(ex,ez);speed=K.walk}
  }
  if(speed)u.yaw=turn(u.yaw,heading,dt*2.4)
  locomote(u,speed)
 }else if(u.state==='alert'){
  u.alertT-=dt
  const ex=u.last.x-u.pos.x,ez=u.last.z-u.pos.z,d=hypot(ex,ez)
  heading=atan2(ex,ez);speed=d>3?K.run*.85:0
  u.yaw=turn(u.yaw,heading,dt*4)
  locomote(u,speed)
  if(u.alertT<=0){u.state='idle';u.aggro=0}
 }else{
  speed=engage(u,w,dt,dist,face)
 }
 if(speed&&u.act!=='attack'&&u.act!=='leap'&&u.act!=='roar'&&u.state!=='engage'){drive(u,w,u.yaw,speed,dt)}
 if(u.act!=='leap'){
  // Real crater-aware gravity, falling & slope-climbing physics!
  w.applyGroundPhysics?.(u,dt)
 }
 animateProceduralMonster(u,dt)
 if(!u.hasClips&&u.stagger>0)u.model.rotation.x-=.18*clamp(u.stagger/.2,0,1)
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
}
function aggro(u,w){
 if(u.state==='engage')return
 u.state='engage';u.act='roar';u.actT=.45;u.play('Roar',.15,2.9,true)
 w.noise(u.pos,48,u)
}
function cooldown(u){u.cool=rnd(u.K.cool[0]*.75,u.K.cool[1]*.75)}
function engage(u,w,dt,dist,face){
 const K=u.K,P=w.player
 u.actT-=dt;u.cool-=dt
 const toward=(speed,h=face)=>{u.yaw=turn(u.yaw,h,dt*(K.style==='bruiser'?3.4:6));drive(u,w,u.yaw,speed,dt);locomote(u,speed)}
 if(!u.seen&&u.act==='move'){
  const ex=u.last.x-u.pos.x,ez=u.last.z-u.pos.z,d=hypot(ex,ez)
  if(d<3){u.state='alert';u.alertT=5;u.play('Idle',.3);u.moveSpeed=0;return 0}
  toward(K.run,atan2(ex,ez));return 0
 }
 switch(u.act){
  case 'roar':
   u.yaw=turn(u.yaw,face,dt*5);u.moveSpeed=0
   if(u.actT<=0){u.act='move';u.play('Run',.2)}
   return 0
  case 'attack':{
   u.moveSpeed=0;u.curSpeed=0
   if(u.atkT<K.windup*.82)u.yaw=turn(u.yaw,face,dt*5.5)
   u.atkT+=dt
   // Active Attack Window ONLY (never passive proximity damage, max 1 hit per swing!)
   if(!u.struck&&u.atkT>=K.windup){u.struck=true;strike(u,w,dist,face)}
   if(u.atkT>=u.atkLen){u.act='recover';u.actT=K.style==='bruiser'?.55:.34;u.play('Idle',.18)}
   return 0
  }
  case 'leap':{
   const L=u.leapData;L.t+=dt;const k=min(1,L.t/L.dur)
   u.pos.x=L.from.x+(L.to.x-L.from.x)*k;u.pos.z=L.from.z+(L.to.z-L.from.z)*k
   const baseY=L.from.y+(L.to.y-L.from.y)*k
   u.pos.y=baseY+sin(PI*k)*3.6
   u.grounded=false
   u.yaw=turn(u.yaw,atan2(L.to.x-L.from.x,L.to.z-L.from.z),dt*8)
   if(k>=1){
    const landY=w.groundAt?w.groundAt(u.pos.x,u.pos.z):w.floor
    u.pos.y=landY;u.vy=0;u.grounded=true;w.collide(u.pos,u.radius,u)
    const d=hypot(P.x-u.pos.x,P.z-u.pos.z)
    w.hooks.fx?.wave(new V(u.pos.x,landY+.3,u.pos.z),5);w.hooks.kick?.(.05,.05)
    if(d<K.slam||d<2.8&&abs(P.y-landY)<3.2)dealToPlayer(u,w,K.dmg+4,new V(P.x-u.pos.x,.3,P.z-u.pos.z).normalize())
    u.act='recover';u.actT=.65;u.play('Idle',.2)
   }
   return 0
  }
  case 'recover':
   u.moveSpeed=0
   if(u.actT<=0){u.act='move';cooldown(u)}
   return 0
 }
 const style=K.style
 // Anti-air ranged pressure: if Iron Man is hovering/flying above melee reach, ALL monsters hurl tracking
 // plasma/fire bolts up at Iron Man so he cannot fly untouched over the battlefield!
 const airborneAbove=(P.y-u.pos.y)>(u.height*0.72+2.4)
 if(airborneAbove&&dist<105&&u.cool<=0){
  u.yaw=turn(u.yaw,face,dt*7);locomote(u,0)
  beginAttack(u,w,K.style==='thrower'||u.giant?'Roar':'Attack',K.windup,false)
  return 0
 }
 if(style==='charger'){
  // Charger / Predator Archetype: aggressive sprint + tactical pursuit leap + 3-style hand/weapon combos!
  u.leapCd=max(0,(u.leapCd||0)-dt)
  const sp=dist>8?K.rush:K.run
  if(dist>K.reach*.92)toward(sp);else{u.yaw=turn(u.yaw,face,dt*8);locomote(u,0)}
  if(u.cool<=0){
   if(dist<=K.reach+1.4){
    u.atkCombo=((u.atkCombo||0)+1)%3
    beginAttack(u,w,u.atkCombo===2?'Roar':'Attack',K.windup,true)
   }else if(u.leapCd<=0&&dist>=11&&dist<=26&&u.seen){
    u.leapCd=3.2
    const tx=P.x-sin(face)*1.8,tz=P.z-cos(face)*1.8
    const ty=w.groundAt?w.groundAt(tx,tz):w.floor
    u.act='leap';u.leapData={from:u.pos.clone(),to:new V(tx,ty,tz),t:0,dur:.68}
    u.play('Attack',.1,.75,true);w.hooks.sound?.combat('charge')
   }
  }
 }else if(style==='bruiser'){
  // Large / Giant Bruiser Archetype: relentless heavy pursuit + 3-style hand melee combos (punch / sweep / slam)!
  if(dist>K.reach*.88)toward(K.run);else{u.yaw=turn(u.yaw,face,dt*5.5);locomote(u,0)}
  if(dist<=K.reach+1.8&&u.cool<=0){
   u.atkCombo=((u.atkCombo||0)+1)%3
   beginAttack(u,w,u.atkCombo===2?'Roar':'Attack',K.windup,true)
  }
 }else if(style==='leaper'){
  // Fast Leaper Archetype: aggressive sprint + dynamic jump-pounce attack based on player distance!
  u.leapCd=max(0,(u.leapCd||0)-dt)
  if(dist>K.reach*.92)toward(K.run);else{u.yaw=turn(u.yaw,face,dt*8);locomote(u,0)}
  if(u.cool<=0){
   if(dist<=K.reach+1.2){
    u.atkCombo=((u.atkCombo||0)+1)%3
    beginAttack(u,w,'Attack',K.windup,true)
   }else if(u.leapCd<=0&&dist>=9&&dist<=28&&u.seen){
    u.leapCd=2.6
    const tx=P.x-sin(face)*1.4,tz=P.z-cos(face)*1.4
    const ty=w.groundAt?w.groundAt(tx,tz):w.floor
    u.act='leap';u.leapData={from:u.pos.clone(),to:new V(tx,ty,tz),t:0,dur:.65}
    u.play('Attack',.1,.7,true);w.hooks.sound?.combat('charge')
   }
  }
 }else if(style==='spitter'){
  // Venom / Symbiote Archetype: grounded movement + tendril ranged attacks + close-range melee claw strikes!
  const [lo,hi]=K.range
  if(dist<K.reach+1.2){
   u.yaw=turn(u.yaw,face,dt*7);locomote(u,0)
   if(u.cool<=0)beginAttack(u,w,'Attack',K.windup,true)
  }else if(dist>hi)toward(K.run)
  else{
   u.strafeT-=dt;if(u.strafeT<=0){u.strafe=-u.strafe;u.strafeT=rnd(1.2,2.6)}
   u.yaw=turn(u.yaw,face,dt*6);drive(u,w,face+u.strafe*1.4,K.walk*1.3,dt);locomote(u,K.walk*1.3)
   if(u.cool<=0&&u.seen)beginAttack(u,w,'Attack',K.windup,false)
  }
 }else if(style==='thrower'){
  const [lo,hi]=K.range
  if(dist<K.reach){u.yaw=turn(u.yaw,face,dt*3);locomote(u,0);if(u.cool<=0)beginAttack(u,w,'Attack',K.windup,true)}
  else if(dist>hi)toward(K.run)
  else if(dist>lo){u.yaw=turn(u.yaw,face,dt*3.5);locomote(u,0);if(u.cool<=0&&u.seen)beginAttack(u,w,'Roar',K.windup,false)}
  else toward(K.run*.8)
 }
 return 0
}
function beginAttack(u,w,clip,windup,melee=true){
 const K=u.K
 u.act='attack';u.atkT=0;u.struck=false;u.melee=melee;u.fixT=.12
 const hit=clip==='Attack'?.5:.9,len=clip==='Attack'?1.2:2.6
 const ts=hit/windup
 u.play(clip,.12,ts,true)
 u.atkLen=min(windup+.55,len/ts)
 if(K.style==='thrower'&&!melee||K.style==='spitter'){w.hooks.sound?.combat('charge')}
}
function strike(u,w,dist,face){
 const K=u.K,P=w.player
 const dir=new V(P.x-u.pos.x,.2,P.z-u.pos.z).normalize()
 if(u.melee){
  const pDist=hypot(P.x-u.pos.x,P.z-u.pos.z)
  const effReach=max(K.slam||0,K.reach)+u.radius*0.55+1.6
  const vertOk=abs(P.y-u.pos.y)<max(4.8,u.height*0.65)
  const facingOk=K.slam?true:abs(wrap(aimFlat(u.pos,P)-u.yaw))<1.35
  const sx=u.pos.x+sin(u.yaw)*(u.radius+1.4),sz=u.pos.z+cos(u.yaw)*(u.radius+1.4)
  const sy=(w.groundAt?w.groundAt(sx,sz):w.floor)+.35
  if(K.slam){
   w.hooks.fx?.wave(new V(sx,sy,sz),K.slam*1.35);w.hooks.kick?.(.10,.08)
   w.hooks.boom?.(new V(sx,sy,sz),new V(0,1,0),1.3)
   w.attackEnvironment?.(new V(sx,sy+1.2,sz),K.slam*1.1,K.dmg,dir)
  }else{
   // Synchronized weapon-hand impact flash & sparks right where the sword/axe/claw strikes!
   const wPt=u.rigBones?.RightHand?u.rigBones.RightHand.getWorldPosition(new V()):new V(sx,sy+1.2,sz)
   w.hooks.fx?.flash(wPt,0xff6a3a,3.4,.13)
   w.hooks.fx?.hit?.(wPt,dir,.45)
   w.attackEnvironment?.(wPt,u.radius+2.4,K.dmg,dir)
  }
  if(pDist<=effReach&&vertOk&&facingOk)dealToPlayer(u,w,K.dmg,dir)
  return
 }
 const mouthPos=u.rigBones?.Head
  ? u.rigBones.Head.getWorldPosition(new V()).add(new V(sin(u.yaw)*0.45,0.1,cos(u.yaw)*0.45))
  : new V(u.pos.x+sin(u.yaw)*(u.radius*0.7+0.5),u.pos.y+K.height*.82,u.pos.z+cos(u.yaw)*(u.radius*0.7+0.5))
 const aim=new V().subVectors(w.chest(),mouthPos)
 const d=aim.length();aim.normalize()
 if(K.style==='spitter'){
  const sp=.03+d*.0008;aim.x+=rnd(-sp,sp);aim.y+=rnd(-sp,sp);aim.z+=rnd(-sp,sp);aim.normalize()
  w.fireBolt(mouthPos,aim,{speed:34,dmg:K.dmg,owner:u,color:0xa6ff3a,life:2.6})
 }else{
  spawnFireBreath(w,mouthPos,aim,d,K.dmg,u)
 }
 w.hooks.fx?.flash(mouthPos,K.style==='spitter'?0xa6ff3a:0xff7a2a,2.6,.16);w.hooks.sound?.combat('hostile')
}
