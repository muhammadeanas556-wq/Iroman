import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 4 / Jungle Stronghold (Fortress Compound)
// Built around the real 3D Jungle River Camp (stilt huts, rope bridges, docks, patrol boats, lush trees).
export const compound05={
 id:'compound',
 title:'Jungle Stronghold',
 location:'East Financial Plaza  /  Shared City',
 inCity:true,
 assets:['scoutTank','forestGolem','umbraxon','protector'],
 introSeconds:3.0,
 origin:[380,0,220],
 briefing:'The Syndicate command compound is prepping three stolen long-range missiles. Smash the ten perimeter defenses, destroy all three launch silos before lift-off, and obliterate the mansion reactor core.',
 outro:'The missiles are scrapped and the fortress reactor is gone. The Syndicate leadership has fled into the skies.',
 objectives:[
  {id:'perimeter',kind:'main',text:'Destroy 10 perimeter defenses',max:10},
  {id:'silos',kind:'main',text:'Stop all 3 launch silos before liftoff',max:3},
  {id:'suits',kind:'main',text:'Defeat jungle monster champions',max:3},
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
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}
  // Uses the shared Free-Flight City eastern plaza (no separate mountain/jungle world).

  // Ten perimeter defenses placed strictly OUTDOORS or on ACTUAL ROOFTOPS (never inside buildings!)
  const turretCoords=[[-96,64],[96,64],[-96,-20],[96,-20],[-96,-102],[96,-102]]
  turretCoords.forEach(([x,z],i)=>{
   const rawX=ox+x,rawZ=oz+z
   const roof=w.findRooftopSpot?.(rawX,rawZ,3.5)
   const spot=roof||(w.findExteriorSpot?w.findExteriorSpot(rawX,rawZ,3.5):{x:rawX,z:rawZ,y:w.floor})
   const t=K.turret(w,spot.x,spot.y-w.floor,spot.z,{name:'Compound AA '+(i+1),hp:145,range:155,aa:true,dmg:7})
   if(roof)t.onRooftop=true
   S.perimeter.push(t)
  })
  const apc1Spot=w.findExteriorSpot?w.findExteriorSpot(ox-48,oz+45,4):{x:ox-48,z:oz+45}
  const apc2Spot=w.findExteriorSpot?w.findExteriorSpot(ox+48,oz-15,4):{x:ox+48,z:oz-15}
  const tow1Spot=w.findExteriorSpot?w.findExteriorSpot(ox-68,oz+18,4):{x:ox-68,z:oz+18}
  const tow2Spot=w.findExteriorSpot?w.findExteriorSpot(ox+68,oz+18,4):{x:ox+68,z:oz+18}
  S.perimeter.push(
   K.apc(w,apc1Spot.x,apc1Spot.z,{route:[[apc1Spot.x,apc1Spot.z],[ox+48,oz+45]],yaw:1.57}),
   K.apc(w,apc2Spot.x,apc2Spot.z,{route:[[apc2Spot.x,apc2Spot.z],[ox-48,oz-15]],yaw:-1.57}),
   K.tower(w,tow1Spot.x,tow1Spot.z),
   K.tower(w,tow2Spot.x,tow2Spot.z)
  )

  // Three missile silos placed strictly outdoors with generous spacing and fair 300s timer!
  const siloPos=[['West Launch Silo',-76,-65],['East Launch Silo',76,-65],['North Command Silo',0,-152]]
  for(const [name,x,z] of siloPos){
   const sSpot=w.findExteriorSpot?w.findExteriorSpot(ox+x,oz+z,6.5):{x:ox+x,z:oz+z}
   const sl=K2.missileSilo(w,sSpot.x,sSpot.z,{
    name,hp:240,launchTime:300,
    onLaunch:()=>{S.launched=true;w.fail(name+' finished its countdown and launched its warhead toward civilian sectors! Destroy all 3 Launch Silos before the timer hits zero.')}
   })
   S.silos.push(sl)
   K.barrel(w,sSpot.x-9,sSpot.z+7);K.barrel(w,sSpot.x+9,sSpot.z+7)
  }

  // Three elite animated jungle monsters (NO boxy robots!) + flying & ground garrison (placed outdoors!)
  const M=(kind,x,z)=>{
   const sp=w.findExteriorSpot?w.findExteriorSpot(ox+x,oz+z,5):{x:ox+x,z:oz+z}
   return Monsters.monster(w,kind,sp.x,sp.z)||K.soldier(w,sp.x,sp.z)
  }
  S.suits.push(M('cyclops',-45,-25),M('brute',0,-35),M('demon',45,-25))
  M('gargoyle',-26,18);M('lurker',26,18);M('gargoyle',-18,-32);M('demon',18,-32)

  // Central weapons reactor (armored/hidden objective until silos are stopped)
  const rSpot=w.findExteriorSpot?w.findExteriorSpot(ox,oz-55,6.5):{x:ox,z:oz-55}
  S.reactor=K2.reactor(w,rSpot.x,0,rSpot.z,{name:'Mansion Weapons Reactor',hp:360,color:0xff4c2c,radius:5.2,height:11})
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

  // Warn player clearly via JARVIS before any silo reaches zero!
  const minT=Math.min(...S.silos.filter(s=>s.alive).map(s=>s.timer),999)
  if(minT<90&&!S.warn90){S.warn90=true;w.jarvis?.('Sir, critical warning: a launch silo is under 90 seconds from firing. Destroy all remaining silos immediately.','silo_90',4.5,true)}
  if(minT<60&&!S.warn60){S.warn60=true;w.say('WARNING! Missile liftoff in under 60 seconds!',3.0);w.jarvis?.('Sir, under 60 seconds to missile launch! Prioritize the red silo markers now!','silo_60',4.5,true)}
  if(minT<30&&!S.warn30){S.warn30=true;w.jarvis?.('Sir, 30 seconds until launch! Strike the remaining missile silo immediately!','silo_30',4.5,true)}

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
  for(const b of S.suits.filter(u=>u.alive).slice(0,2))w.mark(b.pos.clone().add(new V(0,3,0)),'CHAMPION','main')
  const nearP=S.perimeter.filter(u=>u.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))[0]
  if(nearP)w.mark(nearP.pos.clone().add(new V(0,5,0)),'DEFENSE','side')
 },

 isComplete:w=>w.obj('perimeter')?.done&&w.obj('silos')?.done&&w.obj('suits')?.done&&w.obj('reactor')?.done
}
