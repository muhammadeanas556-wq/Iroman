import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 6 / Arctic Battle
// Built around the real 3D Snow Bunker Ridge (bunkers, trenches, artillery, snowy spruces)
// with a real animated 3D Ice Dragon soaring overhead and Cobalt Titan boss!
export const arctic07={
 id:'arctic-battle',
 title:'Arctic Battle',
 location:'Northern Avenue & Hydro District  /  Shared City',
 inCity:true,
 assets:['iceDragon','malgorath','ignaroth','scoutTank','rocketTruck'],
 introSeconds:3.0,
 origin:[-260,0,-680],
 briefing:'Hostile forces have deployed a giant experimental siege cannon aimed at the Boreal Nuclear Plant. Knock out ten AA batteries, shatter the three power reactors feeding the giant weapon, destroy the cannon, and confront the armored rival Cobalt Titan.',
 outro:'The giant energy weapon is scrap and Cobalt Titan has retreated into the blizzard. Boreal Nuclear Station is secure.',
 objectives:[
  {id:'aa',kind:'main',text:'Destroy 10 Arctic AA defenses',max:10},
  {id:'reactors',kind:'main',text:'Destroy the 3 weapon power reactors',max:3},
  {id:'cannon',kind:'main',text:'Destroy the Tatyana siege weapon',hidden:true},
  {id:'rival',kind:'main',text:'Defeat Frost Brute Overlord',hidden:true},
  {id:'plant_hp',kind:'side',text:'Keep Nuclear Plant above 75% integrity'}
 ],
 statRows:w=>[
  ['AA defenses cleared',w.s.aa.filter(a=>!a.alive).length+' / 10'],
  ['Power reactors down',w.s.reactors.filter(r=>!r.alive).length+' / 3'],
  ['Plant integrity',Math.max(0,Math.round(100*w.s.plant.hp/w.s.plant.maxHp))+'%']
 ],
 bossHint:(w,b)=>'Heavy monster overlord — dodge his molten throws and strike from the air!',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={plant:null,aa:[],reactors:[],cannon:null,boss:null,cannonOpen:false,bossOn:false,promptT:0}
  w.s=S
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}
  // Uses the shared Free-Flight City northern district (no separate snow world).
  // Real animated 3D Ice Dragon guarding the frozen ridge!
  K2.dragon(w,ox+65,34,oz-70,{kind:'ice',name:'Arctic Ice Dragon',hp:320,center:new V(ox,w.floor,oz-55),radius:95,alt:34})

  // Protectable Nuclear Power Plant at south end of valley
  S.plant=K2.nuclearPlant(w,...P(0,155),{name:'Boreal Nuclear Plant',hp:1600})

  // Three enemy staging areas across the snow valley + 10 AA turrets
  const aaCoords=[
   [-125,45],[-75,45],[-115,-25],
   [125,45],[75,45],[115,-25],
   [-95,-125],[95,-125],[-45,-175],[45,-175]
  ]
  aaCoords.forEach(([x,z],i)=>{
   S.aa.push(K.turret(w,ox+x,0,oz+z,{name:'Arctic AA '+(i+1),hp:135,range:165,aa:true,dmg:6}))
  })

  // Three power reactors feeding the Tatyana giant cannon!
  for(const [name,x,z] of [
   ['West Reactor',-85,-145],
   ['East Reactor',85,-145],
   ['North Reactor',0,-225]
  ]){
   S.reactors.push(K2.reactor(w,ox+x,0,oz+z,{name,hp:220,color:0x4ce8ff,radius:4.4,height:9}))
   K.barrel(w,...P(x+8,z+7))
  }

  // Giant Tatyana Siege Cannon (shielded until all 3 reactors are destroyed)
  S.cannon=K2.giantCannon(w,...P(0,-175),{
   name:'Tatyana Siege Weapon',hp:780,shielded:true,chargeTime:260,
   onFire:()=>{w.fail('The Tatyana Siege Weapon fired and obliterated the Boreal Nuclear Plant!')}
  })

  // Ground monster garrison & armored tanks (NO boxy robots!)
  const M=(kind,x,z)=>Monsters.monster(w,kind,...P(x,z))||K.soldier(w,...P(x,z))
  M('brute',-70,15);M('cyclops',70,15);M('gargoyle',-40,-105);M('demon',40,-105);M('lurker',-25,-55);M('demon',25,-55)
  K.apc(w,...P(-45,-45),{route:[P(-45,-45),P(45,-45)]})

  w.phase='Staging assault'
  return {pos:new V(ox,w.floor,oz+105),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy the 3 glowing power reactors to drop the giant cannon\'s shield, and clear all 10 AA batteries'
  w.s.promptT=7
  w.say('Arctic Battle  /  Protect Boreal Nuclear Plant at all costs!',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(!S.plant.alive){w.fail('Boreal Nuclear Plant was destroyed!');return}

  const aaDown=S.aa.filter(a=>!a.alive).length
  const rDown=S.reactors.filter(r=>!r.alive).length
  w.progress('aa',aaDown)
  w.progress('reactors',rDown)

  if(rDown>=3&&!S.cannonOpen){
   S.cannonOpen=true
   S.cannon.shielded=false
   w.reveal('cannon')
   w.phase='Siege weapon'
   w.say('All 3 reactors down  /  Tatyana energy shield collapsed! Destroy the cannon!',3.4)
  }

  if(S.cannonOpen&&!S.cannon.alive&&!w.obj('cannon').done){
   w.complete('cannon')
  }

  // Once the giant cannon is destroyed, Frost Brute Overlord (giant animated 3D Lava Brute!) arrives!
  if(!S.cannon.alive&&!S.bossOn){
   S.bossOn=true
   w.reveal('rival')
   w.phase='Overlord'
   w.say('WARNING! FROST BRUTE OVERLORD emerging from the snow ridge!',3.2)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const boss=Monsters.bossMonster(w,'malgorath',ox,oz-90,{name:'Malgorath Hellfire Overlord',hp:100})
   boss.hint=world=>arctic07.bossHint(world,boss)
   S.boss=boss;w.boss=boss
  }
  if(S.bossOn&&S.boss&&!S.boss.alive&&!w.obj('rival').done){
   w.complete('rival');w.boss=null
   w.say('Frost Brute Overlord defeated!',2.6)
  }

  if(arctic07.isComplete(w)&&S.plant.hp/S.plant.maxHp>=.75&&!w.obj('plant_hp').done){
   w.complete('plant_hp')
  }

  // Waypoints
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,5,0)),'OVERLORD','main')
  for(const r of S.reactors.filter(u=>u.alive))w.mark(new V(r.pos.x,w.floor+9,r.pos.z),'REACTOR','main')
  if(S.cannonOpen&&S.cannon.alive)w.mark(new V(S.cannon.pos.x,w.floor+16,S.cannon.pos.z),'SIEGE CANNON','main')
  const nearAA=S.aa.filter(u=>u.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl)).slice(0,2)
  for(const a of nearAA)w.mark(a.pos.clone().add(new V(0,4,0)),'AA','side')
 },

 isComplete:w=>w.obj('aa')?.done&&w.obj('reactors')?.done&&w.obj('cannon')?.done&&w.obj('rival')?.done
}
