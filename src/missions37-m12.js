import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
import * as Monsters from './missions37-monsters.js'
import {buildCompound} from './missions37-env.js'
const V=T.Vector3

// Mission 11 / Secret Lab Tether (Space Tether)
// Built around the real 3D Secret Lab Compound (geodesic dome, main lab, radar dishes, tunnels).
export const tether12={
 id:'space-tether',
 title:'Secret Lab Tether',
 location:'Midtown Skyscraper District  /  Shared City',
 inCity:true,
 assets:['scoutTank','rocketTruck','stealthJet','hellforged','malgorath','secretLab','oilRig','dockyard','prisonCompound','m14Hunter','m14Wolf'],
 introSeconds:3.0,
 origin:[340,0,-420],
 briefing:'A massive orbital tether is harvesting solar power to arm the final citadel. Dismantle it layer by layer: destroy the 4 energy collectors, demolish the 4 control centers, then ascend the tether spire to sever all 5 main couplings before the countdown runs out!',
 outro:'The orbital tether has collapsed into the canyon. Victor Von Doom\'s energy supply is cut — prepare for the final showdown!',
 objectives:[
  {id:'collectors',kind:'main',text:'Destroy 4 outer energy collectors',max:4},
  {id:'controls',kind:'main',text:'Destroy 4 tether control centers',max:4,hidden:true},
  {id:'couplings',kind:'main',text:'Sever 5 orbital tether couplings before countdown',max:5,hidden:true},
  {id:'fast_spire',kind:'side',text:'Sever all 5 tether couplings with 45s+ left'}
 ],
 statRows:w=>[
  ['Collectors down',w.s.collectors.filter(c=>!c.alive).length+' / 4'],
  ['Control centers down',w.s.controls.filter(c=>!c.alive).length+' / 4'],
  ['Couplings severed',w.s.couplings.filter(c=>!c.alive).length+' / 5']
 ],

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={
   collectors:[],controls:[],couplings:[],stage:1,countdown:135,
   spireTimerOn:false,promptT:0
  }
  w.s=S
  w.bounds={x0:-850,x1:850,z0:-1250,z1:850}
  // Uses the shared Free-Flight City midtown district (no separate lab/canyon world).

  // Towering Orbital Tether Spire at center (0, 0) reaching 165m high!
  const spireG=new T.Group();w.root.add(spireG)
  K.C(K.palette.steel(),6.5,165,ox,w.floor+82.5,oz,spireG)
  const beamM=new T.MeshBasicMaterial({color:0x4ce8ff,transparent:true,opacity:.45,toneMapped:false})
  K.C(beamM,2.2,170,ox,w.floor+85,oz,spireG)
  w.addSolid(ox-6,w.floor,oz-6,ox+6,w.floor+165,oz+6,{walk:true,mesh:spireG})

  // Stage 1: Four energy collectors positioned around the Secret Lab perimeter
  for(const [name,x,z] of [
   ['Collector Alpha',-115,95],['Collector Beta',115,95],
   ['Collector Gamma',-115,-95],['Collector Delta',115,-95]
  ]){
   S.collectors.push(K2.reactor(w,ox+x,0,oz+z,{name,hp:200,color:0xffb83c,radius:4.4,height:9}))
   K.turret(w,ox+x+(x<0?20:-20),0,oz+z,{name:'Spire AA',hp:140,range:165,aa:true,dmg:7})
  }

  // Stage 2: Four fortified control centers (shielded/invuln until Stage 1 clears)
  for(const [name,x,z] of [
   ['North Control',0,-115],['South Control',0,115],
   ['West Control',-105,0],['East Control',105,0]
  ]){
   const f=K2.factory(w,...P(x,z),{name,hp:240})
   f.invuln=true
   S.controls.push(f)
  }

  // Stage 3: Five elevated tether couplings stacked along the central spire!
  for(let i=0;i<5;i++){
   const ang=i*1.25
   const y=18+i*15
   const cp=K2.reactor(w,ox+Math.cos(ang)*8.5,y,oz+Math.sin(ang)*8.5,{
    name:'Tether Coupling '+(i+1),hp:180,color:0x4ce8ff,radius:3.2,height:5.5
   })
   cp.invuln=true
   S.couplings.push(cp)
  }

  // Defenders: real animated Monsters & armored APCs (NO boxy robots!)
  const M=(kind,x,z)=>Monsters.monster(w,kind,ox+x,oz+z)||K.soldier(w,ox+x,oz+z)
  M('cyclops',-45,-45);M('brute',45,45);M('demon',-45,45);M('gargoyle',45,-45)
  K.apc(w,...P(-50,55),{route:[P(-50,55),P(50,55)]})
  K.apc(w,...P(50,-55),{route:[P(50,-55),P(-50,-55)]})

  w.phase='Stage 1  /  Energy collectors'
  return {pos:new V(ox,w.floor,oz+195),yaw:0}
 },

 onStart(w){
  w.prompt='Stage 1: Destroy the 4 golden Energy Collectors to expose the Control Centers'
  w.s.promptT=7
  w.say('Helios Orbital Tether  /  Dismantle the outer power collectors first!',3.2)
 },

 update(w,dt){
  const S=w.s
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  const c1=S.collectors.filter(u=>!u.alive).length
  const c2=S.controls.filter(u=>!u.alive).length
  const c3=S.couplings.filter(u=>!u.alive).length
  w.progress('collectors',c1)
  if(S.stage>=2)w.progress('controls',c2)
  if(S.stage>=3)w.progress('couplings',c3)

  // Unlock Stage 2 when all 4 collectors fall
  if(S.stage===1&&c1>=4){
   S.stage=2
   for(const f of S.controls)f.invuln=false
   w.reveal('controls')
   w.phase='Stage 2  /  Control centers'
   w.say('Collectors offline! Four Tether Control Centers are now vulnerable!',3.2)
   // Reinforce with heavy monsters & a Warlord Tank!
   const [ox,oz]=[w.origin.x,w.origin.z]
   const M=(kind,x,z)=>Monsters.monster(w,kind,ox+x,oz+z)||K.soldier(w,ox+x,oz+z)
   M('brute',-55,0);M('cyclops',55,0)
  }

  // Unlock Stage 3 (Countdown!) when all 4 control centers fall
  if(S.stage===2&&c2>=4){
   S.stage=3;S.spireTimerOn=true
   for(const cp of S.couplings)cp.invuln=false
   w.reveal('couplings')
   w.phase='Stage 3  /  Spire countdown'
   w.say('CONTROL CENTERS DOWN! Sever all 5 Orbital Tether Couplings before overload (135s)!',3.8)
   w.prompt='Fly up the central Tether Spire and destroy all 5 glowing cyan couplings before time expires!'
   S.promptT=7
  }

  if(S.spireTimerOn&&c3<5){
   S.countdown-=dt
   w.phase='Spire overload  /  '+Math.max(0,Math.ceil(S.countdown))+'s'
   if(S.countdown<=0){w.fail('The Orbital Tether finished charging and fired!');return}
  }
  if(S.stage===3&&c3>=5&&S.countdown>=45&&!w.obj('fast_spire').done){
   w.complete('fast_spire')
  }

  // Waypoints by active stage
  if(S.stage===1){
   for(const u of S.collectors.filter(e=>e.alive))w.mark(u.pos.clone().add(new V(0,9,0)),'COLLECTOR','main')
  }else if(S.stage===2){
   for(const u of S.controls.filter(e=>e.alive))w.mark(new V(u.pos.x,w.floor+11,u.pos.z),'CONTROL','main')
  }else{
   for(const u of S.couplings.filter(e=>e.alive))w.mark(u.pos.clone().add(new V(0,4,0)),'COUPLING','main')
  }
 },

 isComplete:w=>w.obj('collectors')?.done&&w.obj('controls')?.done&&w.obj('couplings')?.done
}
