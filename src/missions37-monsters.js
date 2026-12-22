import * as T from 'three'
import {instance,hasModel} from './missions37-assets.js'
const V=T.Vector3
const {PI,sin,cos,atan2,hypot,min,max,abs,random}=Math
const clamp=(x,a,b)=>max(a,min(x,b))
const wrap=a=>atan2(sin(a),cos(a))
const turn=(a,b,r)=>a+clamp(wrap(b-a),-r,r)
const rnd=(a,b)=>a+(b-a)*random()
const aimFlat=(a,b)=>atan2(b.x-a.x,b.z-a.z)

// Every monster ships the same six clips (Idle, Walk, Run, Attack, Roar, Die), so
// the variety below comes from behaviour: how each one closes distance, what
// its attack is, and how it is telegraphed.
export const KINDS={
 demon:{model:'demon',style:'charger',hp:150,scale:1,radius:.6,height:2.4,walk:1.8,run:6.4,rush:8.6,reach:2.5,windup:.42,strikeAt:.5,
  dmg:13,cool:[.7,1.3],sight:62,hint:'Charger'},
 cyclops:{model:'cyclops',style:'bruiser',hp:320,scale:1.2,radius:.85,height:2.9,walk:1.6,run:4.2,reach:3.7,windup:.8,dmg:28,slam:3.6,
  cool:[1.2,2],sight:50,hint:'Heavy strike',resist:true},
 gargoyle:{model:'gargoyle',style:'leaper',hp:115,scale:1,radius:.7,height:2.3,walk:1.9,run:6,reach:2.6,windup:.4,dmg:10,leap:14,leapRange:[6,14],
  cool:[.8,1.4],sight:64,hint:'Leaper'},
 lurker:{model:'lurker',style:'spitter',hp:95,scale:1.05,radius:.55,height:2.1,walk:1.7,run:5.4,reach:2.2,windup:.55,dmg:7,range:[11,26],
  cool:[1.5,2.4],sight:66,hint:'Acid spitter'},
 brute:{model:'brute',style:'thrower',hp:250,scale:1.25,radius:.8,height:2.6,walk:1.5,run:3.9,reach:3.4,windup:.9,dmg:26,slam:3.2,range:[12,28],
  cool:[2.2,3.2],sight:56,hint:'Fireball thrower',resist:true}
}
export const available=kind=>hasModel(KINDS[kind].model)

// Giant boss-scale real animated 3D monster (replaces boxy robot bosses!)
export function bossMonster(w,kind,x,z,{name='Overlord',hp=950,scale=2.2,onPhase=null}={}){
 const u=monster(w,kind,x,z,{yaw:0})
 if(!u){
  // Procedural fallback for Node tests only (no DOM/GLB)
  const g=new T.Group();w.root.add(g)
  const fb={type:'soldier',team:'enemy',alive:true,hp,maxHp:hp,pos:new V(x,w.floor,z),yaw:0,group:g,id:w.nextId++,
   flash:0,age:0,armor:null,blastMul:1,radius:1.8,height:5.2,shape:'cyl',w,kind,boss:true,name,phase:1,act:'fight',
   update(){},onHit(){}}
  w.units.push(fb);return fb
 }
 u.boss=true;u.name=name;u.hp=hp;u.maxHp=hp;u.phase=1
 u.radius*=scale*.85;u.height*=scale;u.model.scale.setScalar(u.K.scale*scale)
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
  w.explode(u.pos.clone().add(new V(0,3,0)),16,60,{source:'boss',player:14})
 }
 return u
}

