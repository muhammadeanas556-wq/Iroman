import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3

// FINAL MISSION / VICTOR VON DOOM — INSIDE THE REAL FREE-FLIGHT CITY!
// Takes place right inside the full detailed Free-Flight Metropolis (origin [0, 0, 0]):
// real skyscrapers, real streets, bridges, lighting, and destructible city blocks!
// - Victor Von Doom (doom.glb, 100 HP — balanced & beatable, all iconic powers)
// - Real animated Fire Dragon (fire-dragon.glb) & Ice Dragon (ice-dragon.glb) soaring among skyscrapers
// - All 5 real animated Monsters (Demon, Lava Brute, Cyclops, Gargoyle, Deep Lurker) roaming the city streets
// - Flying Hunter Drones & Latverian Battlesuits patrolling the skyline
export const doom13={
 id:'showdown',
 title:'Victor Von Doom',
 location:'Free-Flight Metropolis  /  Final Showdown',
 inCity:true,
 assets:['doom','fireDragon','iceDragon'],
 introSeconds:3.0,
 origin:[0,0,0],
 briefing:'Victor Von Doom has invaded the metropolis with Fire & Ice Dragons, roaming monsters, and aerial drones. Battle through the city skyline, slay both dragons, and defeat Victor Von Doom (100 HP)!',
 outro:'Victor Von Doom has fallen and the city is saved. Campaign complete — you are MR NOBODY.',
 objectives:[
  {id:'invaders',kind:'main',text:'Defeat city monsters & drones',max:10},
  {id:'dragons',kind:'main',text:'Slay Fire & Ice Dragons',max:2},
  {id:'doom',kind:'main',text:'Defeat Victor Von Doom (100 HP)'},
  {id:'summons',kind:'side',text:'Clear Doom\'s city reinforcements',max:4,hidden:true}
 ],
 statRows:w=>[
  ['Boss defeated','Victor Von Doom (100 HP)'],
  ['Dragons slain',w.s.dragons.filter(d=>!d.alive).length+' / 2'],
  ['Invaders defeated',String(w.s.invaders.filter(u=>!u.alive).length+w.s.summons.filter(u=>!u.alive).length)]
 ],
 bossHint:(w,b)=>{
  if(b.act==='beam_charge'||b.act==='beam_fire')return 'FUSION BEAM  /  Duck behind a skyscraper!'
  if(b.shieldOn)return 'MYSTIC SHIELD ACTIVE'
  if(b.act==='shock_nova')return 'ARC LIGHTNING NOVA  /  Boost clear!'
  if(b.stunT>0)return 'DOOM EXPOSED  /  Strike now!'
  return `Phase ${b.phase}  /  City Showdown`
 },

 build(w){
  const center=new V(0,0,245)
  const S={doom:null,dragons:[],invaders:[],summons:[]}
  w.s=S
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}

  // NO fake ground, NO fake walls, NO primitive pillars — we fight right inside the REAL Free-Flight City!

  // 1. BOTH Real Animated 3D Dragons soaring between the city skyscrapers!
  S.dragons=[
   K2.dragon(w,75,44,210,{kind:'fire',name:'Doomfire Dragon',hp:260,center,radius:115,alt:40,phase:0}),
   K2.dragon(w,-75,54,280,{kind:'ice',name:'Frostfire Ice Dragon',hp:260,center,radius:130,alt:50,phase:Math.PI})
  ]

  // 2. Real animated 3D Monsters roaming the wide downtown avenues (x = 0 boulevard)!
  const M=(kind,x,z,route)=>Monsters.monster(w,kind,x,z,{route})||K.soldier(w,x,z,{route,role:kind==='cyclops'||kind==='brute'?'heavy':'rifle'})
  S.invaders.push(
   M('demon',-8,285,[[-8,285],[-8,200]]),
   M('brute',8,275,[[8,275],[8,195]]),
   M('cyclops',0,255,[[0,255],[0,175]]),
   M('gargoyle',-10,230,[[-10,230],[10,230]]),
   M('lurker',10,210,[[10,210],[-10,210]]),
   M('demon',0,185,[[0,185],[0,270]])
  )

  // 3. Flying Hunter Drones & Latverian Battlesuits patrolling the city skyline!
  for(let i=0;i<2;i++){
   S.invaders.push(K.drone(w,(i?-45:45),28,255,{name:'Doombot Drone '+(i+1),hp:90,speed:21}))
  }
  S.invaders.push(
   K2.battlesuit(w,-34,24,225,{name:'Latverian Doombot 1',hp:150,speed:22,color:0x1b4d32}),
   K2.battlesuit(w,34,24,225,{name:'Latverian Doombot 2',hp:150,speed:22,color:0x1b4d32})
  )

  // 4. FINAL BOSS: VICTOR VON DOOM (exact 100 HP, doom.glb, hovering down the main city avenue!)
  const doom=K2.victorVonDoom(w,0,265,{
   center,roam:180,hp:100,
   onSummon:(phase)=>{
    w.reveal('summons')
    for(let i=0;i<2;i++){
     const side=i?-32:32
     const unit=phase===3
      ?K2.battlesuit(w,side,26,240,{name:'Elite Doombot '+(i+1),hp:155,speed:22,color:0x165e36})
      :K.drone(w,side,24,260,{name:'Doom Drone '+(i+1),hp:95,speed:22})
     S.summons.push(unit)
    }
   }
  })
  doom.hint=world=>doom13.bossHint(world,doom)
  S.doom=doom;w.boss=doom

  w.phase='City Showdown'
  // Spawn right on the main open Free-Flight City avenue (same boulevard as streetStart!)
  return {pos:new V(0,0,320),yaw:0}
 },

 onStart(w){
  w.say('VICTOR VON DOOM: "This city belongs to Doom!"',3.0)
 },

 update(w,dt){
  const S=w.s

  w.progress('invaders',S.invaders.filter(u=>!u.alive).length)
  w.progress('dragons',S.dragons.filter(d=>!d.alive).length)
  if(S.summons.length)w.progress('summons',S.summons.filter(u=>!u.alive).length)

  if(!S.doom.alive&&!w.obj('doom').done){
   w.complete('doom');w.boss=null
   w.say('VICTOR VON DOOM DEFEATED!',3.2)
  }

  // Up to 3 clean target pips (Doom + nearest alive dragon/invader)
  if(S.doom.alive)w.mark(S.doom.pos.clone().add(new V(0,4.2,0)),'DOOM','main')
  for(const d of S.dragons.filter(u=>u.alive).slice(0,2))w.mark(d.pos.clone().add(new V(0,4,0)),'DRAGON','main')
 },

 isComplete:w=>w.obj('invaders')?.done&&w.obj('dragons')?.done&&w.obj('doom')?.done
}
