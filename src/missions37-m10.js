import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
const V=T.Vector3

// Mission 10 / Reactor Siege
// Coastal nuclear facility under multi-wave siege with a hostage held near the central dome.
// Special mechanic: fly through any of the 3 glowing cyan Tesla Shield Gates to activate a
// temporary protective energy shield (72% incoming damage reduction for 12s)!
export const rescue10={
 id:'reactor-siege',
 title:'Reactor Siege',
 location:'Blackwater Coastal Reactor  /  Pacific Shelf',
 introSeconds:6.0,
 origin:[19000,0,9400],
 briefing:'Hostile forces have seized the Blackwater Coastal Reactor and trapped a VIP hostage inside the lockup pod. Fly through the cyan Tesla Shield Gates for temporary energy shielding, shatter the hostage lockdown generator, and hold the reactor against three assault waves!',
 outro:'The hostage is extracted and all three assault waves are broken. Blackwater Reactor remains stable.',
 objectives:[
  {id:'rescue',kind:'main',text:'Destroy the hostage lockdown generator'},
  {id:'wave1',kind:'main',text:'Repel Wave 1: Aerial gunship & drones',max:5},
  {id:'wave2',kind:'main',text:'Repel Wave 2: Battlesuits & armored APCs',max:5,hidden:true},
  {id:'wave3',kind:'main',text:'Defeat the Siege Command Gunship',hidden:true},
  {id:'tesla_use',kind:'side',text:'Activate a Tesla Energy Shield gate in flight'},
  {id:'plant_hp',kind:'side',text:'Keep Coastal Reactor above 70% integrity'}
 ],
 statRows:w=>[
  ['Reactor integrity',Math.max(0,Math.round(100*w.s.plant.hp/w.s.plant.maxHp))+'%'],
  ['Tesla shields used',String(w.s.shieldUses)],
  ['Waves cleared',String(w.s.waveCleared)+' / 3']
 ],
 bossHint:(w,b)=>'Fly through cyan Tesla Shield Gates to soak the gunship\'s heavy missile barrages!',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={
   plant:null,lockPod:null,gates:[],wave1:[],wave2:[],boss:null,
   wave2On:false,wave3On:false,waveCleared:0,shieldT:0,shieldUses:0,promptT:0
  }
  w.s=S
  w.bounds={x0:ox-280,x1:ox+280,z0:oz-280,z1:oz+280}

  K.ground(w,420,420,ox,oz)
  K2.waterPlane(w,820,820,ox,oz,0x123e5c)
  K.road(w,...P(0,180),...P(0,-160),12)
  K.road(w,...P(-160,0),...P(160,0),12)

  // Central Coastal Nuclear Plant + surrounding industrial buildings
  S.plant=K2.nuclearPlant(w,...P(0,0),{name:'Coastal Nuclear Reactor',hp:1600})
  for(const [x,z,sx,sz,h] of [[-78,-62,20,16,10],[78,-62,20,16,10],[-78,62,18,16,9],[78,62,18,16,9]])K.block(w,...P(x,z),sx,sz,h)

  // Hostage lockdown pod beside the reactor dome
  S.lockPod=K2.reactor(w,ox+34,0,oz+28,{name:'Hostage Lockdown Generator',hp:190,color:0xffaa2a,radius:3.6,height:7.5})

  // Three glowing cyan Tesla Shield Gates orbiting the facility!
  for(const [x,y,z] of [[-62,24,0],[62,24,0],[0,28,-68]]){
   S.gates.push(K2.teslaGate(w,ox+x,y,oz+z,{r:11}))
  }

  // Wave 1: 1 assault gunship + 4 hunter drones targeting the reactor
  S.wave1.push(K.gunship(w,ox-90,34,oz-115,{name:'Siege Gunship 1',hp:360,boss:false,center:new V(ox,w.floor,oz),radius:85,alt:34,targetFn:()=>S.plant}))
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2+.4
   S.wave1.push(K.drone(w,ox+Math.cos(a)*110,24,oz+Math.sin(a)*110,{name:'Siege Drone '+(i+1),hp:95,speed:19,targetFn:()=>S.plant}))
  }

  w.phase='Wave 1  /  Hostage rescue'
  return {pos:new V(ox,w.floor,oz+135),yaw:0}
 },

 onStart(w){
  w.prompt='Fly through cyan Tesla Rings for a protective shield  /  Free the hostage & defend the reactor!'
  w.s.promptT=7
  w.say('Reactor Siege  /  Tesla Shield Gates online around the facility!',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(!S.plant.alive){w.fail('Blackwater Coastal Reactor suffered a meltdown!');return}

  // Tesla Shield Gate trigger & timer!
  if(S.shieldT>0){
   S.shieldT=Math.max(0,S.shieldT-dt)
   if(S.shieldT===0)w.say('Tesla Energy Shield depleted  /  Pass through a cyan ring to recharge',2.2)
  }
  for(const g of S.gates){
   if(g.cool<=0&&g.pos.distanceTo(pl)<g.r+2.5){
    g.cool=8
    S.shieldT=12
    S.shieldUses++
    w.hooks.fx?.flash(pl.clone().add(new V(0,1.2,0)),0x3cf0ff,5,.25)
    w.hooks.sound?.click?.()
    w.say('TESLA SHIELD ACTIVE (12s)  /  Incoming damage reduced 72%!',2.4)
    if(!w.obj('tesla_use').done)w.complete('tesla_use')
   }
  }

  if(!S.lockPod.alive&&!w.obj('rescue').done){
   w.complete('rescue')
   w.say('Hostage pod unlocked  /  VIP safely evacuated by rescue chopper!',3.0)
  }

  // Wave 1 tracking
  const w1Down=S.wave1.filter(u=>!u.alive).length
  w.progress('wave1',w1Down)

  // Spawn Wave 2 once Wave 1 is down
  if(w1Down>=S.wave1.length&&!S.wave2On){
   S.wave2On=true;S.waveCleared=1
   w.reveal('wave2')
   w.phase='Wave 2  /  Heavy assault'
   w.say('Wave 2 inbound! Enemy Battlesuits & armored APCs converging on the reactor!',3.4)
   const [ox,oz]=[w.origin.x,w.origin.z]
   for(let i=0;i<3;i++)S.wave2.push(K2.battlesuit(w,ox+(i-1)*75,26,oz-120,{name:'Siege Battlesuit '+(i+1),hp:175,speed:21}))
   S.wave2.push(
    K.apc(w,ox-115,oz+10,{route:[[ox-115,oz+10],[ox-45,oz+10]]}),
    K.apc(w,ox+115,oz+10,{route:[[ox+115,oz+10],[ox+45,oz+10]]})
   )
  }
  if(S.wave2On){
   const w2Down=S.wave2.filter(u=>!u.alive).length
   w.progress('wave2',w2Down)
   if(w2Down>=S.wave2.length&&!S.wave3On){
    S.wave3On=true;S.waveCleared=2
    w.reveal('wave3')
    w.phase='Wave 3  /  Final barrage'
    w.say('FINAL WAVE! Siege Command Gunship descending for a missile barrage!',3.5)
    const [ox,oz]=[w.origin.x,w.origin.z]
    const boss=K.gunship(w,ox,42,oz-165,{
     name:'Siege Command Gunship',hp:1180,boss:true,
     center:new V(ox,w.floor,oz),radius:86,alt:34,
     targetFn:(world,g)=>g.phase===1&&world.player.distanceTo(g.pos)>130?S.plant:null
    })
    boss.hint=world=>rescue10.bossHint(world,boss)
    S.boss=boss;w.boss=boss
   }
  }
  if(S.wave3On&&S.boss&&!S.boss.alive&&!w.obj('wave3').done){
   S.waveCleared=3;w.complete('wave3');w.boss=null
  }

  if(rescue10.isComplete(w)&&S.plant.hp/S.plant.maxHp>=.7&&!w.obj('plant_hp').done){
   w.complete('plant_hp')
  }

  // Waypoints
  if(S.lockPod.alive)w.mark(new V(S.lockPod.pos.x,w.floor+9,S.lockPod.pos.z),'HOSTAGE POD','main')
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),'COMMAND GUNSHIP','main')
  for(const u of [...S.wave1,...S.wave2].filter(e=>e.alive).slice(0,3))w.mark(u.pos.clone().add(new V(0,3,0)),'HOSTILE','main')
  if(S.shieldT<=0){
   const nearG=S.gates.slice().sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))[0]
   if(nearG)w.mark(nearG.pos.clone(),'TESLA SHIELD','side')
  }
 },

 isComplete:w=>w.obj('rescue')?.done&&w.obj('wave1')?.done&&w.obj('wave2')?.done&&w.obj('wave3')?.done
}
