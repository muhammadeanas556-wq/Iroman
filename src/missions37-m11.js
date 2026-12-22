import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
const V=T.Vector3

// Mission 11 / Island Attack
// Fortified tropical island installation housing a colossal coastal cannon.
// Destroy the 4 power coupling stations, shoot down enemy interceptors, and confront
// Commander Vane — baiting his heavy energy blasts near the cannon shreds its armor!
export const island11={
 id:'island-attack',
 title:'Island Attack',
 location:'Obsidian Atoll  /  Island Fortress',
 introSeconds:6.0,
 origin:[6200,0,12600],
 briefing:'A fortified island base has built a giant long-range cannon aimed at coastal cities. Knock out all four power coupling stations, clear the interceptor squadron, and defeat Commander Vane — lure his heavy blasts into the cannon to shatter it fast!',
 outro:'The island cannon is a smoking crater and Commander Vane has been defeated. Only the orbital tether remains.',
 objectives:[
  {id:'couplings',kind:'main',text:'Destroy 4 island power couplings',max:4},
  {id:'jets',kind:'main',text:'Shoot down enemy interceptor jets',max:3},
  {id:'cannon',kind:'main',text:'Destroy the Island Giant Cannon'},
  {id:'commander',kind:'main',text:'Defeat Commander Vane',hidden:true},
  {id:'bait_shot',kind:'side',text:'Lure Commander Vane\'s blast onto the cannon'}
 ],
 statRows:w=>[
  ['Power couplings down',w.s.couplings.filter(c=>!c.alive).length+' / 4'],
  ['Interceptors downed',w.s.jets.filter(j=>!j.alive).length+' / 3'],
  ['Cannon destroyed',!w.s.cannon.alive?'Yes':'No']
 ],
 bossHint:(w,b)=>w.s.cannon.alive?'Bait Commander Vane\'s charged blast toward the Giant Cannon for massive damage!':'Commander Vane exposed  /  Finish him!',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={couplings:[],jets:[],cannon:null,boss:null,bossOn:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-310,x1:ox+310,z0:oz-310,z1:oz+310}

  // Island terrain ringed by open sea
  K.ground(w,420,420,ox,oz)
  K2.waterPlane(w,860,860,ox,oz,0x104c6e)
  K.rocks(w,65,{x0:ox-190,x1:ox+190,z0:oz-190,z1:oz+190},111)

  // Four island bases with power coupling stations + defensive AA turrets
  const bases=[
   ['NW Power Coupling',-125,-125],
   ['NE Power Coupling',125,-125],
   ['SW Power Coupling',-125,125],
   ['SE Power Coupling',125,125]
  ]
  bases.forEach(([name,x,z],i)=>{
   K.block(w,...P(x+(x<0?-22:22),z),18,16,8)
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

  // Spawn Commander Vane once 2+ couplings fall so player can bait his blasts into the cannon!
  if(cDown>=2&&!S.bossOn){
   S.bossOn=true
   w.reveal('commander')
   w.phase='Commander Vane'
   w.say('COMMANDER VANE entering combat! Lure his heavy blasts into the central cannon!',3.6)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const boss=K2.rivalBoss(w,ox,28,oz-60,{
    name:'Commander Vane',hp:1100,center:new V(ox,w.floor,oz),radius:58,beamSource:'commander_beam'
   })
   boss.hint=world=>island11.bossHint(world,boss)
   S.boss=boss;w.boss=boss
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
