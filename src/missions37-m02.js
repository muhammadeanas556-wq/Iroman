import * as T from 'three'
import * as K from './missions37-kit.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3
const {hypot,sin,cos,min,max}=Math

// Mission 2 / First Flight
// Live flight calibration over Aegis Spire HQ is interrupted by a coordinated
// Redwater Syndicate strike: armored troop carriers, hunter drones targeting
// civilian traffic, and the experimental Valkyrie gunship.
export const firstFlight02={
 id:'first-flight',
 title:'First Flight',
 location:'Aegis Spire Proving Grounds  /  Helios Harbor',
 introSeconds:6.0,
 origin:[9400,0,6200],
 briefing:'Run your flight systems through the Aegis Spire test course: lift off, master hover and boost turns, and clear all five navigation gates. Stay sharp — long-range radar is picking up inbound hostiles.',
 outro:'Aegis Spire is secure and civilian lanes are clear. The Syndicate learned the hard way that the new frame owns the sky.',
 objectives:[
  {id:'takeoff',kind:'main',text:'Take off and climb above the plaza'},
  {id:'rings',kind:'main',text:'Fly through the navigation gates',max:5,hidden:true},
  {id:'carriers',kind:'main',text:'Destroy enemy transports attacking HQ',max:3,hidden:true},
  {id:'drones',kind:'main',text:'Stop hunter drones attacking civilians',max:6,hidden:true},
  {id:'gunship',kind:'main',text:'Defeat the Valkyrie gunship',hidden:true},
  {id:'speed_trial',kind:'side',text:'Clear the flight gates in under 45 s'},
  {id:'hq_intact',kind:'side',text:'Keep Aegis Spire HQ above 75% integrity'}
 ],
 statRows:w=>[
  ['HQ integrity',Math.max(0,Math.round(100*(w.s.hq.hp/w.s.hq.maxHp)))+'%'],
  ['Civilians saved',w.s.civs.filter(c=>c.alive).length+' / '+w.s.civs.length]
 ],
 bossHint:(w,b)=>b.act==='lock'?'Missile salvo incoming  /  Evade [L] or Shield [5]':b.act==='stagger'?'Core exposed  /  Focus fire now':'Hit the glowing wing pods for bonus damage',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={
   stage:'takeoff',ringIdx:0,trialStart:0,promptT:0,
   rings:[],carriers:[],raiders:[],drones:[],civs:[],hq:null,gunship:null,wave2:false,attackTimer:0
  }
  w.s=S
  w.bounds={x0:ox-240,x1:ox+240,z0:oz-240,z1:oz+240}

  // Open urban proving grounds: asphalt deck, crossroads, central HQ spire and skyline.
  K.cityGround(w,540,540,ox,oz)
  K.road(w,...P(-240,52),...P(240,52),14)
  K.road(w,...P(-240,-58),...P(240,-58),14)
  K.road(w,...P(0,-240),...P(0,240),14)
  K.road(w,...P(-84,-240),...P(-84,240),11)
  K.road(w,...P(84,-240),...P(84,240),11)

  // Central HQ tower (protectable allied objective).
  S.hq=K.hqStructure(w,...P(0,-16),{name:'Aegis Spire HQ',hp:1200,sx:24,sz:24,h:48})

  // Surrounding city skyscrapers and industrial wings.
  const towers=[
   [-54,-18,22,22,42,0x4cc9ff],[54,-18,22,22,52,0x4cc9ff],
   [-118,-18,26,24,62,0xffa84a],[118,-18,24,26,56,0x4cc9ff],
   [-54,-108,24,22,46,0x5cf0ff],[54,-108,26,24,64,0x4cc9ff],
   [-124,-108,28,28,36,0xffa84a],[124,-108,26,26,44,0x5cf0ff],
   [-54,104,24,22,38,0x4cc9ff],[54,104,24,22,48,0x5cf0ff],
   [-122,104,26,26,54,0x4cc9ff],[122,104,26,26,40,0xffa84a],
   [0,-148,34,22,34,0x4cc9ff]
  ]
  for(const [x,z,sx,sz,h,accent] of towers)K.skyline(w,...P(x,z),sx,sz,h,{accent})

  // Explosive fuel barrels near the plaza approaches for tactical combat.
  for(const [x,z] of [[-24,28],[-21,30],[24,28],[27,26],[-28,-42],[28,-42],[0,18]])K.barrel(w,...P(x,z))

  // Three civilian vehicles cruising along the south & east avenues.
  const rt=(...pts)=>pts.map(p=>P(...p))
  S.civs=[
   K.civilianCar(w,...P(-110,52),{name:'Civilian convoy A',speed:7,route:rt([110,52],[110,-58],[-110,-58],[-110,52])}),
   K.civilianCar(w,...P(40,52),{name:'Civilian convoy B',speed:6.5,route:rt([110,52],[110,-58],[-110,-58],[-110,52])}),
   K.civilianCar(w,...P(84,-20),{name:'Civilian convoy C',speed:7.2,route:rt([84,-130],[-84,-130],[-84,130],[84,130])})
  ]

  // Five flight-test gates spiraling around Aegis Spire (teaches climb, turn, boost).
  const gateDefs=[
   [0,24,18,0],
   [58,34,-18,Math.PI/2],
   [34,44,-82,0.5],
   [-58,38,-56,Math.PI/2],
   [-28,28,34,0.2]
  ]
  for(const [x,y,z,yaw] of gateDefs)S.rings.push(K.ring(w,ox+x,y,oz+z,{r:10,yaw}))

  w.phase='Flight trials'
  w.prompt=null
  return {pos:new V(ox,w.floor,oz+78),yaw:0}
 },

 onStart(w){
  w.prompt='Hold  [Space]  to lift off and climb above the plaza'
  w.say('Flight calibration  /  Lift off with [Space]',3.0)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  // Failure checks: HQ destroyed or all civilian transports lost.
  if(!S.hq.alive){w.fail('Aegis Spire HQ was destroyed by Redwater forces.');return}
  if(S.civs.every(c=>!c.alive)){w.fail('All civilian vehicles in the district were lost.');return}

  // ---- Stage 1: Takeoff & hover calibration --------------------------------------------
  if(S.stage==='takeoff'){
   const alt=pl.y-w.floor
   if(alt>10||w.pilot.flying&&alt>6){
    w.complete('takeoff')
    w.reveal('rings')
    S.stage='rings';S.trialStart=w.time;S.ringIdx=0
    S.rings[0].setActive(true)
    w.phase='Flight course'
    w.prompt='Fly through the cyan gates  /  Hold  [Shift]  for afterburner boost'
    S.promptT=6
   }else{
    w.mark(new V(w.origin.x,w.floor+16,w.origin.z+56),'CLIMB','main')
   }
   return
  }

  // ---- Stage 2: Aerial navigation gates ------------------------------------------------
  if(S.stage==='rings'){
   const cur=S.rings[S.ringIdx]
   if(cur){
    w.mark(cur.pos,'GATE '+(S.ringIdx+1),'main')
    if(cur.pos.distanceTo(pl)<cur.r+3.5){
     cur.pass()
     S.ringIdx++
     w.progress('rings',S.ringIdx)
     if(S.ringIdx===2){w.prompt='Hold  [Shift]  while flying forward to boost between towers';S.promptT=4.5}
     if(S.ringIdx<S.rings.length){
      S.rings[S.ringIdx].setActive(true)
     }else{
      if(w.time-S.trialStart<=45)w.complete('speed_trial')
      beginRaid(w)
     }
    }
   }
   return
  }

  // ---- Stage 3: HQ Defense against armored transports & raiders -----------------------
  if(S.stage==='raid'){
   // Transports periodically fire at HQ if still alive and close.
   S.attackTimer+=dt
   if(S.attackTimer>2.6){
    S.attackTimer=0
    for(const a of S.carriers){
     if(!a.alive)continue
     const d=a.pos.distanceTo(S.hq.pos)
     if(d<95){
      const o=new V(a.pos.x,a.pos.y+2.8,a.pos.z)
      const tgt=new V(S.hq.pos.x,w.floor+12,S.hq.pos.z)
      w.fireBolt(o,tgt.sub(o).normalize(),{speed:64,dmg:28,owner:a,color:0xff7a2a,life:2.2})
     }
    }
   }
   const down=S.carriers.filter(c=>!c.alive).length
   w.progress('carriers',down)
   for(const a of S.carriers)if(a.alive)w.mark(new V(a.pos.x,w.floor+3.5,a.pos.z),'TRANSPORT','main')
   if(down>=S.carriers.length){
    beginGunship(w)
   }
   return
  }

  // ---- Stage 4: Valkyrie Experimental Gunship & Hunter Drones -------------------------
  if(S.stage==='boss'){
   const dronesDown=S.drones.filter(d=>!d.alive).length
   w.progress('drones',dronesDown)
   if(S.gunship&&!S.gunship.alive&&!w.obj('gunship').done){
    w.complete('gunship');w.boss=null
    w.say('Valkyrie Gunship destroyed!',2.8)
   }
   // Waypoints for active drones and boss.
   const liveDrones=S.drones.filter(d=>d.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))
   for(const d of liveDrones.slice(0,3))w.mark(d.pos.clone().add(new V(0,1.5,0)),'DRONE','main')
   if(S.gunship?.alive)w.mark(S.gunship.pos.clone().add(new V(0,3,0)),'GUNSHIP','main')

   if(w.obj('gunship').done&&w.obj('drones').done){
    if(S.hq.hp/S.hq.maxHp>=.75)w.complete('hq_intact')
   }
  }
 },

 isComplete:w=>w.obj('takeoff')?.done&&w.obj('rings')?.done&&w.obj('carriers')?.done&&w.obj('drones')?.done&&w.obj('gunship')?.done
}

