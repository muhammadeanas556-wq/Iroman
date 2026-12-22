import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3

// Mission 5 / Fortress Compound
// Heavily fortified hilltop mansion with ten perimeter defenses, three armed missile silos
// counting down to launch, patrolling enemy battlesuits, and a central weapons reactor.
export const compound05={
 id:'compound',
 title:'Fortress Compound',
 location:'Nefaria Cliffside Estate  /  Northern Ridge',
 introSeconds:6.0,
 origin:[19000,0,6200],
 briefing:'The Syndicate command compound is prepping three stolen long-range missiles. Smash the ten perimeter defenses, destroy all three launch silos before lift-off, and obliterate the mansion reactor core.',
 outro:'The missiles are scrapped and the fortress reactor is gone. The Syndicate leadership has fled into the skies.',
 objectives:[
  {id:'perimeter',kind:'main',text:'Destroy 10 perimeter defenses',max:10},
  {id:'silos',kind:'main',text:'Stop all 3 launch silos before liftoff',max:3},
  {id:'suits',kind:'main',text:'Defeat patrolling enemy battlesuits',max:3},
  {id:'reactor',kind:'main',text:'Destroy the mansion weapons reactor',hidden:true},
  {id:'fast_silos',kind:'side',text:'Neutralize all silos with 60s+ remaining'}
 ],
 statRows:w=>[
  ['Perimeter cleared',w.s.perimeter.filter(u=>!u.alive).length+' / 10'],
  ['Silos stopped',w.s.silos.filter(u=>!u.alive).length+' / 3'],
  ['Reactor destroyed',w.s.reactor&&!w.s.reactor.alive?'Yes':'No']
 ],

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={perimeter:[],silos:[],suits:[],reactor:null,reactorOpen:false,launched:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-250,x1:ox+250,z0:oz-250,z1:oz+250}

  K2.mountainGround(w,580,580,ox,oz)
  K.road(w,...P(0,210),...P(0,-140),11)
  K.rocks(w,55,{x0:ox-230,x1:ox+230,z0:oz-230,z1:oz+230},55)

  // Fortified compound walls and central mansion complex
  K.wall(w,...P(-110,80),...P(-22,80),{h:7,th:2.4})
  K.wall(w,...P(22,80),...P(110,80),{h:7,th:2.4})
  K.wall(w,...P(-110,-120),...P(-110,80),{h:7,th:2.4})
  K.wall(w,...P(110,-120),...P(110,80),{h:7,th:2.4})
  K.wall(w,...P(-110,-120),...P(110,-120),{h:7,th:2.4})
  // Grand mansion wings framing the reactor courtyard
  K.block(w,...P(-44,-55),32,26,14)
  K.block(w,...P(44,-55),32,26,14)
  K.block(w,...P(0,-88),66,20,16)
  for(const [x,z] of [[-105,75],[105,75],[-105,-115],[105,-115]])K.watchtower(w,...P(x,z))

  // Ten perimeter defenses (6 AA turrets + 4 armored vehicles / towers)
  const turretCoords=[[-96,64],[96,64],[-96,-20],[96,-20],[-96,-102],[96,-102]]
  turretCoords.forEach(([x,z],i)=>{
   S.perimeter.push(K.turret(w,ox+x,0,oz+z,{name:'Compound AA '+(i+1),hp:145,range:155,aa:true,dmg:7}))
  })
  S.perimeter.push(
   K.apc(w,...P(-48,45),{route:[P(-48,45),P(48,45)],yaw:1.57}),
   K.apc(w,...P(48,-15),{route:[P(48,-15),P(-48,-15)],yaw:-1.57}),
   K.tower(w,...P(-68,18)),
   K.tower(w,...P(68,18))
  )

  // Three missile silos counting down!
  const siloPos=[['West Launch Silo',-76,-65],['East Launch Silo',76,-65],['North Command Silo',0,-152]]
  for(const [name,x,z] of siloPos){
   const sl=K2.missileSilo(w,...P(x,z),{
    name,hp:240,launchTime:210,
    onLaunch:()=>{S.launched=true;w.fail(name+' launched its warhead toward civilian sectors!')}
   })
   S.silos.push(sl)
   K.barrel(w,...P(x-9,z+7));K.barrel(w,...P(x+9,z+7))
  }

  // Three patrolling aerial enemy battlesuits + ground monsters
  for(let i=0;i<3;i++){
   S.suits.push(K2.battlesuit(w,ox+(i-1)*55,18,oz-25,{name:'Guard Battlesuit '+(i+1),hp:175,speed:21}))
  }
  const M=(kind,x,z)=>Monsters.monster(w,kind,...P(x,z))||K.soldier(w,...P(x,z))
  M('cyclops',-26,18);M('brute',26,18);M('gargoyle',-18,-32);M('demon',18,-32)

  // Central weapons reactor (armored/hidden objective until silos are stopped)
  S.reactor=K2.reactor(w,ox,0,oz-55,{name:'Mansion Weapons Reactor',hp:360,color:0xff4c2c,radius:5.2,height:11})
  S.reactor.invuln=true

  w.phase='Compound breach'
  return {pos:new V(ox,w.floor,oz+165),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy the 3 Launch Silos before countdown hits zero, and clear all 10 perimeter defenses'
  w.s.promptT=7
  w.say('Nefaria Compound  /  Missile launch sequence detected!',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(S.launched)return

  const perDown=S.perimeter.filter(u=>!u.alive).length
  const silosDown=S.silos.filter(u=>!u.alive).length
  const suitsDown=S.suits.filter(u=>!u.alive).length
  w.progress('perimeter',perDown)
  w.progress('silos',silosDown)
  w.progress('suits',suitsDown)

  // Warn player when earliest active silo gets low
  const minT=Math.min(...S.silos.filter(s=>s.alive).map(s=>s.timer),999)
  if(minT<60&&!S.warn60){S.warn60=true;w.say('WARNING! Missile liftoff in under 60 seconds!',3.0)}

  if(silosDown>=3&&!S.reactorOpen){
   S.reactorOpen=true
   S.reactor.invuln=false
   w.reveal('reactor')
   w.phase='Reactor core'
   w.say('All missiles neutralized! Mansion Weapons Reactor shield dropped!',3.2)
   if(w.time<150&&!w.obj('fast_silos').done)w.complete('fast_silos')
  }
  if(S.reactorOpen&&!S.reactor.alive&&!w.obj('reactor').done){
   w.complete('reactor')
  }

  for(const s of S.silos.filter(u=>u.alive))w.mark(new V(s.pos.x,w.floor+16,s.pos.z),'SILO '+Math.ceil(s.timer)+'s','main')
  if(S.reactorOpen&&S.reactor.alive)w.mark(new V(S.reactor.pos.x,w.floor+10,S.reactor.pos.z),'REACTOR','main')
  for(const b of S.suits.filter(u=>u.alive).slice(0,2))w.mark(b.pos.clone().add(new V(0,3,0)),'BATTLESUIT','main')
  const nearP=S.perimeter.filter(u=>u.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))[0]
  if(nearP)w.mark(nearP.pos.clone().add(new V(0,5,0)),'DEFENSE','side')
 },

 isComplete:w=>w.obj('perimeter')?.done&&w.obj('silos')?.done&&w.obj('suits')?.done&&w.obj('reactor')?.done
}
