import * as T from 'three'
import * as K from './missions37-kit.js'
const V=T.Vector3
const {hypot,sin,cos,min,max,random}=Math

// Mission 1 / Escape
// A captive pilot breaks out of a militia workshop, dismantles the camp that held
// them and leaves through the main gate after a heavy tank breaks in.
//
// Local frame: x east, z south, origin at the camp centre. The player starts in
// the workshop at the south end looking north, towards the main gate.
export const escape01={
 id:'escape',
 title:'Escape',
 location:'Redwater Militia camp  /  Karak Basin',
 introSeconds:6.5,
 origin:[6200,0,6200],
 briefing:'The Redwater Militia kept you in a workshop to build them weapons. You built a way out instead. Break the door, take the camp apart and drive out whatever armor they send after you.',
 outro:'You are clear of the camp. The militia lost its armory, its carriers and its armor in one night.',
 objectives:[
  {id:'breakout',kind:'main',text:'Break out of the workshop'},
  {id:'soldiers',kind:'main',text:'Eliminate the garrison',max:10,hidden:true},
  {id:'vehicles',kind:'main',text:'Destroy the armed carriers',max:2,hidden:true},
  {id:'depots',kind:'main',text:'Destroy the weapons depots',max:3,hidden:true},
  {id:'tank',kind:'main',text:'Defeat the armored tank',hidden:true},
  {id:'escape',kind:'main',text:'Escape through the main gate',hidden:true},
  {id:'tower',kind:'side',text:'Destroy the radio tower  (no reinforcements)'},
  {id:'chain',kind:'side',text:'Eliminate 3 enemies with one explosion'}
 ],
 statRows:w=>[['Depots destroyed',w.count('depot')+' / 3'],['Largest blast',w.stats.bestBlast+' kills']],
 bossHint:(w,b)=>b.act==='aim'?(b.locked?'Shell locked  /  Move now':'Cannon charging'):b.act==='rev'?'Charge incoming  /  Sidestep':b.stun>0?'Vent exposed  /  Hit the rear':'Frontal armor deflects  /  Flank it',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={step:0,stepT:0,speedT:0,last:new V(),moved:0,gateOpen:false,warn:-1,bossOn:false,escapeOn:false,
   reinforced:0,towerCalled:true,tip:{melee:false,barrel:false,depot:false},apcWake:0,ring:null}
  w.s=S
  w.bounds={x0:ox-130,x1:ox+130,z0:oz-170,z1:oz+100}

  K.ground(w,280,290,ox,oz-35)
  K.road(w,...P(0,60),...P(0,-92),9);K.road(w,...P(0,-92),...P(0,-168),9);K.road(w,...P(-95,10),...P(95,10),6)
  K.rocks(w,70,{x0:ox-130,x1:ox+130,z0:oz-170,z1:oz+100})

  // Perimeter. The north gate is a heavy door that stays shut until the tank arrives.
  const wl=(x0,z0,x1,z1)=>K.wall(w,...P(x0,z0),...P(x1,z1),{h:4.6})
  wl(-110,-90,-7,-90);wl(7,-90,110,-90);wl(-110,-90,-110,90);wl(110,-90,110,90);wl(-110,90,110,90)
  S.gate=K.door(w,...P(0,-90),{width:14,h:5,name:'Main gate',hp:500})
  S.gate.invuln=true
  for(const [x,z] of [[-104,-84],[104,-84],[-104,84],[104,84]])K.watchtower(w,...P(x,z))

  // Workshop: the prison. Closed roof, a single steel door facing the camp.
  const wx=(x0,z0,x1,z1)=>K.wall(w,...P(x0,z0),...P(x1,z1),{h:4.6,th:1,m:K.palette.conc()})
  wx(-17,84,17,84);wx(-17,60,-17,84);wx(17,60,17,84);wx(-17,60,-3.5,60);wx(3.5,60,17,60)
  const roof=K.B(K.palette.steel(),35,.4,25,ox,w.floor+4.8,oz+72,w.root)
  w.addSolid(ox-17.5,w.floor+4.6,oz+59.5,ox+17.5,w.floor+5,oz+84.5,{walk:true,mesh:roof})
  S.door=K.door(w,...P(0,60),{width:7,h:4.4,name:'Steel door',hp:140})
  // Workbenches and the half-built prototype the pilot made.
  K.crate(w,...P(-12,80),{s:1.6,stack:2});K.crate(w,...P(-9,80),{s:1.6});K.crate(w,...P(12,79),{s:1.8,stack:2});K.crate(w,...P(-13,66),{s:1.4})
  const bench=K.B(K.palette.steel(),9,1,2.4,ox+4,w.floor+.5,oz+80,w.root)
  w.addSolid(ox-.6,w.floor,oz+78.8,ox+8.6,w.floor+1,oz+81.2,{walk:true,mesh:bench})
  const lampA=K.B(K.palette.lamp(),.5,.2,.5,ox-8,w.floor+4.5,oz+72,w.root);lampA.material=K.mat('warm',0xffd9a0,.5,0,{emissive:0xffcf90,emissiveIntensity:1.8})
  const lampB=lampA.clone();lampB.position.set(ox+8,w.floor+4.5,oz+72);w.root.add(lampB)

  // Camp: cover, tents, trucks and fuel.
  for(const [x,z,s,k] of [[-30,22,1.5,2],[-26,24,1.5,1],[30,12,1.6,2],[34,14,1.6,1],[-8,-12,1.7,2],[10,-35,1.6,2],[-52,-30,1.5,1],[44,-48,1.6,2],[-18,38,1.5,1]])K.crate(w,...P(x,z),{s,stack:k,yaw:random()*3})
  for(const [x,z,l,y] of [[-20,-12,8,0],[22,-25,9,0],[-5,28,8,1.57],[52,28,8,0],[-60,18,8,1.57],[18,-60,9,0]])K.sandbags(w,...P(x,z),l,y)
  K.tent(w,...P(-80,32),.25);K.tent(w,...P(-90,54),-.2);K.tent(w,...P(80,40),.1)
  K.truck(w,...P(72,-8),1.2);K.truck(w,...P(-74,-44),.2)
  const barrels=[[-60,-6],[-58,-9],[-63,-8],[-61,-3],[0,-6],[2,-9],[-2,-9],[50,26],[53,28],[48,29],[-14,-72],[-17,-74],[15,-72],[17,-70],[34,-18],[36,-20],[-46,-18]]
  for(const [x,z] of barrels)K.barrel(w,...P(x,z))
  S.depots=[K.depot(w,...P(-72,-20),{name:'West depot'}),K.depot(w,...P(78,-30),{name:'East depot'}),K.depot(w,...P(-45,-72),{name:'North depot'})]
  S.tower=K.tower(w,...P(60,-60))

  // Garrison. Patrols watch the lanes, guards hold the depots and gate.
  const rt=(...pts)=>pts.map(p=>P(...p))
  const S0=(x,z,o={})=>{const u=K.soldier(w,...P(x,z),o);u.garrison=true;return u}
  S0(-30,40,{route:rt([-30,40],[-30,-20]),yaw:3.14});S0(30,40,{route:rt([30,40],[30,-10]),yaw:3.14})
  S0(-12,-75,{yaw:0});S0(12,-75,{yaw:0});S0(-85,10,{route:rt([-85,10],[-62,-30]),yaw:3.14})
  S0(70,-22,{yaw:1.5});S0(86,-38,{yaw:-1.5,hold:true});S0(-40,-66,{role:'heavy',yaw:1.5})
  S0(55,-55,{yaw:3.14});S0(-80,40,{yaw:2})
  // Armored carriers: one patrols, one waits until the alarm.
  S.apcA=K.apc(w,...P(-50,-45),{route:rt([-50,-45],[50,-45],[50,30],[-50,30]),yaw:1.57})
  S.apcB=K.apc(w,...P(88,16),{yaw:-1.57})
  S.apcs=[S.apcA,S.apcB]
  // Escape zone beyond the gate.
  const ring=new T.Mesh(new T.CylinderGeometry(12,12,.4,40,1,true),new T.MeshBasicMaterial({color:0x5cf0ff,transparent:true,opacity:.0,side:T.DoubleSide,depthWrite:false,toneMapped:false}))
  ring.position.set(ox,w.floor+.2,oz-150);w.root.add(ring);S.ring=ring
  S.escapePos=new V(ox,w.floor,oz-150)
  w.phase='Breakout'
  w.prompt=null
  return {pos:new V(ox,w.floor,oz+74),yaw:0}
 },

 onStart(w){
  w.s.step=0;w.s.stepT=0
  w.prompt='Move  [W A S D]'
  w.say('Objective  /  Break out of the workshop',2.8)
 },

 onBlast(w,{kills}){
  if(kills>=3)w.complete('chain')
 },

 update(w,dt){
  const S=w.s,pl=w.player
  // ---- Tutorial prompts, taught through play -------------------------------------------
  S.stepT+=dt
  const sp=hypot(pl.x-S.last.x,pl.z-S.last.z)/max(dt,1e-3);S.last.copy(pl)
  if(!S.gateOpen){
   if(S.step===0){if(hypot(pl.x-w.origin.x,pl.z-(w.origin.z+74))>5){S.step=1;S.stepT=0;w.prompt='Sprint  [Shift]  while moving'}}
   else if(S.step===1){if(sp>9||S.stepT>9){S.step=2;S.stepT=0;w.prompt='Fire the pulse  [Left Mouse]  /  Break the door'}}
   if(S.step>=2&&S.door.alive&&S.stepT>14)w.prompt='Hold  [Right Mouse]  for the beam  /  Break the door'
  }
  if(!S.door.alive&&!S.gateOpen){
   S.gateOpen=true;w.complete('breakout');w.phase='Camp assault'
   for(const id of ['soldiers','vehicles','depots'])w.reveal(id)
   w.prompt='Strike close  [J]  /  Guard  [K]  /  Hit the fuel barrels'
   S.promptT=7
   w.checkpoint={pos:new V(w.origin.x,w.floor,w.origin.z+50),yaw:0}
   w.dormant=false
  }
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  // ---- Progress tracking -----------------------------------------------------------------
  if(S.gateOpen){
   w.progress('soldiers',w.units.filter(u=>u.type==='soldier'&&u.garrison&&!u.alive).length)
   w.progress('vehicles',S.apcs.filter(a=>!a.alive).length)
   w.progress('depots',S.depots.filter(d=>!d.alive).length)
  }
  if(!S.tower.alive&&!w.obj('tower').done){w.complete('tower');S.towerCalled=false;w.say('Radio tower down  /  No more reinforcements',2.6)}
  // Reinforcements: one squad after each depot falls, but only while the radio works.
  const fallen=S.depots.filter(d=>!d.alive).length
  while(S.reinforced<fallen&&S.reinforced<2){S.reinforced++;if(S.tower.alive)call(w,3,'Reinforcements at the north wall')}
  // The second carrier waits for the alarm, then joins in.
  if(w.alertLevel===2){S.apcWake+=dt;if(S.apcWake>3&&S.apcB.alive&&!S.apcB.alert){S.apcB.alert=true;w.say('Second carrier moving',1.8)}}
  // ---- Tips that appear when they matter ------------------------------------------------------
  if(S.gateOpen&&!S.tip.barrel&&S.promptT<=0){
   for(const b of w.units){
    if(b.type!=='barrel'||!b.alive||hypot(b.pos.x-pl.x,b.pos.z-pl.z)>38)continue
    if(w.units.some(u=>u.type==='soldier'&&u.alive&&hypot(u.pos.x-b.pos.x,u.pos.z-b.pos.z)<7)){S.tip.barrel=true;w.prompt='Explosive barrels  /  Shoot them next to enemies';S.promptT=5;break}
   }
  }
  // ---- Armored phase ----------------------------------------------------------------------------
  const camp=w.obj('soldiers').done&&w.obj('vehicles').done&&w.obj('depots').done
  if(camp&&!S.bossOn&&S.warn<0){
   S.warn=0;w.phase='Armored threat';w.say('Heavy armor approaching the main gate',3.2);w.prompt='Get clear of the gate  /  Keep moving'
   S.promptT=4
  }
  if(S.warn>=0&&!S.bossOn){
   S.warn+=dt;w.hooks.kick?.(.025+.018*min(S.warn,3),.05)
   if(S.warn>3.4){
    S.bossOn=true
    S.gate.invuln=false;w.hurtUnit(S.gate,9999,{blast:false,source:'tank'})
    w.explode(new V(w.origin.x,w.floor+2.5,w.origin.z-90),11,40,{source:'gate',player:14})
    const t=K.tank(w,w.origin.x,w.origin.z-128,0)
    t.enterTo=new V(w.origin.x,w.floor,w.origin.z-46)
    S.tankUnit=t;w.boss=t
    t.hint=bossHint
    w.reveal('tank');w.checkpoint={pos:new V(w.origin.x,w.floor,w.origin.z+20),yaw:0}
   }
  }
  if(S.bossOn&&!S.escapeOn){
   if(!S.tankUnit.alive){
    S.escapeOn=true;w.complete('tank');w.phase='Escape';w.reveal('escape');w.boss=null
    w.say('Tank destroyed  /  Get out through the gate',3)
    S.ring.material.opacity=.45
   }
  }
  if(S.escapeOn&&!w.obj('escape').done){
   if(hypot(pl.x-S.escapePos.x,pl.z-S.escapePos.z)<12)w.complete('escape')
   S.ring.scale.y=1+.2*sin(w.time*3)
  }
  // ---- Waypoints ----------------------------------------------------------------------------------
  if(!S.gateOpen)w.mark(new V(S.door.pos.x,w.floor+2,S.door.pos.z),'DOOR','main')
  else if(!S.bossOn){
   for(const d of S.depots)if(d.alive)w.mark(new V(d.pos.x,w.floor+5,d.pos.z),'DEPOT','main')
   const a=S.apcs.filter(v=>v.alive).sort((p,q)=>p.pos.distanceTo(pl)-q.pos.distanceTo(pl))[0]
   if(a)w.mark(new V(a.pos.x,w.floor+3,a.pos.z),'ARMED CARRIER','main')
   if(S.tower.alive&&S.tower.pos.distanceTo(pl)<90)w.mark(new V(S.tower.pos.x,w.floor+22,S.tower.pos.z),'RADIO','side')
  }
  if(S.escapeOn&&!w.obj('escape').done)w.mark(S.escapePos.clone().setY(w.floor+4),'EXIT','main')
 },

 isComplete:w=>w.obj('escape')?.done&&w.obj('tank')?.done&&w.obj('breakout')?.done
}

function bossHint(w){return escape01.bossHint(w,w.boss)}
function call(w,n,text){
 w.say(text,2.4)
 for(let i=0;i<n;i++){
  const x=(i-(n-1)/2)*7,u=K.soldier(w,w.origin.x+x,w.origin.z-80,{yaw:3.14})
  u.state='alert';u.alertT=10;u.last.copy(w.player);u.aggro=1
 }
}