function beginRaid(w){
 const S=w.s,[ox,oz]=[w.origin.x,w.origin.z]
 const P=(x,z)=>[ox+x,oz+z]
 S.stage='raid'
 w.phase='Defend Aegis Spire'
 w.reveal('carriers')
 w.say('Alert! Redwater strike force breaching Aegis Spire!',3.4)
 w.prompt='Destroy the enemy transports before they bring down HQ  [LMB / RMB / 1-4]'
 S.promptT=6.5
 w.checkpoint={pos:new V(ox,w.floor,oz+42),yaw:0}

 const rt=(...pts)=>pts.map(p=>P(...p))
 S.carriers=[
  K.apc(w,...P(-115,48),{route:rt([-50,30],[-24,10]),yaw:1.57}),
  K.apc(w,...P(115,48),{route:rt([50,30],[24,10]),yaw:-1.57}),
  K.apc(w,...P(0,-135),{route:rt([0,-78],[0,-50]),yaw:0})
 ]
 for(const a of S.carriers){a.alert=true;a.hp=240;a.maxHp=240}

 // Escort infantry/monsters deploying onto the plaza.
 const spawnM=(kind,x,z)=>{
  const u=Monsters.monster(w,kind,...P(x,z),{yaw:0})||K.soldier(w,...P(x,z),{role:kind==='cyclops'?'heavy':'rifle'})
  u.state='engage';u.last.copy(w.player);return u
 }
 S.raiders=[
  spawnM('demon',-32,16),spawnM('demon',32,16),
  spawnM('gargoyle',-18,-48),spawnM('lurker',18,-48)
 ]
}

