import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3

// Mission 4 / Syndicate Factories
// Alpine mountain town with four fortified weapons factories and civilian worker transports.
// Special mechanic: destroying a factory while its local perimeter defenses are still active
// triggers a Syndicate retaliation squad targeting civilians in the central town.
export const factories04={
 id:'factories',
 title:'Syndicate Factories',
 location:'Valdoria Alpine Valley  /  Mountain Sector',
 introSeconds:6.0,
 origin:[15800,0,6200],
 briefing:'Four alpine factories are mass-producing stolen weapons around Valdoria Town. Clear each factory perimeter before detonating the facility — striking recklessly will provoke Syndicate retaliation against the civilian workers.',
 outro:'All four weapons factories are demolished and Valdoria Town is safe. Syndicate arms production in the region has collapsed.',
 objectives:[
  {id:'defenses',kind:'main',text:'Eliminate factory perimeter defenses',max:8},
  {id:'factories',kind:'main',text:'Destroy all 4 Syndicate factories',max:4},
  {id:'retaliation',kind:'main',text:'Eliminate Syndicate response drones',max:4,hidden:true},
  {id:'zero_civ',kind:'side',text:'Keep all 4 civilian transports alive'},
  {id:'clean_order',kind:'side',text:'Clear perimeter defenses before bombing each factory'}
 ],
 statRows:w=>[
  ['Factories destroyed',w.s.factories.filter(f=>!f.alive).length+' / 4'],
  ['Civilians saved',w.s.civs.filter(c=>c.alive).length+' / 4'],
  ['Retaliation triggers',String(w.s.reckless)]
 ],

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={factories:[],defenses:[],civs:[],raiders:[],reckless:0,raiderWave:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-260,x1:ox+260,z0:oz-260,z1:oz+260}

  K2.mountainGround(w,620,620,ox,oz)
  K.road(w,...P(-190,0),...P(190,0),10)
  K.road(w,...P(0,-190),...P(0,190),10)
  K.rocks(w,65,{x0:ox-240,x1:ox+240,z0:oz-240,z1:oz+240},41)

  // Central mountain town structures & civilian loop
  for(const [x,z,sx,sz,h] of [
   [-28,-26,14,12,8],[28,-26,14,12,8],[-28,28,14,12,7],[28,28,14,12,9]
  ])K.block(w,...P(x,z),sx,sz,h)
  const civRoute=[P(-52,-52),P(52,-52),P(52,52),P(-52,52)]
  for(let i=0;i<4;i++){
   const p=civRoute[i]
   const car=K.civilianCar(w,p[0],p[1],{route:civRoute,speed:6.2,hp:110,name:'Worker transport '+(i+1)})
   car.leg=(i+1)%4
   S.civs.push(car)
  }

  // Four surrounding factory zones, each paired with 2 perimeter defenses (AA turret + APC/guard).
  const zones=[
   ['North-West Factory',-145,-135],
   ['North-East Factory',145,-135],
   ['South-West Factory',-145,135],
   ['South-East Factory',145,135]
  ]
  const M=(kind,x,z)=>Monsters.monster(w,kind,...P(x,z))||K.soldier(w,...P(x,z))
  zones.forEach(([name,x,z],idx)=>{
   const aa=K.turret(w,ox+x+(x<0?24:-24),0,oz+z+(z<0?18:-18),{name:'Factory AA '+(idx+1),hp:145,range:140,aa:true,dmg:6})
   const apc=K.apc(w,...P(x+(x<0?18:-18),z+(z<0?-20:20)),{yaw:x<0?1.57:-1.57})
   S.defenses.push(aa,apc)
   K.watchtower(w,...P(x+(x<0?-22:22),z))
   K.barrel(w,...P(x+12,z+8));K.barrel(w,...P(x-12,z-8))
   M(idx%2?'demon':'lurker',x+14,z-10)
   const fac=K2.factory(w,...P(x,z),{
    name,hp:280,
    onDeath:()=>{
     const localAlive=(aa.alive?1:0)+(apc.alive?1:0)
     if(localAlive>0){
      S.reckless++
      w.say('WARNING! '+name+' fell while defenses were active  /  Syndicate retaliating on civilians!',3.6)
      for(let k=0;k<2;k++){
       const dr=K.drone(w,ox+x+k*14,26,oz+z,{name:'Retaliation Drone',hp:95,speed:19,targetFn:()=>S.civs.find(c=>c.alive)||null})
       S.raiders.push(dr)
      }
     }else{
      w.say(name+' neutralized cleanly  /  Civilians remain safe',2.4)
     }
    }
   })
   fac.localDefenses=[aa,apc]
   S.factories.push(fac)
  })

  w.phase='Factory sweep'
  return {pos:new V(ox,w.floor,oz+95),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy each factory\'s AA & APC defenses BEFORE bombing the factory to protect town workers'
  w.s.promptT=7
  w.say('Valdoria Mountain Sector  /  Protect the town workers in the valley center',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  const civAlive=S.civs.filter(c=>c.alive).length
  if(civAlive===0){w.fail('All civilian worker transports in Valdoria Town were destroyed.');return}

  const defDown=S.defenses.filter(d=>!d.alive).length
  const facDown=S.factories.filter(f=>!f.alive).length
  w.progress('defenses',defDown)
  w.progress('factories',facDown)

  // Once 2 factories fall, Syndicate deploys a response drone wing targeting town workers.
  if(facDown>=2&&!S.raiderWave){
   S.raiderWave=true
   w.reveal('retaliation')
   w.phase='Town defense'
   w.say('Syndicate response drones inbound on Valdoria Town!',3.2)
   const [ox,oz]=[w.origin.x,w.origin.z]
   for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    S.raiders.push(K.drone(w,ox+Math.cos(a)*115,30,oz+Math.sin(a)*115,{
     name:'Syndicate Drone '+(i+1),hp:105,speed:18,targetFn:()=>S.civs.find(c=>c.alive)||null
    }))
   }
  }
  if(S.raiderWave){
   const killed=S.raiders.filter(r=>!r.alive).length
   w.progress('retaliation',Math.min(4,killed))
  }

  if(factories04.isComplete(w)){
   if(civAlive===4&&!w.obj('zero_civ').done)w.complete('zero_civ')
   if(S.reckless===0&&!w.obj('clean_order').done)w.complete('clean_order')
  }

  // Waypoints
  for(const r of S.raiders.filter(u=>u.alive).slice(0,2))w.mark(r.pos.clone().add(new V(0,2.5,0)),'DRONE','main')
  for(const f of S.factories.filter(u=>u.alive).slice(0,3))w.mark(new V(f.pos.x,w.floor+11,f.pos.z),'FACTORY','main')
  const nearDef=S.defenses.filter(u=>u.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))[0]
  if(nearDef)w.mark(nearDef.pos.clone().add(new V(0,4,0)),'DEFENSE','side')
 },

 isComplete:w=>w.obj('defenses')?.done&&w.obj('factories')?.done&&w.obj('retaliation')?.done
}
