import * as T from 'three'
import * as K from './missions37-kit.js'
import * as Monsters from './missions37-monsters.js'
import {buildPrison} from './missions37-prison.js'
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
 location:'Redwater Militia prison camp  /  Karak Basin',
 assets:['prison'],
 introSeconds:3.2,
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
  // Local frame = the compound's frame: x east, z south, gate in the north wall.
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={step:0,stepT:0,last:new V(),gateOpen:false,warn:-1,bossOn:false,escapeOn:false,reinforced:0,
   tip:{melee:false,barrel:false},apcWake:0,ring:null,spawnZ:47}
  w.s=S
  w.bounds={x0:ox-96,x1:ox+96,z0:oz-150,z1:oz+84}
  K.ground(w,420,330,ox,oz-35)
  K.road(w,...P(0,38),...P(0,-60),9);K.road(w,...P(0,-60),...P(0,-140),9)
  K.rocks(w,60,{x0:ox-170,x1:ox+170,z0:oz-190,z1:oz+100})
  const prison=buildPrison(w,true)
  S.prison=!!prison
  if(!prison){
   // Fallback walls when the model is unavailable (tests, failed load).
   const wl=(x0,z0,x1,z1)=>K.wall(w,...P(x0,z0),...P(x1,z1),{h:6})
   wl(-68,-60,-14,-60);wl(14,-60,68,-60);wl(-68,-60,-68,60);wl(68,-60,68,60);wl(-68,60,68,60)
  }
  // The main gate sits in the gap of the north wall. It stays shut until the tank arrives.
  S.gate=K.door(w,...P(0,-60),{width:28,h:6.5,name:'Main gate',hp:500})
  S.gate.invuln=true
  for(const sx of [-1,1]){K.block(w,...P(sx*15.2,-60),2.6,3.2,8,{m:K.palette.conc(),roof:K.palette.conc()})}

  // Detention block: the pilot's cell complex. A hollow concrete shell with one steel door.
  const wx=(x0,z0,x1,z1)=>K.wall(w,...P(x0,z0),...P(x1,z1),{h:6.4,th:1,m:K.palette.wall()})
  wx(-19,54,19,54);wx(-19,40,-19,54);wx(19,40,19,54);wx(-19,40,-3.5,40);wx(3.5,40,19,40)
  const roof=K.B(K.palette.conc(),40.4,.5,15.4,ox,w.floor+6.65,oz+47,w.root)
  w.addSolid(ox-20.2,w.floor+6.4,oz+39.3,ox+20.2,w.floor+6.9,oz+54.7,{walk:true,mesh:roof})
  S.door=K.door(w,...P(0,40),{width:7,h:4.6,name:'Steel door',hp:140})
  for(const [x,z,s,k] of [[-14,50,1.6,2],[-11,50,1.6,1],[14,49,1.8,2],[-15,44,1.4,1]])K.crate(w,...P(x,z),{s,stack:k})
  const bench=K.B(K.palette.steel(),9,1,2.4,ox+5,w.floor+.5,oz+51,w.root)
  w.addSolid(ox+.4,w.floor,oz+49.8,ox+9.6,w.floor+1,oz+52.2,{walk:true,mesh:bench})
  const warm=K.mat('warm',0xffd9a0,.5,0,{emissive:0xffcf90,emissiveIntensity:1.8})
  for(const x of [-10,10]){const l=K.B(warm,.7,.2,.7,ox+x,w.floor+6.1,oz+47,w.root)}

  // Camp dressing: cover, fuel, vehicles. Everything sits on the compound's paths and lawns.
  for(const [x,z,s,k] of [[-26,18,1.5,2],[26,10,1.6,2],[-8,-12,1.7,2],[14,-28,1.6,2],[-52,-30,1.5,1],[44,-30,1.6,2],[-12,26,1.5,1],[28,-8,1.5,1]])K.crate(w,...P(x,z),{s,stack:k,yaw:(x*7%6)/2})
  for(const [x,z,l,y] of [[-22,-10,8,0],[20,-22,9,0],[-6,22,8,1.57],[46,4,8,1.57],[-46,0,8,1.57],[16,-50,9,0]])K.sandbags(w,...P(x,z),l,y)
  K.truck(w,...P(-62,-12),1.57);K.truck(w,...P(58,14),1.57)
  const barrels=[[-50,-10],[-48,-13],[-53,-12],[-51,-7],[0,-6],[2,-9],[-2,-9],[52,-18],[55,-20],[50,-21],[-16,-54],[-19,-52],[16,-52],[18,-50],[30,-22],[32,-24],[-34,-24]]
  for(const [x,z] of barrels)K.barrel(w,...P(x,z))
  S.depots=[K.depot(w,...P(-52,-20),{name:'West depot'}),K.depot(w,...P(56,-28),{name:'East depot'}),K.depot(w,...P(-20,-47),{name:'North depot'})]
  S.tower=K.tower(w,...P(60,-4))

  // The garrison: five different monster types, each with its own way of fighting.
  const rt=(...pts)=>pts.map(p=>P(...p))
  const M=(kind,x,z,o={})=>{
   const u=Monsters.monster(w,kind,...P(x,z),o)||K.soldier(w,...P(x,z),{...o,role:kind==='cyclops'||kind==='brute'?'heavy':'rifle'})
   u.garrison=true;return u
  }
  M('demon',-48,12,{route:rt([-48,12],[-48,-28]),yaw:3.14});M('demon',48,12,{route:rt([48,12],[48,-28]),yaw:3.14});M('demon',0,-18,{yaw:0})
  M('cyclops',-56,-14,{yaw:1.5});M('cyclops',60,-24,{yaw:-1.5})
  M('gargoyle',30,-34,{yaw:3.14});M('gargoyle',-30,-34,{yaw:3.14})
  M('lurker',-24,-52,{yaw:0});M('lurker',62,-12,{yaw:-1.5})
  M('brute',0,-50,{yaw:0})
  // Armored carriers: one patrols the lanes around the yard, one waits for the alarm.
  S.apcA=K.apc(w,...P(-48,-30),{route:rt([-48,-30],[48,-30],[48,16],[-48,16]),yaw:1.57})
  S.apcB=K.apc(w,...P(54,4),{yaw:-1.57})
  S.apcs=[S.apcA,S.apcB]
  // Escape zone beyond the gate.
  const ring=new T.Mesh(new T.CylinderGeometry(12,12,.4,40,1,true),new T.MeshBasicMaterial({color:0x5cf0ff,transparent:true,opacity:.0,side:T.DoubleSide,depthWrite:false,toneMapped:false}))
  ring.position.set(ox,w.floor+.2,oz-125);w.root.add(ring);S.ring=ring
  S.escapePos=new V(ox,w.floor,oz-125)
  w.phase='Breakout'
  w.prompt=null
  return {pos:new V(ox,w.floor,oz+47),yaw:0}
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
   if(S.step===0){if(hypot(pl.x-w.origin.x,pl.z-(w.origin.z+47))>5){S.step=1;S.stepT=0;w.prompt='Sprint  [Shift]  while moving'}}
   else if(S.step===1){if(sp>9||S.stepT>9){S.step=2;S.stepT=0;w.prompt='Fire the pulse  [Left Mouse]  /  Break the door'}}
   if(S.step>=2&&S.door.alive&&S.stepT>14)w.prompt='Hold  [Right Mouse]  for the beam  /  Break the door'
  }
  if(!S.door.alive&&!S.gateOpen){
   S.gateOpen=true;w.complete('breakout');w.phase='Camp assault'
   for(const id of ['soldiers','vehicles','depots'])w.reveal(id)
   w.prompt='Strike close  [J]  /  Guard  [K]  /  Hit the fuel barrels'
   S.promptT=7
   w.checkpoint={pos:new V(w.origin.x,w.floor,w.origin.z+30),yaw:0}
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
  while(S.reinforced<fallen&&S.reinforced<2){S.reinforced++;if(S.tower.alive)call(w,3,'Reinforcements through the gate')}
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
    w.explode(new V(w.origin.x,w.floor+2.5,w.origin.z-60),11,40,{source:'gate',player:14})
    const t=K.tank(w,w.origin.x,w.origin.z-100,0)
    t.enterTo=new V(w.origin.x,w.floor,w.origin.z-20)
    S.tankUnit=t;w.boss=t
    t.hint=bossHint
    w.reveal('tank');w.checkpoint={pos:new V(w.origin.x,w.floor,w.origin.z+14),yaw:0}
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
  const x=(i-(n-1)/2)*7,kind=['demon','gargoyle','demon'][i%3]
  const u=Monsters.monster(w,kind,w.origin.x+x,w.origin.z-52,{yaw:3.14})||K.soldier(w,w.origin.x+x,w.origin.z-52,{yaw:3.14})
  u.state='alert';u.alertT=10;u.last.copy(w.player);u.aggro=1
 }
}
