import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 9 / Offshore Rig Siege (pure combat, grounded 1:1, real monsters + Fire Dragon + Gunship!)
export const rescue10={
 id:'reactor-siege',
 title:'Offshore Rig Siege',
 location:'Offshore Oil Rig  /  Pacific Shelf',
 assets:['oilrig','fireDragon'],
 introSeconds:3.0,
 origin:[19000,0,9400],
 briefing:'Hostile monsters, armored gunships, and a Fire Dragon have seized the Offshore Oil Rig. Shatter the hostage lockdown generator, slay the Fire Dragon, and repel all three siege waves!',
 outro:'The hostage is extracted and the offshore rig is clear of hostiles.',
 objectives:[
  {id:'rescue',kind:'main',text:'Destroy the hostage lockdown generator'},
  {id:'wave1',kind:'main',text:'Repel Wave 1: Gunship & deck monsters',max:5},
  {id:'wave2',kind:'main',text:'Repel Wave 2: Heavy monsters & APCs',max:5,hidden:true},
  {id:'wave3',kind:'main',text:'Defeat the Siege Command Gunship',hidden:true},
  {id:'dragon',kind:'side',text:'Slay the Offshore Fire Dragon'},
  {id:'plant_hp',kind:'side',text:'Keep Offshore Rig above 70% integrity'}
 ],
 statRows:w=>[
  ['Rig integrity',Math.max(0,Math.round(100*w.s.plant.hp/w.s.plant.maxHp))+'%'],
  ['Waves cleared',String(w.s.waveCleared)+' / 3']
 ],
 bossHint:(w,b)=>'Stay airborne above the oil rig decks and punish the gunship\'s wing pods!',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={
   plant:null,lockPod:null,dragon:null,wave1:[],wave2:[],boss:null,
   wave2On:false,wave3On:false,waveCleared:0
  }
  w.s=S
  w.bounds={x0:ox-260,x1:ox+260,z0:oz-260,z1:oz+260}

  K.ground(w,420,420,ox,oz)
  K2.waterPlane(w,860,860,ox,oz,0x123e5c)
  // Real 3D Offshore Oil Rig grounded 1:1 (offsetY: -13.0 -> sits solidly in the ocean!)
  buildCompound(w,'oilrig',{scale:1.0})

  S.plant=K2.nuclearPlant(w,...P(0,0),{name:'Offshore Reactor Core',hp:1600})
  S.lockPod=K2.reactor(w,ox+38,0,oz+32,{name:'Hostage Lockdown Generator',hp:190,color:0xffaa2a,radius:3.6,height:7.5})

  S.dragon=K2.dragon(w,ox+68,36,oz-55,{kind:'fire',name:'Offshore Fire Dragon',hp:280,center:new V(ox,w.floor,oz),radius:88,alt:36})

  // Wave 1: 1 assault gunship + 4 real animated monsters (ZERO boxy robots/drones!)
  const M=(kind,x,z)=>Monsters.monster(w,kind,ox+x,oz+z)||K.soldier(w,ox+x,oz+z)
  S.wave1.push(
   K.gunship(w,ox-90,34,oz-115,{name:'Siege Gunship 1',hp:360,boss:false,center:new V(ox,w.floor,oz),radius:85,alt:34,targetFn:()=>S.plant}),
   M('demon',-45,45),M('gargoyle',45,45),M('lurker',-45,-45),M('demon',45,-45)
  )

  w.phase='Wave 1'
  return {pos:new V(ox,w.floor,oz+115),yaw:0}
 },

 onStart(w){
  w.say('Offshore Rig Siege  /  Free the hostage and hold the platform!',2.8)
 },

 update(w,dt){
  const S=w.s
  if(!S.plant.alive){w.fail('The Offshore Rig reactor was destroyed!');return}

  if(!S.lockPod.alive&&!w.obj('rescue').done){
   w.complete('rescue')
   w.say('Hostage rescued!',2.4)
  }
  if(S.dragon&&!S.dragon.alive&&!w.obj('dragon').done){
   w.complete('dragon')
  }

  const w1Down=S.wave1.filter(u=>!u.alive).length
  w.progress('wave1',w1Down)

  if(w1Down>=S.wave1.length&&!S.wave2On){
   S.wave2On=true;S.waveCleared=1
   w.reveal('wave2')
   w.phase='Wave 2'
   w.say('Wave 2 inbound! Heavy monsters & armored APCs!',2.6)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const M=(kind,x,z)=>Monsters.monster(w,kind,ox+x,oz+z)||K.soldier(w,ox+x,oz+z)
   S.wave2.push(
    M('cyclops',-55,-65),M('brute',0,-70),M('brute',55,-65),
    K.apc(w,ox-95,oz+10,{route:[[ox-95,oz+10],[ox-45,oz+10]]}),
    K.apc(w,ox+95,oz+10,{route:[[ox+95,oz+10],[ox+45,oz+10]]})
   )
  }
  if(S.wave2On){
   const w2Down=S.wave2.filter(u=>!u.alive).length
   w.progress('wave2',w2Down)
   if(w2Down>=S.wave2.length&&!S.wave3On){
    S.wave3On=true;S.waveCleared=2
    w.reveal('wave3')
    w.phase='Final Wave'
    w.say('Siege Command Gunship incoming!',2.8)
    const [ox,oz]=[w.origin.x,w.origin.z]
    const boss=K.gunship(w,ox,42,oz-145,{
     name:'Siege Command Gunship',hp:1120,boss:true,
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

  if(S.lockPod.alive)w.mark(new V(S.lockPod.pos.x,w.floor+9,S.lockPod.pos.z),'HOSTAGE','main')
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),'GUNSHIP','main')
  for(const u of [...S.wave1,...S.wave2].filter(e=>e.alive).slice(0,2))w.mark(u.pos.clone().add(new V(0,3,0)),'HOSTILE','main')
 },

 isComplete:w=>w.obj('rescue')?.done&&w.obj('wave1')?.done&&w.obj('wave2')?.done&&w.obj('wave3')?.done
}