function dealToPlayer(u,w,n,dir){
 const loss=w.hooks.hurt?.(n,dir);if(loss)w.stats.damage+=loss
}
export function monster(w,kind,x,z,o={}){
 const K=KINDS[kind];const inst=K&&instance(K.model);if(!inst)return null
 const g=new T.Group();w.root.add(g)
 const u={type:'soldier',team:'enemy',alive:true,hp:K.hp,maxHp:K.hp,pos:new V(x,w.floor,z),yaw:o.yaw||0,group:g,id:w.nextId++,flash:0,age:0,
  armor:null,blastMul:1,radius:K.radius,height:K.height,shape:'cyl',w,kind,K,role:kind,state:'idle',act:'move',actT:0,route:o.route||null,leg:0,wait:rnd(0,2),
  last:new V(),aggro:0,alertT:0,seen:0,look:rnd(0,.3),strafe:random()<.5?-1:1,strafeT:rnd(1,2.5),cool:rnd(.2,.8),stagger:0,deadAge:0,mats:inst.mats,hold:!!o.hold}
 w.units.push(u)
 const model=inst.scene;model.scale.setScalar(K.scale);g.add(model);u.model=model
 g.position.copy(u.pos);g.rotation.y=u.yaw
 const mixer=new T.AnimationMixer(model),acts={}
 for(const c of inst.clips){
  const a=mixer.clipAction(c);acts[c.name]=a
  if(['Attack','Roar','Die'].includes(c.name)){a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true}
 }
 u.mixer=mixer;u.acts=acts
 const play=(name,fade=.2,speed=1,restart=false)=>{
  const a=acts[name];if(!a)return
  if(u.cur===name&&!restart){a.timeScale=speed;return}
  const prev=acts[u.cur];a.reset();a.timeScale=speed;a.setEffectiveWeight(1).fadeIn(fade).play()
  if(prev&&prev!==a)prev.fadeOut(fade)
  u.cur=name
 }
 u.play=play;play('Idle',0)
 mixer.update(rnd(0,2))
 u.onHit=info=>{
  if(u.state!=='engage'){u.state='engage';u.act='move';u.actT=0;u.last.copy(w.player);w.noise(u.pos,26,u)}
  if(!K.resist&&u.act!=='attack'&&u.act!=='leap'){u.stagger=.2}
  // Small shove away from the hit makes impacts readable.
  if(info?.point&&!info.blast){const dx=u.pos.x-w.player.x,dz=u.pos.z-w.player.z,l=hypot(dx,dz)||1,k=K.resist?.05:.18;u.pos.x+=dx/l*k;u.pos.z+=dz/l*k}
 }
 u.onDeath=()=>{play('Die',.12,1,true);u.leapOn=false}
 u.update=dt=>monsterAI(u,w,dt)
 return u
}

