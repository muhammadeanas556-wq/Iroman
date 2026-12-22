import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3

// FINAL MISSION / VICTOR VON DOOM — INSIDE THE REAL FREE-FLIGHT CITY!
// Zero boxy robots or drones! Every single enemy is a real animated 3D model or heavy armor:
// - Victor Von Doom (doom.glb, exact 100 HP, all iconic powers)
// - Real animated Fire Dragon (fire-dragon.glb) & Ice Dragon (ice-dragon.glb) soaring among skyscrapers
// - All 5 real animated Monsters (Demon, Lava Brute, Cyclops, Gargoyle, Deep Lurker) roaming the city avenues
// - 2 Heavy Warlord Tanks patrolling the boulevard!
export const doom13={
 id:'showdown',
 title:'Victor Von Doom',
 location:'Free-Flight Metropolis  /  Final Showdown',
 inCity:true,
 assets:['doom','fireDragon','iceDragon'],
 introSeconds:3.0,
 origin:[0,0,0],
 briefing:'Victor Von Doom has invaded the metropolis with Fire & Ice Dragons, roaming monsters, and armored tanks. Battle through the city skyline, slay both dragons, and defeat Victor Von Doom (100 HP)!',
 outro:'Victor Von Doom has fallen and the city is saved. Campaign complete — you are MR NOBODY.',
 objectives:[
  {id:'invaders',kind:'main',text:'Defeat city monsters & heavy armor',max:10},
  {id:'dragons',kind:'main',text:'Slay Fire & Ice Dragons',max:2},
  {id:'doom',kind:'main',text:'Defeat Victor Von Doom (100 HP)'},
  {id:'summons',kind:'side',text:'Defeat Doom\'s monster reinforcements',max:4,hidden:true}
 ],
 statRows:w=>[
  ['Boss defeated','Victor Von Doom (100 HP)'],
  ['Dragons slain',w.s.dragons.filter(d=>!d.alive).length+' / 2'],
  ['Monsters & armor defeated',String(w.s.invaders.filter(u=>!u.alive).length+w.s.summons.filter(u=>!u.alive).length)]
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

  // 1. BOTH Real Animated 3D Dragons soaring between the real Free-Flight City skyscrapers!
  S.dragons=[
   K2.dragon(w,75,44,210,{kind:'fire',name:'Doomfire Dragon',hp:260,center,radius:115,alt:40,phase:0}),
   K2.dragon(w,-75,54,280,{kind:'ice',name:'Frostfire Ice Dragon',hp:260,center,radius:130,alt:50,phase:Math.PI})
  ]

  // 2. Eight Real Animated 3D Monsters + 2 Armored Carriers roaming the wide downtown boulevard (ZERO robots!)
  const M=(kind,x,z,route)=>Monsters.monster(w,kind,x,z,{route})||K.soldier(w,x,z,{route,role:kind==='cyclops'||kind==='brute'?'heavy':'rifle'})
  S.invaders.push(
   M('demon',-8,285,[[-8,285],[-8,200]]),
   M('brute',8,275,[[8,275],[8,195]]),
   M('cyclops',0,255,[[0,255],[0,175]]),
   M('gargoyle',-10,235,[[-10,235],[10,235]]),
   M('lurker',10,215,[[10,215],[-10,215]]),
   M('demon',0,190,[[0,190],[0,275]]),
   M('gargoyle',-12,260,[[-12,260],[-12,185]]),
   M('brute',12,240,[[12,240],[12,175]]),
   K.apc(w,-12,225,{route:[[-12,225],[-12,295],[12,295],[12,225]]}),
   K.apc(w,12,200,{route:[[12,200],[12,275],[-12,275],[-12,200]]})
  )

  // 3. FINAL BOSS: VICTOR VON DOOM (exact 100 HP, doom.glb, hovering down the main city avenue!)
  const doom=K2.victorVonDoom(w,0,265,{
   center,roam:180,hp:100,
   onSummon:(phase)=>{
    w.reveal('summons')
    const kinds=phase===3?['cyclops','brute']:['demon','gargoyle']
    for(let i=0;i<2;i++){
     const sx=i?-12:12,sz=255+i*12
     const unit=Monsters.monster(w,kinds[i],sx,sz)||K.soldier(w,sx,sz)
     S.summons.push(unit)
    }
   }
  })
  doom.hint=world=>doom13.bossHint(world,doom)
  S.doom=doom;w.boss=doom

  w.phase='City Showdown'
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

  if(S.doom.alive)w.mark(S.doom.pos.clone().add(new V(0,4.2,0)),'DOOM','main')
  for(const d of S.dragons.filter(u=>u.alive).slice(0,2))w.mark(d.pos.clone().add(new V(0,4,0)),'DRAGON','main')
 },

 isComplete:w=>w.obj('invaders')?.done&&w.obj('dragons')?.done&&w.obj('doom')?.done
}
