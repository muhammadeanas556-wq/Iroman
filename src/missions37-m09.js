import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
const V=T.Vector3

// Mission 9 / On Defense
// Returning rival boss Cobalt Titan attacks HQ in the urban core, supported by aerial squads.
// Special mechanic: Cobalt Titan periodically retreats to one of 4 protected city power stations
// to recharge his armor — track and pressure him without destroying the city's power grid!
export const defense09={
 id:'on-defense',
 title:'On Defense',
 location:'Metro Spire District  /  City Grid',
 introSeconds:5.8,
 origin:[15800,0,9400],
 briefing:'Cobalt Titan has returned to strike Metro Spire HQ with an aerial strike wing. Track him across the skyline, interrupt his recharge runs at the four city power stations, and keep the power grid intact.',
 outro:'Cobalt Titan is down for good and the city power grid stayed online. Metro Spire HQ stands unbroken.',
 objectives:[
  {id:'support',kind:'main',text:'Eliminate hostile aerial support units',max:6},
  {id:'boss',kind:'main',text:'Defeat Cobalt Titan over the city'},
  {id:'grid_intact',kind:'side',text:'Keep all 4 city power stations intact'},
  {id:'hq_hp',kind:'side',text:'Keep Metro Spire HQ above 75% integrity'}
 ],
 statRows:w=>[
  ['Power stations intact',w.s.stations.filter(s=>s.alive).length+' / 4'],
  ['Support units downed',w.s.support.filter(u=>!u.alive).length+' / 6'],
  ['HQ integrity',Math.max(0,Math.round(100*w.s.hq.hp/w.s.hq.maxHp))+'%']
 ],
 bossHint:(w,b)=>b.act==='recharge'?'Cobalt Titan siphoning city power  /  Pressure him off the station!':'Watch your fire near the 4 glowing city power stations',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={hq:null,stations:[],support:[],boss:null,wave2:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-260,x1:ox+260,z0:oz-260,z1:oz+260}

  K.cityGround(w,620,620,ox,oz)
  K.road(w,...P(-220,0),...P(220,0),14)
  K.road(w,...P(0,-220),...P(0,220),14)
  S.hq=K.hqStructure(w,...P(0,0),{name:'Metro Spire HQ',hp:1400,sx:26,sz:26,h:52})

  // City skyscrapers framing aerial dogfight corridors
  for(const [x,z,sx,sz,h] of [
   [-110,-95,22,22,42],[110,-95,22,22,46],[-110,95,22,22,38],[110,95,22,22,44],
   [-155,0,20,28,34],[155,0,20,28,36],[0,-155,28,20,40],[0,155,28,20,35]
  ])K.skyline(w,...P(x,z),sx,sz,h)

  // Four protected city power stations that Cobalt Titan tries to recharge at!
  for(const [name,x,z] of [
   ['North-West Substation',-68,-68],
   ['North-East Substation',68,-68],
   ['South-West Substation',-68,68],
   ['South-East Substation',68,68]
  ]){
   S.stations.push(K2.powerStation(w,...P(x,z),{name,hp:450}))
  }

  // Returning boss Cobalt Titan with station-recharge AI
  const boss=K2.rivalBoss(w,ox,32,oz-95,{
   name:'Cobalt Titan',hp:1200,center:new V(ox,w.floor,oz),radius:86,stations:S.stations
  })
  boss.hint=world=>defense09.bossHint(world,boss)
  S.boss=boss;w.boss=boss

  // Initial aerial support wing (3 battlesuits + 3 hunter drones)
  for(let i=0;i<3;i++){
   const a=i*2.1
   S.support.push(K2.battlesuit(w,ox+Math.cos(a)*90,26,oz+Math.sin(a)*90,{name:'Support Battlesuit '+(i+1),hp:175,speed:21}))
   S.support.push(K.drone(w,ox-Math.cos(a)*85,22,oz-Math.sin(a)*85,{name:'Support Drone '+(i+1),hp:100,speed:19,targetFn:()=>S.hq}))
  }

  w.phase='City defense'
  return {pos:new V(ox,w.floor,oz+105),yaw:0}
 },

 onStart(w){
  w.prompt='Defeat Cobalt Titan & his support wing  /  Do NOT let the city power stations be destroyed!'
  w.s.promptT=7
  w.say('Alert! Cobalt Titan sighted over Metro Spire HQ!',3.2)
 },

 update(w,dt){
  const S=w.s
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(!S.hq.alive){w.fail('Metro Spire HQ collapsed!');return}

  const gridAlive=S.stations.filter(s=>s.alive).length
  if(gridAlive<=2){w.fail('City power grid failed — too many substations destroyed!');return}

  const supDown=S.support.filter(u=>!u.alive).length
  w.progress('support',supDown)

  if(!S.boss.alive&&!w.obj('boss').done){
   w.complete('boss');w.boss=null
   w.say('Cobalt Titan neutralized!',2.8)
  }

  if(defense09.isComplete(w)){
   if(gridAlive===4&&!w.obj('grid_intact').done)w.complete('grid_intact')
   if(S.hq.hp/S.hq.maxHp>=.75&&!w.obj('hq_hp').done)w.complete('hq_hp')
  }

  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),S.boss.act==='recharge'?'RECHARGING!':'COBALT TITAN','main')
  for(const u of S.support.filter(e=>e.alive).slice(0,3))w.mark(u.pos.clone().add(new V(0,3,0)),'SUPPORT','main')
 },

 isComplete:w=>w.obj('support')?.done&&w.obj('boss')?.done
}
