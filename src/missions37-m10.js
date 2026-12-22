import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 9 / Offshore Oil Rig (Reactor Siege — pure combat, zero rings/laps!)
// Built around the real 3D Offshore Oil Rig over the ocean with hostage rescue,
// an animated Fire Dragon, and three escalating siege waves!
export const rescue10={
 id:'reactor-siege',
 title:'Offshore Rig Siege',
 location:'Offshore Oil Rig  /  Pacific Shelf',
 assets:['oilrig','fireDragon'],
 introSeconds:3.0,
 origin:[19000,0,9400],
 briefing:'Hostile forces have seized the Offshore Oil Rig and locked down a VIP hostage on the platform. Shatter the lockdown generator, slay the Fire Dragon circling the derrick, and repel all three aerial siege waves.',
 outro:'The hostage is extracted and the offshore rig is clear of hostiles.',
 objectives:[
  {id:'rescue',kind:'main',text:'Destroy the hostage lockdown generator'},
  {id:'wave1',kind:'main',text:'Repel Wave 1: Aerial gunship & drones',max:5},
  {id:'wave2',kind:'main',text:'Repel Wave 2: Battlesuits & armored APCs',max:5,hidden:true},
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
   wave2On:false,wave3On:false,waveCleared:0,promptT:0
  }
  w.s=S
  w.bounds={x0:ox-280,x1:ox+280,z0:oz-280,z1:oz+280}

  K.ground(w,420,420,ox,oz)
  K2.waterPlane(w,860,860,ox,oz,0x123e5c)
  buildCompound(w,'oilrig',{scale:1.75})

  // Central Offshore Reactor Core to defend
  S.plant=K2.nuclearPlant(w,...P(0,0),{name:'Offshore Reactor Core',hp:1600})
  S.lockPod=K2.reactor(w,ox+42,0,oz+34,{name:'Hostage Lockdown Generator',hp:190,color:0xffaa2a,radius:3.6,height:7.5})

  // Real animated Fire Dragon circling the oil rig derrick!
  S.dragon=K2.dragon(w,ox+68,34,oz-55,{kind:'fire',name:'Offshore Fire Dragon',hp:300,center:new V(ox,w.floor,oz),radius:88,alt:34})

  // Wave 1: 1 assault gunship + 4 hunter drones targeting the rig
  S.wave1.push(K.gunship(w,ox-90,34,oz-115,{name:'Siege Gunship 1',hp:360,boss:false,center:new V(ox,w.floor,oz),radius:85,alt:34,targetFn:()=>S.plant}))
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2+.4
   S.wave1.push(K.drone(w,ox+Math.cos(a)*110,24,oz+Math.sin(a)*110,{name:'Siege Drone '+(i+1),hp:95,speed:19,targetFn:()=>S.plant}))
  }

  w.phase='Wave 1'
  return {pos:new V(ox,w.floor,oz+135),yaw:0}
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
   w.say('Wave 2 inbound!',2.6)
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
    w.phase='Final Wave'
    w.say('Siege Command Gunship incoming!',2.8)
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

  if(S.lockPod.alive)w.mark(new V(S.lockPod.pos.x,w.floor+9,S.lockPod.pos.z),'HOSTAGE','main')
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),'GUNSHIP','main')
  for(const u of [...S.wave1,...S.wave2].filter(e=>e.alive).slice(0,2))w.mark(u.pos.clone().add(new V(0,3,0)),'HOSTILE','main')
 },

 isComplete:w=>w.obj('rescue')?.done&&w.obj('wave1')?.done&&w.obj('wave2')?.done&&w.obj('wave3')?.done
}