function drive(u,w,heading,speed,dt){
 // Simple obstacle avoidance: if a monster makes no progress for a moment it
 // sidesteps around whatever is in the way (crates, barrels, vehicles, walls).
 if(u.avoidT>0){u.avoidT-=dt;heading+=u.avoidDir*1.05}
 const x0=u.pos.x,z0=u.pos.z
 u.pos.x+=sin(heading)*speed*dt;u.pos.z+=cos(heading)*speed*dt
 w.collide(u.pos,u.radius,u)
 const moved=hypot(u.pos.x-x0,u.pos.z-z0)
 if(speed>1&&moved<speed*dt*.35){
  u.stuckT=(u.stuckT||0)+dt
  if(u.stuckT>.4&&!(u.avoidT>0)){u.avoidT=1.1;u.avoidDir=u.avoidDir?-u.avoidDir:(random()<.5?-1:1);u.stuckT=0}
 }else u.stuckT=max(0,(u.stuckT||0)-dt)
}
function locomote(u,speed){
 const K=u.K
 if(speed<.15)u.play('Idle',.25)
 else if(speed<K.walk*1.7)u.play('Walk',.2,clamp(speed/K.walk,.6,1.6))
 else u.play('Run',.2,clamp(speed/K.run,.7,1.5))
}
function monsterAI(u,w,dt){
 const K=u.K
 u.mixer.update(dt)
 if(!u.alive){
  u.deadAge+=dt
  if(u.deadAge>12)u.group.visible=false
  return
 }
 u.age+=dt
 // Hit flash and a short flinch.
 u.flash=max(0,u.flash-dt*6)
 for(const m of u.mats)if(m.emissive)m.emissiveIntensity=u.flash*1.3
 u.stagger=max(0,u.stagger-dt)
 u.model.rotation.x=-.16*clamp(u.stagger/.2,0,1)
 if(w.dormant)return
 const P=w.player,dx=P.x-u.pos.x,dz=P.z-u.pos.z,dist=hypot(dx,dz),face=aimFlat(u.pos,P)
 // Perception: sight cone and line of sight a few times a second.
 u.look-=dt
 if(u.look<=0){
  u.look=.2+random()*.12
  const cone=u.state==='idle'?1.3:3.2,diff=abs(wrap(face-u.yaw))
  let can=dist<K.sight*(u.state==='idle'?1:1.5)&&diff<cone
  if(can)can=w.los(new V(u.pos.x,u.pos.y+K.height*.8,u.pos.z),w.chest())
  u.seen=can?1:0
  if(can){
   u.last.copy(P)
   if(u.state!=='engage'){u.aggro+=u.state==='idle'?.6:1;if(u.aggro>=1||dist<14)aggro(u,w)}
  }else u.aggro=max(0,u.aggro-.12)
 }
 let speed=0,heading=u.yaw
 if(u.state==='idle'){
  if(u.route){
   const p=u.route[u.leg%u.route.length],ex=p[0]-u.pos.x,ez=p[1]-u.pos.z,d=hypot(ex,ez)
   if(u.wait>0)u.wait-=dt
   else if(d<.9){u.leg++;u.wait=rnd(1.5,3.5)}
   else{heading=atan2(ex,ez);speed=K.walk}
  }
  if(speed)u.yaw=turn(u.yaw,heading,dt*2.2)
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
 u.pos.y=u.act==='leap'?u.pos.y:w.floor
 u.group.position.copy(u.pos);u.group.rotation.y=u.yaw
}
function aggro(u,w){
 if(u.state==='engage')return
 u.state='engage';u.act='roar';u.actT=.85;u.play('Roar',.15,2.9,true)
 w.noise(u.pos,26,u)
}
function cooldown(u){u.cool=rnd(u.K.cool[0],u.K.cool[1])}
// Returns nothing; movement is applied inside because each style moves differently.
function engage(u,w,dt,dist,face){
 const K=u.K,P=w.player
 u.actT-=dt;u.cool-=dt
 const toward=(speed,h=face)=>{u.yaw=turn(u.yaw,h,dt*(K.style==='bruiser'?3.2:6));drive(u,w,u.yaw,speed,dt);locomote(u,speed)}
 if(!u.seen&&u.act==='move'){
  // Lost sight: run to where the pilot was last seen, then give up.
  const ex=u.last.x-u.pos.x,ez=u.last.z-u.pos.z,d=hypot(ex,ez)
  if(d<3){u.state='alert';u.alertT=5;u.play('Idle',.3);return 0}
  toward(K.run,atan2(ex,ez));return 0
 }
 switch(u.act){
  case 'roar':
   u.yaw=turn(u.yaw,face,dt*5);
   if(u.actT<=0){u.act='move';u.play('Run',.2)}
   return 0
  case 'attack':{
   // Windup tracks the pilot, then locks just before the strike.
   if(u.actT>.18+u.fixT)u.yaw=turn(u.yaw,face,dt*5)
   u.atkT+=dt
   if(!u.struck&&u.atkT>=K.windup){u.struck=true;strike(u,w,dist,face)}
   if(u.atkT>=u.atkLen){u.act='move';cooldown(u);u.play('Idle',.15)}
   return 0
  }
  case 'leap':{
   const L=u.leapData;L.t+=dt;const k=min(1,L.t/L.dur)
   u.pos.x=L.from.x+(L.to.x-L.from.x)*k;u.pos.z=L.from.z+(L.to.z-L.from.z)*k
   u.pos.y=w.floor+sin(PI*k)*3.4
   u.yaw=turn(u.yaw,atan2(L.to.x-L.from.x,L.to.z-L.from.z),dt*8)
   if(k>=1){
    u.pos.y=w.floor;w.collide(u.pos,u.radius,u)
    const d=hypot(P.x-u.pos.x,P.z-u.pos.z)
    w.hooks.fx?.wave(new V(u.pos.x,w.floor+.3,u.pos.z),5);w.hooks.kick?.(.05,.05)
    if(d<K.slam||d<2.8&&abs(P.y-w.floor)<3)dealToPlayer(u,w,K.dmg+4,new V(P.x-u.pos.x,.3,P.z-u.pos.z).normalize())
    u.act='recover';u.actT=.7;u.play('Idle',.2)
   }
   return 0
  }
  case 'recover':
   if(u.actT<=0){u.act='move';cooldown(u)}
   return 0
 }
 // ---- move / choose an attack ----
 const style=K.style
 if(style==='charger'){
  const sp=dist>10?K.rush:K.run
  if(dist>K.reach*.9)toward(sp);else{u.yaw=turn(u.yaw,face,dt*8);locomote(u,0)}
  if(dist<=K.reach&&u.cool<=0)beginAttack(u,w,'Attack',K.windup)
 }else if(style==='bruiser'){
  if(dist>K.reach*.85)toward(K.run);else{u.yaw=turn(u.yaw,face,dt*3);locomote(u,0)}
  if(dist<=K.reach&&u.cool<=0)beginAttack(u,w,'Attack',K.windup)
 }else if(style==='leaper'){
  if(dist>K.reach*.9)toward(K.run);else{u.yaw=turn(u.yaw,face,dt*8);locomote(u,0)}
  if(u.cool<=0){
   if(dist<=K.reach)beginAttack(u,w,'Attack',K.windup)
   else if(dist>=K.leapRange[0]&&dist<=K.leapRange[1]&&u.seen){
    u.act='leap';u.leapData={from:u.pos.clone(),to:new V(P.x-sin(face)*1.2,w.floor,P.z-cos(face)*1.2),t:0,dur:.8}
    u.play('Attack',.1,.55,true);w.hooks.sound?.combat('charge')
   }
  }
 }else if(style==='spitter'){
  const [lo,hi]=K.range
  if(dist<lo*.55){
   // Too close: scramble away, then turn and spit.
   const h=face+PI;u.yaw=turn(u.yaw,h,dt*7);drive(u,w,u.yaw,K.run*1.05,dt);locomote(u,K.run)
   if(dist<K.reach&&u.cool<=0)beginAttack(u,w,'Attack',K.windup,true)
  }else if(dist>hi)toward(K.run)
  else{
   u.strafeT-=dt;if(u.strafeT<=0){u.strafe=-u.strafe;u.strafeT=rnd(1.2,2.6)}
   u.yaw=turn(u.yaw,face,dt*6);drive(u,w,face+u.strafe*1.4,K.walk*1.3,dt);locomote(u,K.walk*1.3)
   if(u.cool<=0&&u.seen)beginAttack(u,w,'Attack',K.windup)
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
 // The Attack clip lands its hit near 0.5 s; scale playback so that moment matches the windup.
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
  const reach=(K.slam??K.reach)+(K.style==='bruiser'||K.style==='thrower'?0:.2)
  const front=hypot(P.x-(u.pos.x+sin(u.yaw)*1.3),P.z-(u.pos.z+cos(u.yaw)*1.3))
  const hit=K.slam?hypot(P.x-u.pos.x,P.z-u.pos.z)<reach+.6:front<reach*.8&&abs(wrap(face-u.yaw))<1
  if(K.slam){
   w.hooks.fx?.wave(new V(u.pos.x+sin(u.yaw)*2,w.floor+.3,u.pos.z+cos(u.yaw)*2),K.slam*1.4);w.hooks.kick?.(.08,.06)
   w.hooks.boom?.(new V(u.pos.x+sin(u.yaw)*2.2,w.floor+.3,u.pos.z+cos(u.yaw)*2.2),new V(0,1,0),1.2)
  }
  if(hit&&abs(P.y-u.pos.y)<3.4)dealToPlayer(u,w,K.dmg,dir)
  return
 }
 const o=new V(u.pos.x+sin(u.yaw)*.9,u.pos.y+K.height*.78,u.pos.z+cos(u.yaw)*.9)
 const aim=new V().subVectors(w.chest(),o)
 const d=aim.length();aim.normalize()
 if(K.style==='spitter'){
  const sp=.03+d*.0008;aim.x+=rnd(-sp,sp);aim.y+=rnd(-sp,sp);aim.z+=rnd(-sp,sp);aim.normalize()
  w.fireBolt(o,aim,{speed:34,dmg:K.dmg,owner:u,color:0xa6ff3a,life:2.6})
 }else{
  w.fireBolt(o,aim,{speed:22,dmg:0,owner:u,color:0xff6a1a,shell:true,life:d/22+.8,blast:{r:4.6,dmg:K.dmg+6,player:K.dmg-6}})
 }
 w.hooks.fx?.flash(o,K.style==='spitter'?0xa6ff3a:0xff7a2a,2,.12);w.hooks.sound?.combat('hostile')
}
