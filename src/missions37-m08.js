import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
const V=T.Vector3

// Mission 8 / Lost Destroyer
// Frozen Arctic channel with 4 enemy research bases running energy-field jammers that disrupt
// sensors inside their domes. Destroy the 4 jammers to reveal the trapped Allied Destroyer
// and sink the experimental Leviathan Submarine without losing the friendly ship.
export const destroyer08={
 id:'lost-destroyer',
 title:'Lost Destroyer',
 location:'Glacier Strait  /  Frozen Research Sea',
 introSeconds:6.0,
 origin:[12600,0,9400],
 briefing:'Our experimental naval destroyer has vanished behind four Arctic energy-field jammers. Destroy all four jammer generators to clear sensor interference, clear the coastal batteries, and sink the experimental Leviathan Submarine while keeping the destroyer afloat.',
 outro:'The Leviathan Submarine is sunk and the Allied Destroyer is sailing clear of Glacier Strait.',
 objectives:[
  {id:'jammers',kind:'main',text:'Destroy 4 energy-field jammer generators',max:4},
  {id:'turrets',kind:'main',text:'Destroy coastal flak batteries',max:6},
  {id:'sub',kind:'main',text:'Sink the Leviathan Submarine',hidden:true},
  {id:'ship_hp',kind:'side',text:'Keep Allied Destroyer above 80% hull integrity'}
 ],
 statRows:w=>[
  ['Jammers destroyed',w.s.jammers.filter(j=>!j.alive).length+' / 4'],
  ['Flak batteries down',w.s.turrets.filter(t=>!t.alive).length+' / 6'],
  ['Destroyer hull',Math.max(0,Math.round(100*w.s.ship.hp/w.s.ship.maxHp))+'%']
 ],
 bossHint:(w,b)=>'Stay mobile over the ice channel — keep the Leviathan aimed away from the Allied Destroyer',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={jammers:[],turrets:[],ship:null,sub:null,subOn:false,jamWarnT:0,promptT:0}
  w.s=S
  w.bounds={x0:ox-300,x1:ox+300,z0:oz-300,z1:oz+280}

  // Frozen ice channel flanked by snow-covered research islands
  K2.snowGround(w,720,720,ox,oz)
  K2.waterPlane(w,150,620,ox,oz,0x103852)

  // Four enemy coastal bases with Energy-Field Jammer Generators
  const basePos=[
   ['SW Jammer Base',-145,105],
   ['SE Jammer Base',145,105],
   ['NW Jammer Base',-145,-115],
   ['NE Jammer Base',145,-115]
  ]
  basePos.forEach(([name,x,z],i)=>{
   K.block(w,...P(x+(x<0?-24:24),z),18,16,8)
   const jm=K2.jammer(w,...P(x,z),{name,hp:205,range:68})
   S.jammers.push(jm)
   K.barrel(w,...P(x+9,z+7));K.barrel(w,...P(x-9,z-7))
   S.turrets.push(K.turret(w,ox+x+(x<0?26:-26),0,oz+z,{name:'Flak Battery '+(i+1),hp:140,range:165,aa:true,dmg:7}))
  })
  // Two central ice-breaker flak turrets
  S.turrets.push(
   K.turret(w,ox-92,0,oz-5,{name:'Flak Battery 5',hp:145,range:165,aa:true,dmg:7}),
   K.turret(w,ox+92,0,oz-5,{name:'Flak Battery 6',hp:145,range:165,aa:true,dmg:7})
  )

  // Patrol APCs & aerial gunship escort
  K.apc(w,...P(-115,40),{route:[P(-115,40),P(-115,-40)]})
  K.apc(w,...P(115,-40),{route:[P(115,-40),P(115,40)]})
  K.gunship(w,ox,34,oz-40,{name:'Arctic Patrol Gunship',hp:360,boss:false,center:new V(ox,w.floor,oz),radius:95,alt:34})

  // Trapped Allied Destroyer in the northern channel
  S.ship=K2.friendlyShip(w,...P(-22,-175),{name:'Allied Destroyer',hp:1500})

  w.phase='Jammer sweep'
  return {pos:new V(ox,w.floor,oz+210),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy all 4 purple Energy-Field Jammers to lift interference and locate the Allied Destroyer'
  w.s.promptT=7
  w.say('Glacier Strait  /  Severe energy-field interference detected!',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(!S.ship.alive){w.fail('The Allied Destroyer was sunk!');return}

  // Special mechanic: flying inside an active jammer dome warns of sensor distortion!
  const jammed=S.jammers.some(j=>j.alive&&j.pos.distanceTo(pl)<j.range)
  if(jammed&&w.time-S.jamWarnT>3.2){
   S.jamWarnT=w.time
   w.say('SENSORS DISTORTED  /  Destroy the Energy-Field Generator!',1.8)
  }

  const jDown=S.jammers.filter(j=>!j.alive).length
  const tDown=S.turrets.filter(t=>!t.alive).length
  w.progress('jammers',jDown)
  w.progress('turrets',tDown)

  // Once all 4 jammers are destroyed, Leviathan Submarine surfaces to attack the Destroyer!
  if(jDown>=4&&!S.subOn){
   S.subOn=true
   w.reveal('sub')
   w.phase='Leviathan encounter'
   w.say('Sensors clear! Experimental LEVIATHAN SUBMARINE surfacing near the Allied Destroyer!',3.5)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const sub=K2.submarineBoss(w,ox+28,oz-115,{name:'Leviathan Submarine',hp:1150,ship:S.ship})
   sub.hint=world=>destroyer08.bossHint(world,sub)
   S.sub=sub;w.boss=sub
  }
  if(S.subOn&&S.sub&&!S.sub.alive&&!w.obj('sub').done){
   w.complete('sub');w.boss=null
   w.say('Leviathan Submarine sunk!',2.8)
  }

  if(destroyer08.isComplete(w)&&S.ship.hp/S.ship.maxHp>=.8&&!w.obj('ship_hp').done){
   w.complete('ship_hp')
  }

  // Waypoints (hidden slightly when jammed? Keep jammer markers visible so player always has direction)
  for(const j of S.jammers.filter(u=>u.alive))w.mark(new V(j.pos.x,w.floor+11,j.pos.z),'JAMMER','main')
  if(S.sub?.alive)w.mark(new V(S.sub.pos.x,w.floor+10,S.sub.pos.z),'LEVIATHAN','main')
  const nearT=S.turrets.filter(u=>u.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl)).slice(0,2)
  for(const t of nearT)w.mark(t.pos.clone().add(new V(0,4,0)),'FLAK','side')
 },

 isComplete:w=>w.obj('jammers')?.done&&w.obj('turrets')?.done&&w.obj('sub')?.done
}
