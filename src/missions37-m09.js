import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3

// Mission 8 / On Defense — INSIDE THE REAL FREE-FLIGHT CITY!
// Defend the real metropolis streets & skyline from an invading monster pack,
// an animated Ice Dragon, armored carriers, and the giant Alpha Cyclops Overlord!
export const defense09={
 id:'on-defense',
 title:'City Defense',
 location:'Free-Flight Metropolis  /  Downtown Grid',
 inCity:true,
 assets:['iceDragon','forestGolem','umbraxon','ironvex','auric','aetherion','scoutTank','vtolJet'],
 introSeconds:3.0,
 origin:[0,0,0],
 briefing:'A giant Alpha Cyclops Overlord, an Ice Dragon, and a monster vanguard are rampaging through downtown. Hold the city streets, protect the four power substations, and take down the Overlord!',
 outro:'The Alpha Cyclops Overlord has fallen and downtown power is secure.',
 objectives:[
  {id:'support',kind:'main',text:'Eliminate invading monsters & Ice Dragon',max:10},
  {id:'boss',kind:'main',text:'Defeat Alpha Cyclops Overlord'},
  {id:'grid_intact',kind:'side',text:'Keep all 4 city power substations intact'}
 ],
 statRows:w=>[
  ['Substations intact',w.s.stations.filter(s=>s.alive).length+' / 4'],
  ['Invaders defeated',w.s.support.filter(u=>!u.alive).length+' / 10']
 ],
 bossHint:(w,b)=>'Massive Cyclops Overlord — stay airborne above the avenue and punish his heavy slams!',

 build(w){
  const center=new V(0,0,255)
  const S={stations:[],support:[],boss:null}
  w.s=S
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}

  // Four protected city power substations positioned cleanly along the wide downtown avenue
  for(const [name,x,z] of [
   ['North-West Substation',-18,220],
   ['North-East Substation',18,220],
   ['South-West Substation',-18,290],
   ['South-East Substation',18,290]
  ]){
   S.stations.push(K2.powerStation(w,x,z,{name,hp:450}))
  }

  // Giant Oversized 100 HP Boss Monster: Forest Guardian Golem!
  const boss=Monsters.bossMonster(w,'forestGolem',0,245,{name:'Forest Guardian Golem',hp:100})
  boss.hint=world=>defense09.bossHint(world,boss)
  S.boss=boss;w.boss=boss

  // Diverse new 3D Monsters + real animated Ice Dragon (100 HP Boss) + Allied VTOL support!
  const M=(kind,x,z,route)=>Monsters.monster(w,kind,x,z,{route})||K.soldier(w,x,z,{route})
  S.support.push(
   M('auric',-12,275,[[-12,275],[-12,210]]),
   M('umbraxon',12,275,[[12,275],[12,210]]),
   M('aetherion',-14,240,[[-14,240],[14,240]]),
   M('ironvex',14,230,[[14,230],[-14,230]]),
   M('demon',0,215,[[0,215],[0,285]]),
   M('auric',-48,255,[[-48,255],[-24,255]]),
   M('umbraxon',48,255,[[48,255],[24,255]]),
   M('aetherion',-42,195,[[-42,195],[-12,215]]),
   M('ironvex',42,195,[[42,195],[12,215]]),
   K2.dragon(w,65,42,240,{kind:'ice',name:'Downtown Ice Dragon',hp:100,center,radius:105,alt:40})
  )
  K.allyJet(w,-125,58,240,{name:'Defense VTOL-1',center,radius:140,alt:58,phase:0,hp:220})

  w.phase='City defense'
  return {pos:new V(0,0,320),yaw:0}
 },

 onStart(w){
  w.say('Alert! Alpha Cyclops Overlord & monsters attacking downtown!',2.8)
 },

 update(w,dt){
  const S=w.s
  const gridAlive=S.stations.filter(s=>s.alive).length
  if(gridAlive<=1){w.fail('Downtown power grid collapsed!');return}

  w.progress('support',S.support.filter(u=>!u.alive).length)

  if(!S.boss.alive&&!w.obj('boss').done){
   w.complete('boss');w.boss=null
   w.say('Alpha Cyclops Overlord defeated!',2.6)
  }

  if(defense09.isComplete(w)&&gridAlive===4&&!w.obj('grid_intact').done){
   w.complete('grid_intact')
  }

  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,5.5,0)),'OVERLORD','main')
  for(const u of S.support.filter(e=>e.alive).slice(0,2))w.mark(u.pos.clone().add(new V(0,3,0)),'HOSTILE','main')
 },

 isComplete:w=>w.obj('support')?.done&&w.obj('boss')?.done
}
