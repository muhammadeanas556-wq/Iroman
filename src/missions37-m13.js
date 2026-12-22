import * as T from 'three'
import * as K from './missions37-kit.js'
import * as K2 from './missions37-kit2.js'
const V=T.Vector3

// Mission 13 / FINAL SHOWDOWN — VICTOR VON DOOM
// Dark volcanic obsidian citadel arena ringed by fire braziers, emerald rune circles,
// and tactical cover pillars. Confront Victor Von Doom (200 HP, high mystic titanium armor,
// Aura of Haazareth force field, Eldritch bolts & salvo, teleportation, electric shock nova,
// levitation, and charged Fusion Beam) backed by the fire-breathing Doomfire Dragon and
// waves of Latverian Doombots & Hunter Drones!
export const doom13={
 id:'showdown',
 title:'Victor Von Doom',
 location:'Latverian Obsidian Citadel  /  Final Showdown',
 introSeconds:6.4,
 origin:[12600,0,12600],
 briefing:'Victor Von Doom awaits atop his Obsidian Citadel, flanked by the fire-breathing Doomfire Dragon and his Doombot drone legion. Use the citadel pillars as cover against his charged Fusion Beam, break through his Mystic Force Field, and end his reign.',
 outro:'Victor Von Doom has fallen and the Obsidian Citadel lies in ruins. Campaign complete — you are MR NOBODY.',
 objectives:[
  {id:'drones',kind:'main',text:'Destroy Doom\'s vanguard Doombots & drones',max:6},
  {id:'dragon',kind:'main',text:'Slay the fire-breathing Doomfire Dragon'},
  {id:'doom',kind:'main',text:'Defeat Victor Von Doom (200 HP)'},
  {id:'summons',kind:'side',text:'Destroy Doom\'s Phase 2 & 3 reinforcement drones',max:4,hidden:true},
  {id:'survivor',kind:'side',text:'Defeat Victor Von Doom with under 200 damage taken'}
 ],
 statRows:w=>[
  ['Boss defeated','Victor Von Doom (200 HP)'],
  ['Dragon slain',!w.s.dragon.alive?'Yes':'No'],
  ['Doombots destroyed',String(w.s.vanguard.filter(d=>!d.alive).length+w.s.summons.filter(d=>!d.alive).length)]
 ],
 bossHint:(w,b)=>{
  if(b.act==='beam_charge'||b.act==='beam_fire')return 'FUSION BEAM LOCKING  /  Take cover behind obsidian pillars!'
  if(b.shieldOn)return 'AURA OF HAAZARETH ACTIVE  /  Mystic shield absorbs strikes!'
  if(b.act==='shock_nova')return 'ARC LIGHTNING NOVA  /  Boost clear immediately!'
  if(b.stunT>0)return 'DOOM STAGGERED  /  Mystic armor exposed — unleash everything!'
  return `Phase ${b.phase}  /  Watch for Teleport, Eldritch Salvo & Doomfire Dragon!`
 },

 build(w){
  const [ox,oz]=[w.origin.x,w.origin.z]
  const P=(x,z)=>[ox+x,oz+z]
  const center=new V(ox,w.floor,oz)
  const S={doom:null,dragon:null,vanguard:[],summons:[],promptT:0}
  w.s=S
  w.bounds={x0:ox-140,x1:ox+140,z0:oz-140,z1:oz+140}

  // Dark obsidian citadel floor with glowing emerald & molten lava arcane rings!
  K2.citadelGround(w,340,340,ox,oz)

  // Fortress outer obsidian battlements framing the showdown arena
  const obsMat=K.mat('obsidianWall',0x181b22,.48,.68)
  const trimMat=K.mat('doomTrim',0x144528,.35,.72,{emissive:0x1dff6c,emissiveIntensity:.35})
  K.wall(w,...P(-115,-115),...P(115,-115),{h:16,th:4,m:obsMat})
  K.wall(w,...P(-115,115),...P(115,115),{h:14,th:4,m:obsMat})
  K.wall(w,...P(-115,-115),...P(-115,115),{h:16,th:4,m:obsMat})
  K.wall(w,...P(115,-115),...P(115,115),{h:16,th:4,m:obsMat})

  // Six tactical obsidian cover monoliths around the arena (block Doom's Fusion Beam!)
  for(let i=0;i<6;i++){
   const a=i*(Math.PI/3)+Math.PI/6
   const px=Math.cos(a)*46,pz=Math.sin(a)*46
   K.block(w,...P(px,pz),8,8,16,{m:obsMat,roof:trimMat})
  }
  // Throne dais at the north edge + dramatic industrial Gothic spires
  K.block(w,...P(0,-82),28,16,8,{m:obsMat,roof:trimMat})
  for(const [x,z,h] of [[-86,-86,42],[86,-86,42],[-86,86,34],[86,86,34]]){
   K.block(w,...P(x,z),14,14,h,{m:obsMat,roof:trimMat})
  }

  // Eight blazing volcanic fire braziers ringing the arena for dramatic fiery atmosphere!
  for(let i=0;i<8;i++){
   const a=i*(Math.PI/4)
   const bx=ox+Math.cos(a)*68,bz=oz+Math.sin(a)*68
   K.block(w,bx,bz,3.2,3.2,3.4,{m:obsMat,roof:K.palette.hot()})
   K.blaze(w,new V(bx,w.floor+3.6,bz),{size:1.5})
  }
  // Twin braziers flanking Doom's throne dais
  K.blaze(w,new V(ox-18,w.floor+1.2,oz-76),{size:1.8})
  K.blaze(w,new V(ox+18,w.floor+1.2,oz-76),{size:1.8})

  // Fire-breathing Doomfire Dragon soaring overhead from the very start!
  S.dragon=K2.dragon(w,ox+48,26,oz-36,{name:'Doomfire Dragon',hp:460,center,radius:62,alt:25})

  // Vanguard Doombots & Hunter Drones (4 drones + 2 Latverian Battlesuit Doombots)
  for(let i=0;i<4;i++){
   const a=i*(Math.PI/2)+.78
   S.vanguard.push(K.drone(w,ox+Math.cos(a)*58,18+(i%2)*6,oz+Math.sin(a)*58,{name:'Doombot Drone '+(i+1),hp:105,speed:20}))
  }
  S.vanguard.push(
   K2.battlesuit(w,ox-36,14,oz-42,{name:'Latverian Doombot 1',hp:195,speed:21,color:0x1b4d32}),
   K2.battlesuit(w,ox+36,14,oz-42,{name:'Latverian Doombot 2',hp:195,speed:21,color:0x1b4d32})
  )

  // FINAL BOSS: VICTOR VON DOOM (exact 200 HP, doom.glb 3D model, all iconic powers!)
  const doom=K2.victorVonDoom(w,ox,oz-38,{
   center,
   onSummon:(phase)=>{
    w.reveal('summons')
    const count=2
    for(let i=0;i<count;i++){
     const side=i?-32:32
     const unit=phase===3
      ?K2.battlesuit(w,ox+side,20,oz-25,{name:'Elite Doombot P3-'+(i+1),hp:210,speed:23,color:0x165e36})
      :K.drone(w,ox+side,22,oz-25,{name:'Doom Summon Drone '+(i+1),hp:115,speed:22})
     S.summons.push(unit)
    }
   }
  })
  doom.hint=world=>doom13.bossHint(world,doom)
  S.doom=doom;w.boss=doom

  w.phase='Final Showdown  /  Victor Von Doom'
  return {pos:new V(ox,w.floor,oz+72),yaw:0}
 },

 onStart(w){
  w.prompt='VICTOR VON DOOM (200 HP)  /  Use obsidian pillars as cover against his Fusion Beam & watch the Dragon!'
  w.s.promptT=7.5
  w.say('VICTOR VON DOOM: "Kneel before Doom!"',3.6)
 },

 update(w,dt){
  const S=w.s
  if(S.promptT>0){S.promptT-=dt;if(S.promptT<=0)w.prompt=null}

  const vanDown=S.vanguard.filter(u=>!u.alive).length
  w.progress('drones',vanDown)

  if(!S.dragon.alive&&!w.obj('dragon').done){
   w.complete('dragon')
  }
  if(S.summons.length){
   w.progress('summons',S.summons.filter(u=>!u.alive).length)
  }
  if(!S.doom.alive&&!w.obj('doom').done){
   w.complete('doom');w.boss=null
   w.say('VICTOR VON DOOM DEFEATED!',3.6)
  }

  if(doom13.isComplete(w)&&w.stats.damage<200&&!w.obj('survivor').done){
   w.complete('survivor')
  }

  // Waypoints
  if(S.doom.alive)w.mark(S.doom.pos.clone().add(new V(0,4.2,0)),'VICTOR VON DOOM','main')
  if(S.dragon.alive)w.mark(S.dragon.pos.clone().add(new V(0,4,0)),'DRAGON','main')
  for(const u of [...S.vanguard,...S.summons].filter(e=>e.alive).slice(0,3))w.mark(u.pos.clone().add(new V(0,2.8,0)),'DOOMBOT','side')
 },

 isComplete:w=>w.obj('drones')?.done&&w.obj('dragon')?.done&&w.obj('doom')?.done
}
