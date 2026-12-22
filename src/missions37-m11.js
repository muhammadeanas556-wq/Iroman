import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 10 / Island Attack
// Fortified island airbase grounded 1:1 with real animated Crimson Demon Warlord boss & Fire Dragon!
export const island11={
 id:'island-attack',
 title:'Island Attack',
 location:'Obsidian Atoll  /  Island Airbase',
 assets:['airfield','fireDragon'],
 introSeconds:3.0,
 origin:[6200,0,12600],
 briefing:'A fortified island base has built a giant long-range cannon aimed at coastal cities. Knock out all four power coupling stations, clear the interceptor squadron, and defeat Commander Vane — lure his heavy blasts into the cannon to shatter it fast!',
 outro:'The island cannon is a smoking crater and Commander Vane has been defeated. Only the orbital tether remains.',
 objectives:[
  {id:'couplings',kind:'main',text:'Destroy 4 island power couplings',max:4},
  {id:'jets',kind:'main',text:'Shoot down enemy interceptor jets',max:3},
  {id:'cannon',kind:'main',text:'Destroy the Island Giant Cannon'},
  {id:'commander',kind:'main',text:'Defeat Crimson Demon Warlord',hidden:true},
  {id:'bait_shot',kind:'side',text:'Slay the Island Fire Dragon'}
 ],
 statRows:w=>[
  ['Power couplings down',w.s.couplings.filter(c=>!c.alive).length+' / 4'],
  ['Interceptors downed',w.s.jets.filter(j=>!j.alive).length+' / 3'],
  ['Cannon destroyed',!w.s.cannon.alive?'Yes':'No']
 ],
 bossHint:(w,b)=>'Crimson Demon Warlord charging — stay mobile and unleash beams!',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={couplings:[],jets:[],cannon:null,boss:null,bossOn:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-310,x1:ox+310,z0:oz-310,z1:oz+310}

  // Real 3D Military Airfield island grounded 1:1 (offsetY: -1.0 -> zero floating!)
  K.ground(w,420,420,ox,oz)
  K2.waterPlane(w,860,860,ox,oz,0x104c6e)
  buildCompound(w,'airfield',{scale:1.0})
  S.dragon=K2.dragon(w,ox-65,38,oz-60,{kind:'fire',name:'Island Fire Dragon',hp:260,center:new V(ox,w.floor,oz),radius:95,alt:38})

  // Four island bases with power coupling stations + defensive AA turrets
  const bases=[
   ['NW Power Coupling',-125,-125],
   ['NE Power Coupling',125,-125],
   ['SW Power Coupling',-125,125],
   ['SE Power Coupling',125,125]
  ]
  bases.forEach(([name,x,z],i)=>{
   const c=K2.reactor(w,ox+x,0,oz+z,{name,hp:220,color:0x4ce8ff,radius:4.2,height:9})
   S.couplings.push(c)
   K.turret(w,ox+x+(x<0?24:-24),0,oz+z,{name:'Island AA '+(i+1),hp:140,range:165,aa:true,dmg:7})
   K.barrel(w,...P(x+8,z+8))
  })

  // Three hostile interceptor jets circling the island
  for(let i=0;i<3;i++){
   const ang=i*(Math.PI*2/3)
   S.jets.push(K2.enemyJet(w,ox+Math.cos(ang)*165,46+i*6,oz+Math.sin(ang)*165,{
    name:'Interceptor '+(i+1),hp:165,center:new V(ox,w.floor,oz),radius:165,alt:46+i*6,phase:ang
   }))
  }

  // Central Giant Cannon (heavily shielded until couplings fall OR hit by Commander Vane's beam!)
  S.cannon=K2.giantCannon(w,...P(0,0),{
   name:'Island Giant Cannon',hp:850,shielded:true,chargeTime:280,
   onFire:()=>{w.fail('The Island Giant Cannon fired on the mainland!')}
  })
  const origOnHit=S.cannon.onHit
  S.cannon.onHit=(info)=>{
   if(info?.source==='commander_beam'&&!w.obj('bait_shot').done){
    w.complete('bait_shot')
    w.say('Direct hit! Commander Vane damaged his own cannon!',2.8)
   }
   origOnHit?.(info)
  }

  w.phase='Island assault'
  return {pos:new V(ox,w.floor,oz+195),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy the 4 power couplings around the island and shoot down the 3 enemy interceptors'
  w.s.promptT=7
  w.say('Obsidian Atoll  /  Giant cannon charging at island center!',3.2)
 },

 update(w,dt){
  const S=w.s
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  const cDown=S.couplings.filter(c=>!c.alive).length
  const jDown=S.jets.filter(j=>!j.alive).length
  w.progress('couplings',cDown)
  w.progress('jets',jDown)

  // Spawn giant real animated Crimson Demon Warlord once 2+ couplings fall (NO boxy robot!)
  if(cDown>=2&&!S.bossOn){
   S.bossOn=true
   w.reveal('commander')
   w.phase='Demon Warlord'
   w.say('CRIMSON DEMON WARLORD emerging at the island center!',3.2)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const boss=Monsters.bossMonster(w,'demon',ox,oz-45,{name:'Crimson Demon Warlord',hp:850,scale:2.2})
   boss.hint=world=>island11.bossHint(world,boss)
   S.boss=boss;w.boss=boss
  }
  if(S.dragon&&!S.dragon.alive&&!w.obj('bait_shot').done){
   w.complete('bait_shot')
  }
  if(cDown>=4&&S.cannon.shielded){
   S.cannon.shielded=false
   w.say('All 4 power couplings destroyed  /  Giant Cannon shield down!',3.0)
  }
  if(!S.cannon.alive&&!w.obj('cannon').done){
   w.complete('cannon')
   w.say('Island Giant Cannon obliterated!',2.8)
  }
  if(S.bossOn&&S.boss&&!S.boss.alive&&!w.obj('commander').done){
   w.complete('commander');w.boss=null
  }

  // Waypoints
  for(const c of S.couplings.filter(u=>u.alive))w.mark(new V(c.pos.x,w.floor+10,c.pos.z),'COUPLING','main')
  if(S.cannon.alive&&!S.cannon.shielded)w.mark(new V(S.cannon.pos.x,w.floor+16,S.cannon.pos.z),'GIANT CANNON','main')
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),'COMMANDER','main')
  for(const j of S.jets.filter(u=>u.alive).slice(0,2))w.mark(j.pos.clone(),'JET','side')
 },

 isComplete:w=>w.obj('couplings')?.done&&w.obj('jets')?.done&&w.obj('cannon')?.done&&w.obj('commander')?.done
}
