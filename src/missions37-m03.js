import * as T from 'three'
import * as K from './missions37-kit.js'
import * as Monsters from './missions37-monsters.js'
const V=T.Vector3
const {hypot,sin,cos}=Math

// Mission 3 / Stolen Arsenal
// A sprawling desert canyon operation with seven fortified weapons caches,
// anti-aircraft batteries, evacuating weapons convoys, allied fighter cover,
// and an armored Command Gunship over the central bridge.
export const arsenal03={
 id:'arsenal',
 title:'Stolen Arsenal',
 location:'Redrock Canyon  /  Karak Sector',
 introSeconds:6.5,
 origin:[12600,0,6200],
 briefing:'Seven hidden Redwater weapons depots line Redrock Canyon. Dismantle the outer outposts to uncover the North Stronghold, intercept armored supply convoys before they escape, and keep allied Viper pilots alive in the skies.',
 outro:'All seven Syndicate stockpiles are rubble and the canyon corridor is clear. Viper wing is returning to base intact.',
 objectives:[
  {id:'caches',kind:'main',text:'Destroy the 7 weapons caches',max:7},
  {id:'aa',kind:'main',text:'Destroy anti-aircraft batteries',max:6},
  {id:'convoys',kind:'main',text:'Intercept escaping weapons convoys',max:3,hidden:true},
  {id:'gunships',kind:'main',text:'Shoot down Syndicate gunships',max:2,hidden:true},
  {id:'commander',kind:'main',text:'Defeat the Canyon Command Gunship',hidden:true},
  {id:'vipers',kind:'side',text:'Keep both allied fighter pilots alive'},
  {id:'zero_escape',kind:'side',text:'Stop all weapons convoys (0 escaped)'}
 ],
 statRows:w=>[
  ['Caches destroyed',w.s.caches.filter(c=>!c.alive).length+' / 7'],
  ['Convoys escaped',String(w.s.escaped)],
  ['Allied pilots alive',w.s.vipers.filter(v=>v.alive).length+' / 2']
 ],
 bossHint:(w,b)=>b.act==='lock'?'Heavy salvo locked  /  Boost or Evade [L]':b.act==='stagger'?'Reactor exposed  /  Unleash beams':'Flank the wing pods and belly core',

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const S={
   caches:[],aa:[],convoys:[],gunships:[],vipers:[],
   northUnlocked:false,convoyLaunched:false,gunshipsLaunched:false,bossOn:false,
   escaped:0,boss:null,promptT:0
  }
  w.s=S
  w.bounds={x0:ox-310,x1:ox+310,z0:oz-340,z1:oz+290}

  // Massive desert canyon floor, highway, mesas, bunkers and central bridge.
  K.ground(w,740,760,ox,oz-20)
  K.road(w,...P(0,260),...P(0,-300),12)
  K.road(w,...P(-170,80),...P(170,80),10)
  K.road(w,...P(-170,-90),...P(170,-90),10)
  K.rocks(w,95,{x0:ox-280,x1:ox+280,z0:oz-300,z1:oz+260},19)

  // Towering red-rock canyon walls framing east/west gorge and north tunnel mouth.
  K.canyonWall(w,...P(-235,-300),...P(-235,240),{h:44,th:32})
  K.canyonWall(w,...P(235,-300),...P(235,240),{h:44,th:32})
  K.canyonWall(w,...P(-220,-315),...P(-32,-315),{h:42,th:24})
  K.canyonWall(w,...P(32,-315),...P(220,-315),{h:42,th:24})
  // Central elevated bridge spanning the mid-canyon choke point.
  K.bridge(w,...P(0,-90),86,16,12)

  // Fortified bunkers & watchtowers flanking outposts.
  for(const [x,z,sx,sz,h] of [
   [-138,135,18,14,7],[138,125,18,14,7],[-148,-18,20,16,8],[148,-24,20,16,8],
   [-118,-195,22,16,9],[118,-195,22,16,9],[0,-252,28,18,10]
  ])K.block(w,...P(x,z),sx,sz,h)
  for(const [x,z] of [[-78,120],[78,110],[-84,-30],[84,-30],[-64,-180],[64,-180]])K.watchtower(w,...P(x,z))

  // Seven weapons caches: 4 outer canyon outposts + 3 north stronghold outposts.
  const cacheSpecs=[
   ['Southwest Cache',-120,115,false],
   ['Southeast Cache',120,105,false],
   ['West Gorge Cache',-125,-38,false],
   ['East Ridge Cache',125,-42,false],
   ['North West Bunker',-98,-205,true],
   ['North East Bunker',98,-205,true],
   ['Citadel Main Armory',0,-232,true]
  ]
  for(const [name,x,z,north] of cacheSpecs){
   const d=K.depot(w,...P(x,z),{name})
   d.hp=220;d.maxHp=220;d.north=north
   S.caches.push(d)
   // Explosive barrels beside each depot for chain reactions.
   K.barrel(w,...P(x-9,z+6));K.barrel(w,...P(x+9,z+6));K.barrel(w,...P(x,z+10))
  }

  // Six anti-aircraft missile/flak turrets positioned across ridges & bunkers.
  const aaPos=[
   [-138,7.4,135],[138,7.4,125],
   [-148,8.4,-18],[148,8.4,-24],
   [-118,9.4,-195],[118,9.4,-195]
  ]
  for(let i=0;i<aaPos.length;i++){
   const [x,y,z]=aaPos[i]
   S.aa.push(K.turret(w,ox+x,y,oz+z,{name:'AA Battery '+(i+1),hp:140,range:175,aa:true,dmg:7}))
  }

  // Canyon ground garrison: monsters & armored patrols defending the caches.
  const rt=(...pts)=>pts.map(p=>P(...p))
  const M=(kind,x,z,o={})=>Monsters.monster(w,kind,...P(x,z),o)||K.soldier(w,...P(x,z),{...o,role:kind==='cyclops'||kind==='brute'?'heavy':'rifle'})
  M('demon',-104,118);M('lurker',-114,98)
  M('demon',104,108);M('gargoyle',116,88)
  M('cyclops',-110,-46);M('gargoyle',-100,-24)
  M('brute',110,-50);M('lurker',102,-28)
  M('cyclops',-84,-195);M('brute',84,-195);M('demon',-14,-218);M('demon',14,-218)

  K.apc(w,...P(-36,55),{route:rt([-36,55],[36,55],[36,-25],[-36,-25]),yaw:1.57})
  K.apc(w,...P(24,-155),{route:rt([24,-155],[-48,-155],[-48,-205],[48,-205]),yaw:-1.57})

  // Two allied fighter jets (Viper-1 & Viper-2) orbiting overhead.
  S.vipers=[
   K.allyJet(w,ox-140,56,oz-20,{name:'Viper-1',center:new V(ox,w.floor,oz-40),radius:155,alt:56,phase:0,hp:280}),
   K.allyJet(w,ox+140,64,oz-20,{name:'Viper-2',center:new V(ox,w.floor,oz-40),radius:170,alt:64,phase:Math.PI,hp:280})
  ]

  w.phase='Outer canyon raid'
  w.prompt=null
  return {pos:new V(ox,w.floor,oz+225),yaw:0}
 },

 onStart(w){
  w.prompt='Destroy the 4 outer weapons caches and AA batteries  /  Use flight [Space + Shift] to cross the canyon'
  w.s.promptT=7
  w.say('Operation Stolen Arsenal  /  Viper wing providing air cover',3.2)
 },

 update(w,dt){
  const S=w.s,pl=w.player
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  // Failure checks: both allied pilots down or 2+ convoys escaped.
  const vipersAlive=S.vipers.filter(v=>v.alive).length
  if(vipersAlive===0){w.fail('Both allied Viper fighter pilots were shot down.');return}
  if(S.escaped>=2){w.fail('Too many Syndicate weapons convoys escaped the canyon.');return}

  const cachesDown=S.caches.filter(c=>!c.alive).length
  const outerDown=S.caches.filter(c=>!c.north&&!c.alive).length
  const aaDown=S.aa.filter(t=>!t.alive).length
  w.progress('caches',cachesDown)
  w.progress('aa',aaDown)

  // Stage trigger A: after 2 caches fall, launch 3 weapons convoys racing north!
  if(cachesDown>=2&&!S.convoyLaunched){
   S.convoyLaunched=true
   w.reveal('convoys')
   w.phase='Convoy intercept'
   w.say('Warning! Three weapons convoys evacuating north along the canyon road!',3.6)
   w.prompt='Intercept the weapons trucks before they reach the North Tunnel!'
   S.promptT=6
   const [ox,oz]=[w.origin.x,w.origin.z]
   const P=(x,z)=>[ox+x,oz+z]
   const route=[P(0,110),P(0,0),P(0,-140),P(0,-295)]
   for(let i=0;i<3;i++){
    const tr=K.convoyTruck(w,...P((i-1)*10,165+i*28),{
     name:'Weapons convoy '+(i+1),route,speed:10.5+i*.8,hp:185,
     onEscape:()=>{
      S.escaped++
      w.say('A weapons convoy escaped through the North Tunnel! ('+S.escaped+' / 2)',3.0)
     }
    })
    S.convoys.push(tr)
   }
  }
  if(S.convoyLaunched){
   const resolved=S.convoys.filter(c=>!c.alive||c.escaped).length
   w.progress('convoys',resolved)
   if(resolved>=S.convoys.length&&S.escaped===0&&!w.obj('zero_escape').done)w.complete('zero_escape')
  }

  // Stage trigger B: after 3 caches fall, two Syndicate gunships hunt the Viper pilots!
  if(cachesDown>=3&&!S.gunshipsLaunched){
   S.gunshipsLaunched=true
   w.reveal('gunships')
   w.say('Syndicate Assault Gunships engaging Viper wing  /  Protect our pilots!',3.4)
   const [ox,oz]=[w.origin.x,w.origin.z]
   for(let i=0;i<2;i++){
    const g=K.gunship(w,ox+(i?-130:130),36,oz-170,{
     name:'Assault Gunship '+(i+1),hp:360,boss:false,
     center:new V(ox+(i?-70:70),w.floor,oz-50),radius:75,alt:36,
     targetFn:()=>S.vipers.find(v=>v.alive)||null
    })
    S.gunships.push(g)
   }
  }
  if(S.gunshipsLaunched){
   w.progress('gunships',S.gunships.filter(g=>!g.alive).length)
  }

  // Stage trigger C: once all 4 outer caches fall, highlight North Stronghold caches 5-7!
  if(outerDown>=4&&!S.northUnlocked){
   S.northUnlocked=true
   w.phase='North stronghold'
   w.say('Outer caches cleared  /  Assault the North Stronghold beyond the bridge!',3.2)
   w.checkpoint={pos:new V(w.origin.x,w.floor,w.origin.z-35),yaw:0}
  }

  // Stage trigger D: once all 7 caches are destroyed, Canyon Command Gunship descends!
  if(cachesDown>=7&&!S.bossOn){
   S.bossOn=true
   w.phase='Command gunship'
   w.reveal('commander')
   w.say('Redwater Command Gunship descending over the canyon bridge!',3.4)
   const [ox,oz]=[w.origin.x,w.origin.z]
   const boss=K.gunship(w,ox,44,oz-280,{
    name:'Ironclad Command Gunship',hp:1150,boss:true,
    center:new V(ox,w.floor,oz-90),radius:82,alt:34,
    targetFn:(world,g)=>g.phase===1&&world.player.distanceTo(g.pos)>145?S.vipers.find(v=>v.alive):null
   })
   boss.hint=world=>arsenal03.bossHint(world,boss)
   S.boss=boss;w.boss=boss
  }
  if(S.bossOn&&S.boss&&!S.boss.alive&&!w.obj('commander').done){
   w.complete('commander');w.boss=null
   w.say('Command Gunship down!',2.8)
  }

  // Award Viper bonus when all main objectives are finished with both pilots alive.
  if(arsenal03.isComplete(w)&&vipersAlive===2&&!w.obj('vipers').done){
   w.complete('vipers')
  }

  // ---- Priority waypoints (up to 8 on screen) -----------------------------------------
  for(const c of S.convoys)if(c.alive&&!c.escaped)w.mark(new V(c.pos.x,w.floor+5,c.pos.z),'CONVOY','main')
  for(const g of S.gunships)if(g.alive)w.mark(g.pos.clone().add(new V(0,3,0)),'GUNSHIP','main')
  if(S.boss?.alive)w.mark(S.boss.pos.clone().add(new V(0,4,0)),'COMMANDER','main')
  const visibleCaches=S.caches.filter(c=>c.alive&&(S.northUnlocked||!c.north)).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))
  for(const c of visibleCaches.slice(0,3))w.mark(new V(c.pos.x,w.floor+6,c.pos.z),'CACHE','main')
  const nearAA=S.aa.filter(t=>t.alive).sort((a,b)=>a.pos.distanceTo(pl)-b.pos.distanceTo(pl))[0]
  if(nearAA)w.mark(new V(nearAA.pos.x,nearAA.pos.y+4,nearAA.pos.z),'AA BATTERY','side')
 },

 isComplete:w=>w.obj('caches')?.done&&w.obj('aa')?.done&&w.obj('convoys')?.done&&w.obj('gunships')?.done&&w.obj('commander')?.done
}
