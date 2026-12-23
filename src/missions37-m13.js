import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import { createBattlefieldDestruction } from './age-of-ultron/destruction.js'
const V=T.Vector3

// MISSION 12 / DOOMSDAY — VICTOR VON DOOM IN THE DESTRUCTIBLE METROPOLIS!
// Full-scale war: Victor Von Doom (100 HP Boss), Fire & Ice Dragons (100 HP Bosses),
// Oversized 100 HP Boss Monsters (Infernal Titan & Gilded Doomreaver), Small/Medium/Large
// new monsters across multiple city zones, real 3D Heavy/Scout/Rocket Tanks, Fighter Jets,
// and heavy street destruction (craters, fire, smoke, rubble).
export const doom13={
 id:'showdown',
 title:'Victor Von Doom',
 location:'Free-Flight Metropolis  /  Doomsday Showdown',
 inCity:true,
 assets:['doom','fireDragon','iceDragon','hellforged','malgorath','forestGolem','doomreaver','ignaroth','rhaum','ironvex','umbraxon','flameBull','nyxarion','auric','voidNemesis','heavyTank','scoutTank','rocketTruck','stealthJet','vtolJet'],
 introSeconds:3.0,
 origin:[0,0,0],
 briefing:'DOOMSDAY: Victor Von Doom (100 HP) has unleashed an army of monsters, oversized Titans, heavy tanks, fighter jets, and Fire & Ice Dragons across the burning metropolis. Crush the invasion and defeat Doom!',
 outro:'Victor Von Doom has fallen and the city is saved. Campaign complete — you are MR NOBODY.',
 objectives:[
  {id:'invaders',kind:'main',text:'Defeat Doom\'s monster army & heavy armor',max:22},
  {id:'dragons',kind:'main',text:'Slay Fire & Ice Dragons (100 HP Bosses)',max:2},
  {id:'doom',kind:'main',text:'Defeat Victor Von Doom (100 HP Boss)'},
  {id:'summons',kind:'side',text:'Defeat Doom\'s Titan reinforcements',max:4,hidden:true}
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
  return `Phase ${b.phase}  /  Doomsday Showdown`
 },

 build(w){
  const center=new V(0,0,245)
  const zones=[
   {name:'Doom Plaza',x:0,z:255},
   {name:'West Crater Sector',x:-95,z:205},
   {name:'East War Boulevard',x:95,z:215},
   {name:'North Siege Approach',x:0,z:145}
  ]
  const S={doom:null,dragons:[],invaders:[],summons:[],destruction:null,age:0}
  w.s=S
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}

  // Heavy visible Doomsday destruction across all 4 downtown war zones!
  S.destruction=createBattlefieldDestruction(w,{
   cityGround:w.hooks.cityGround,
   breakAt:w.hooks.breakAt,
   debris:w.hooks.debris
  })
  S.destruction.seedInitialStreetDamage(zones)
  w.destruction=S.destruction

  // 1. Fire & Ice Dragons (100 HP Bosses) + Stealth Fighter Jet & Allied VTOL support!
  S.dragons=[
   K2.dragon(w,75,46,210,{kind:'fire',name:'Doomfire Dragon',hp:100,center,radius:115,alt:44,phase:0}),
   K2.dragon(w,-75,56,280,{kind:'ice',name:'Frostfire Ice Dragon',hp:100,center,radius:130,alt:54,phase:Math.PI})
  ]
  K.allyJet(w,-130,62,230,{name:'Viper-1 VTOL',center,radius:145,alt:60,phase:0,hp:220})

  // 2. Diverse Monster Army across all 4 tiers + Real 3D Heavy Tank, Scout Tank, Rocket Truck & Stealth Jet!
  const M=(kind,x,z,route)=>Monsters.monster(w,kind,x,z,{route})||K.soldier(w,x,z,{route,role:'heavy'})
  S.invaders.push(
   // Small (25-30 HP)
   M('nyxarion',-14,285,[[-14,285],[-14,205]]),
   M('gargoyle',14,275,[[14,275],[14,195]]),
   M('lurker',-85,215,[[-85,215],[-55,215]]),
   // Medium (40-50 HP)
   M('flameBull',10,255,[[10,255],[10,185]]),
   M('demon',-10,235,[[-10,235],[10,235]]),
   M('flameBull',85,220,[[85,220],[50,220]]),
   // Large (60-80 HP)
   M('ignaroth',-78,195,[[-78,195],[-40,225]]),
   M('rhaum',78,200,[[78,200],[40,225]]),
   M('brute',0,180,[[0,180],[0,255]]),
   M('cyclops',-16,160,[[-16,160],[16,160]]),
   // Oversized 100 HP Boss Monsters distributed across war sectors!
   Monsters.bossMonster(w,'hellforged',-65,235,{name:'Hellforged Infernal Titan',hp:100}),
   Monsters.bossMonster(w,'doomreaver',65,235,{name:'Velkaroth Doomreaver',hp:100}),
   Monsters.bossMonster(w,'forestGolem',-88,165,{name:'Forest Guardian Golem',hp:100}),
   Monsters.bossMonster(w,'malgorath',88,165,{name:'Malgorath Hellfire Colossus',hp:100}),
   // Additional distributed street squads across West, East & North sectors
   M('ironvex',-55,155,[[-55,155],[-20,175]]),
   M('umbraxon',55,155,[[55,155],[20,175]]),
   M('auric',-98,255,[[-98,255],[-65,255]]),
   M('voidNemesis',98,255,[[98,255],[65,255]]),
   // Real 3D Tanks & Enemy Stealth Fighter Jet!
   K.tank(w,0,210,0,{name:'Doomsday Heavy Battle Tank',hp:100,boss:false}),
   K.apc(w,-22,230,{route:[[-22,230],[-22,295],[22,295],[22,230]],variant:'scout'}),
   K.apc(w,22,200,{route:[[22,200],[22,275],[-22,275],[-22,200]],variant:'rocket'}),
   K2.enemyJet(w,120,58,245,{name:'Doom Stealth Fighter',hp:80,center,radius:140,alt:56,phase:1.4})
  )

  // 3. FINAL BOSS: VICTOR VON DOOM (exact 100 HP, doom.glb)
  const doom=K2.victorVonDoom(w,0,265,{
   center,roam:180,hp:100,
   onSummon:(phase)=>{
    w.reveal('summons')
    const kinds=phase===3?['ignaroth','rhaum']:['flameBull','nyxarion']
    for(let i=0;i<2;i++){
     const sx=i?-14:14,sz=255+i*12
     const unit=Monsters.monster(w,kinds[i],sx,sz)||K.soldier(w,sx,sz)
     S.summons.push(unit)
    }
   }
  })
  doom.hint=world=>doom13.bossHint(world,doom)
  S.doom=doom;w.boss=doom

  w.phase='Doomsday Showdown'
  return {pos:new V(0,0,322),yaw:0}
 },

 onStart(w){
  w.say('VICTOR VON DOOM: "Kneel before Doom and my Titans!"',3.2)
 },

 update(w,dt){
  const S=w.s
  S.age+=dt
  S.destruction?.update(dt,S.age)

  w.progress('invaders',S.invaders.filter(u=>!u.alive).length)
  w.progress('dragons',S.dragons.filter(d=>!d.alive).length)
  if(S.summons.length)w.progress('summons',S.summons.filter(u=>!u.alive).length)

  if(!S.doom.alive&&!w.obj('doom').done){
   w.complete('doom');w.boss=null
   w.say('VICTOR VON DOOM DEFEATED!',3.2)
  }

  if(S.doom.alive)w.mark(S.doom.pos.clone().add(new V(0,4.2,0)),'DOOM (100 HP)','main')
  for(const d of S.dragons.filter(u=>u.alive).slice(0,2))w.mark(d.pos.clone().add(new V(0,4,0)),'DRAGON','main')
 },

 isComplete:w=>w.obj('invaders')?.done&&w.obj('dragons')?.done&&w.obj('doom')?.done
}