function spawnDrones(w,count,from){
 const S=w.s
 for(let i=0;i<count;i++){
  const ang=i/count*Math.PI*2
  const d=K.drone(w,from.x+cos(ang)*14,22+i*2,from.z+sin(ang)*14,{
   hp:85,speed:18,
   targetFn:(world)=>{
    const alive=S.civs.filter(c=>c.alive)
    return alive.length?alive[i%alive.length]:S.hq
   }
  })
  S.drones.push(d)
 }
}

function beginGunship(w){
 const S=w.s,[ox,oz]=[w.origin.x,w.origin.z]
 S.stage='boss'
 w.phase='Experimental gunship'
 w.reveal('drones');w.reveal('gunship')
 w.say('Experimental Valkyrie Gunship inbound  /  Protect civilian vehicles!',3.4)
 w.prompt='Shoot down hunter drones first  /  Target the gunship wing pods'
 S.promptT=6

 const boss=K.gunship(w,ox,34,oz-155,{
  name:'Valkyrie Gunship',hp:950,boss:true,
  center:new V(ox,w.floor,oz-16),radius:68,alt:30,
  targetFn:(world,g)=>g.phase===1&&world.player.distanceTo(g.pos)>110?S.hq:null,
  onPhase:(ph,g)=>{
   if(ph===2&&!S.wave2){
    S.wave2=true
    spawnDrones(w,3,g.pos)
    w.say('Gunship deploying second hunter-drone wave!',2.6)
   }
  }
 })
 boss.hint=world=>firstFlight02.bossHint(world,boss)
 S.gunship=boss;w.boss=boss
 spawnDrones(w,3,new V(ox,w.floor+24,oz-60))
}
