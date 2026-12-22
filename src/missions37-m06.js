import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 5 / Airfield Fortress (Flying Fortress)
// Real 3D Military Airfield (hangars, control tower, parked jets, fuel farm) under assault
// by a moving airborne Flying Fortress and a real animated Fire Dragon!
export const fortress06={
 id:'flying-fortress',
 title:'Airfield Fortress',
 location:'Military Airfield  /  High-Altitude Corridor',
 assets:['airfield','fireDragon'],
 introSeconds:3.0,
 origin:[6200,0,9400],
 briefing:'The Syndicate has launched a massive Flying Fortress aimed straight at the valley town. Take flight immediately, dismantle its six exterior engines and gun batteries from above and below, and bring it down before it reaches the city!',
 outro:'The Flying Fortress broke apart well short of the valley town. Aerial dominance belongs to you.',
 objectives:[
  {id:'escorts',kind:'main',text:'Shoot down fortress escort fighters',max:6},
  {id:'weakpoints',kind:'main',text:'Destroy all 6 fortress weak points',max:6},
  {id:'fortress',kind:'main',text:'Destroy the Flying Fortress'},
  {id:'safe_dist',kind:'side',text:'Destroy the fortress with 150m+ to spare'}
 ],
 statRows:w=>[
  ['Weak points destroyed',w.s.fort.weakPoints.filter(p=>!p.alive).length+' / 6'],
  ['Escorts downed',w.s.escorts.filter(e=>!e.alive).length+' / 6'],
  ['Distance to town',Math.max(0,Math.round(w.s.townZ-w.s.fort.pos.z))+' m']
 ],
 bossHint:(w,b)=>{
  const left=b.weakPoints.filter(p=>p.alive).length
  const dist=Math.max(0,Math.round(w.s.townZ-b.pos.z))
  return left>0?`Destroy ${left} exterior weak points (top, wings & belly)  /  ${dist}m to town`:`Hull exposed! Focus fire on the fortress core!  /  ${dist}m to town`
 },

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const townZ=oz+330
  const S={fort:null,escorts:[],townZ,reached:false,promptT:0}
  w.s=S
  w.bounds={x0:ox-360,x1:ox+360,z0:oz-360,z1:oz+400}

  K2.mountainGround(w,820,860,ox,oz+20)
  // Real 3D Military Airfield complex on the runway below!
  buildCompound(w,'airfield',{scale:1.95,offsetZ:95})
  // Real animated 3D Fire Dragon escorting the fortress!
  K2.dragon(w,ox-55,38,oz-120,{kind:'fire',name:'Airfield Fire Dragon',hp:300,center:new V(ox,w.floor,oz-40),radius:95,alt:36})

  // Moving Flying Fortress starting at oz - 220 advancing toward oz + 330 (~195s transit)
  const fort=K2.flyingFortress(w,ox,42,oz-220,{
   name:'Aegis-Breaker Flying Fortress',hp:1350,targetZ:townZ,speed:2.8,
   onReach:()=>{S.reached=true;w.fail('The Flying Fortress reached the valley town and opened fire!')}
  })
  fort.hint=world=>fortress06.bossHint(world,fort)
  S.fort=fort;w.boss=fort

  // Six aerial escorts: 4 hunter drones + 2 flying battlesuits
  for(let i=0;i<4;i++){
   S.escorts.push(K.drone(w,ox+(i-1.5)*36,46+(i%2)*8,oz-175,{name:'Fortress Drone '+(i+1),hp:100,speed:22}))
  }
  for(let i=0;i<2;i++){
   S.escorts.push(K2.battlesuit(w,ox+(i?-42:42),44,oz-195,{name:'Sky Guard '+(i+1),hp:170,speed:22}))
  }

  w.phase='Aerial pursuit'
  return {pos:new V(ox,w.floor,oz-85),yaw:Math.PI}
 },

 onStart(w){
  w.prompt='Take flight [Space] & Boost [Shift] to catch the Flying Fortress  /  Hit all 6 weak points!'
  w.s.promptT=7
  w.say('Flying Fortress advancing on Valdoria! Intercept at high altitude!',3.2)
 },

 update(w,dt){
  const S=w.s
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}
  if(S.reached)return

  const wpDown=S.fort.weakPoints.filter(p=>!p.alive).length
  const escDown=S.escorts.filter(e=>!e.alive).length
  w.progress('weakpoints',wpDown)
  w.progress('escorts',escDown)

  if(wpDown>=6&&w.phase!=='Core assault'){
   w.phase='Core assault'
   w.say('All 6 weak points destroyed  /  Fortress hull armor shattered!',3.0)
  }
  if(!S.fort.alive&&!w.obj('fortress').done){
   w.complete('fortress');w.boss=null
   if(S.townZ-S.fort.pos.z>=150&&!w.obj('safe_dist').done)w.complete('safe_dist')
  }

  // Waypoints
  const liveWps=S.fort.weakPoints.filter(p=>p.alive)
  for(const wp of liveWps.slice(0,4))w.mark(wp.pos.clone().add(new V(0,2,0)),'WEAK POINT','main')
  if(!liveWps.length&&S.fort.alive)w.mark(S.fort.pos.clone().add(new V(0,6,0)),'FORTRESS CORE','main')
  for(const e of S.escorts.filter(u=>u.alive).slice(0,2))w.mark(e.pos.clone().add(new V(0,2,0)),'ESCORT','side')
 },

 isComplete:w=>w.obj('escorts')?.done&&w.obj('weakpoints')?.done&&w.obj('fortress')?.done
}
