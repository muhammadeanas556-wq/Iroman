import * as T from 'three'
import assert from 'node:assert/strict'
import {makeMissions,registry} from '../src/missions37.js'
const V=T.Vector3
const log=[],hits=[]
const hooks={camera:new T.PerspectiveCamera(),notify:t=>log.push(t),fx:{flash(){},wave(){},hit(){}},sound:{combat(){},impact(){},click(){}},
 hurt:(n)=>{hits.push(n);return n},boom(){},kick(){},teleport(){},launch(){},exit(){}}
const scene=new T.Scene()
const m=makeMissions(scene,hooks),w=m.world
const run=(sec,pl,dt=1/30)=>{for(let t=0;t<sec;t+=dt)m.update(dt,pl)}
const finite=()=>{for(const u of w.units){assert.ok(Number.isFinite(u.pos.x+u.pos.y+u.pos.z),u.type+' position')}}

assert.equal(registry.length,13);assert.equal(m.active,false)
const spawn=m.start('escape')
assert.ok(spawn&&m.active&&m.fighting)
const pl=spawn.pos.clone()
// Intro first, then play. Enemies stay dormant during the intro.
run(1,pl);assert.equal(m.state,'intro')
run(7,pl);assert.equal(m.state,'active')
const st=()=>m.stats()
assert.equal(st().objectives.find(o=>o.id==='breakout').done,false)
assert.equal(st().objectives.find(o=>o.id==='soldiers').hidden,true)

// Collision: the workshop front wall stops the capsule sweep, ground supports it.
const fwd=new V(0,0,-1)
const wall=m.ray(new V(pl.x,pl.y+1,pl.z),fwd,40,.38,true)
assert.ok(wall&&Math.abs(wall.distance-(6.4-.38))<2.1,'front wall distance '+wall?.distance)
const down=m.ray(new V(pl.x,pl.y+3,pl.z),new V(0,-1,0),20,.38,true)
assert.ok(down&&down.normal.y>.9&&Math.abs(down.point.y-w.floor)<.5,'ground')
// Shots: aim ray reports the door as a unit; a pulse breaks it.
const door=w.units.find(u=>u.type==='door'&&u.name==='Steel door')
const aim=m.ray(new V(pl.x,pl.y+1.4,pl.z),new V(0,0,-1),30,0,false)
assert.equal(aim?.unit,door,'aim hits the door')
for(let i=0;i<8;i++)m.damage(aim.point,3.88,new V(0,0,-1),aim,false)
run(.2,pl)
assert.equal(door.alive,false,'door destroyed')
assert.ok(st().objectives.find(o=>o.id==='breakout').done)
assert.equal(st().objectives.find(o=>o.id==='soldiers').hidden,false)
{const r=m.ray(new V(pl.x,pl.y+1,pl.z),fwd,40,.38,true);assert.ok(!r||r.distance>20,'doorway is open')}

// Enemy AI: a patrol sights the player, engages and fires.
const sol=w.units.filter(u=>u.type==='soldier'&&u.garrison)
assert.equal(sol.length,10)
const yard=new V(w.origin.x+2,w.floor,w.origin.z+40)
const g=sol[0];g.pos.set(yard.x,yard.y,yard.z-20);g.state='idle';g.aggro=0;g.yaw=0;g.route=null
const before=hits.length
run(10,yard)
assert.equal(g.state,'engage','soldier engages')
assert.ok(hits.length>before,'soldier shots reach the player ('+hits.length+')')
finite()

// A barrel chain: put four soldiers beside a barrel cluster and shoot one barrel.
const bar=w.units.filter(u=>u.type==='barrel'&&Math.hypot(u.pos.x-w.origin.x,u.pos.z-w.origin.z+8)<8)
assert.ok(bar.length>=3)
const bunch=sol.filter(u=>u.role==='rifle').slice(1,5);bunch.forEach((u,i)=>{u.pos.set(bar[0].pos.x+i-1.5,w.floor,bar[0].pos.z+2);u.state='idle'})
m.damage(bar[0].pos,3.88,new V(0,0,1),{unit:bar[0]},false)
run(1.5,new V(w.origin.x,w.floor,w.origin.z+50))
assert.ok(bar.every(b=>!b.alive),'barrels chain')
assert.ok(w.stats.bestBlast>=3,'blast kills '+w.stats.bestBlast)
assert.ok(st().objectives.find(o=>o.id==='chain').done,'chain bonus')

// Clear the camp: remaining garrison, carriers, depots.
const P2=new V(w.origin.x,w.floor,w.origin.z+30)
for(const u of sol)if(u.alive)w.hurtUnit(u,999,{})
run(.5,P2);assert.equal(st().objectives.find(o=>o.id==='soldiers').done,true)
for(const a of w.units.filter(u=>u.type==='apc'))w.hurtUnit(a,9999,{})
run(.5,P2);assert.ok(st().objectives.find(o=>o.id==='vehicles').done)
const depots=w.units.filter(u=>u.type==='depot')
w.hurtUnit(depots[0],9999,{});run(2,P2)
assert.equal(w.units.filter(u=>u.type==='soldier'&&!u.garrison).length,3,'first reinforcement squad')
// Destroying the radio tower stops further reinforcements.
const tw=w.units.find(u=>u.type==='tower');w.hurtUnit(tw,9999,{});run(.3,P2)
assert.ok(st().objectives.find(o=>o.id==='tower').done)
w.hurtUnit(depots[1],9999,{});run(2,P2)
assert.equal(w.units.filter(u=>u.type==='soldier'&&!u.garrison).length,3,'no more backup after tower')
w.hurtUnit(depots[2],9999,{});run(2.5,P2)
assert.ok(st().objectives.find(o=>o.id==='depots').done)
for(const u of w.units)if(u.type==='soldier'&&u.alive)w.hurtUnit(u,999,{})

// Boss: gate breaks, tank enters, fires shells, phases, dies. Player stands still.
run(5,P2)
assert.ok(w.boss,'tank spawned');const tank=w.boss
assert.ok(st().objectives.find(o=>o.id==='tank').hidden===false)
finite()
const hp0=hits.length;let shells=0,seen=new Set(),phase=new Set()
const origFire=w.fireBolt;w.fireBolt=(...a)=>{if(a[2].shell)shells++;return origFire(...a)}
let d1=false,d2=false
for(let t=0;t<180&&!(shells>=2&&phase.has(2)&&seen.has('aim')&&seen.has('rev')&&seen.has('charge')&&seen.has('stun'));t+=1/30){
 m.update(1/30,P2);seen.add(tank.act);phase.add(tank.phase)
 if(t>10&&!d1&&(d1=true))w.hurtUnit(tank,220,{point:new V(tank.pos.x-sin(tank.yaw)*4,tank.pos.y+2.4,tank.pos.z-cos(tank.yaw)*4)})
 if(t>25&&!d2&&(d2=true))w.hurtUnit(tank,110,{point:new V(tank.pos.x-sin(tank.yaw)*4,tank.pos.y+2.4,tank.pos.z-cos(tank.yaw)*4)})
}
function sin(a){return Math.sin(a)}function cos(a){return Math.cos(a)}
console.log('tank acts',[...seen].join(','),'phases',[...phase].join(','),'shells',shells,'hits on player',hits.length-hp0)
assert.ok(shells>=2,'tank fires shells');assert.ok(phase.has(2),'phase 2');assert.ok(seen.has('aim')&&seen.has('rev')&&seen.has('charge')&&seen.has('stun'))
finite()
// Frontal armor is far harder than rear hits.
const t2=w.boss;if(t2?.alive){t2.hp=t2.maxHp*.8;const f=t2.hp;w.hurtUnit(t2,100,{point:new V(t2.pos.x+sin(t2.yaw)*4,t2.pos.y+1.5,t2.pos.z+cos(t2.yaw)*4)});const front=f-t2.hp;const r=t2.hp;w.hurtUnit(t2,100,{point:new V(t2.pos.x-sin(t2.yaw)*4,t2.pos.y+2.4,t2.pos.z-cos(t2.yaw)*4)});assert.ok(r-t2.hp>front*3,'rear weak point')}
w.hurtUnit(tank,9999,{});run(.5,P2)
assert.ok(st().objectives.find(o=>o.id==='tank').done)
assert.equal(m.state,'active','still need to escape')
// Escape completes the mission and unlocks nothing missing.
run(.2,new V(w.origin.x,w.floor,w.origin.z-125))
assert.equal(m.state,'complete');assert.ok(m.progress.best.escape)
assert.ok(log.some(t=>/Mission complete/i.test(t)))
// Restart rebuilds a fresh world.
const again=m.start('escape');assert.ok(again);assert.equal(w.units.filter(u=>u.type==='soldier'&&u.alive).length,10)
assert.equal(m.state,'intro');assert.equal(m.stats().kills,0)
// Failure state
w.fail('test');assert.equal(m.state,'failed')
m.clear();assert.equal(m.active,false)
console.log('PASS missions37 mission 1')

// ---- Mission 2: First Flight ----------------------------------------------------------
assert.ok(m.progress.unlocked>=2,'mission 2 unlocked after mission 1')
const sp2=m.start('first-flight',{quick:true})
assert.ok(sp2&&m.active&&m.id==='first-flight')
const p2=sp2.pos.clone()
run(3.2,p2);assert.equal(m.state,'active')
assert.equal(st().objectives.find(o=>o.id==='takeoff').done,false)
assert.equal(st().objectives.find(o=>o.id==='rings').hidden,true)
// Lift off and pass all 5 flight-test gates.
p2.y=w.floor+16;m.update(1/30,p2,{flying:true,boost:0,landed:false})
assert.equal(st().objectives.find(o=>o.id==='takeoff').done,true,'takeoff complete')
assert.equal(st().objectives.find(o=>o.id==='rings').hidden,false,'rings revealed')
for(const ring of w.s.rings){
 p2.copy(ring.pos);run(.1,p2)
}
assert.equal(st().objectives.find(o=>o.id==='rings').done,true,'all 5 rings cleared')
assert.equal(st().objectives.find(o=>o.id==='speed_trial').done,true,'speed trial bonus')
assert.equal(st().objectives.find(o=>o.id==='carriers').hidden,false,'raid triggered')
assert.equal(w.s.carriers.length,3)
finite()
// Destroy all 3 assaulting transports -> Valkyrie Gunship + Hunter Drones arrive.
for(const c of w.s.carriers)w.hurtUnit(c,9999,{})
run(.2,p2)
assert.equal(st().objectives.find(o=>o.id==='carriers').done,true)
assert.ok(w.boss&&w.boss.type==='gunship','valkyrie gunship spawned')
assert.equal(w.s.drones.length,3,'initial drone wave')
// Test weak-point damage (wing pod vs frontal armor) & Phase 2 drone wave.
const gs=w.boss
const hpBefore=gs.hp
w.hurtUnit(gs,100,{point:new V(gs.pos.x+Math.cos(gs.yaw)*4,gs.pos.y+1.5,gs.pos.z-Math.sin(gs.yaw)*4)})
const podDmg=hpBefore-gs.hp
assert.ok(podDmg>120,'wing pod weak point deals bonus damage ('+podDmg+')')
w.hurtUnit(gs,350,{point:gs.pos.clone()})
run(.2,p2)
assert.equal(gs.phase,2,'gunship enters phase 2')
assert.equal(w.s.drones.length,6,'phase 2 spawns second drone wave')
// Aim assist targets aerial drones & gunship.
const aimAir=m.target(gs.pos.clone().add(new V(0,0,25)),new V(0,0,-1),60,.5)
assert.ok(aimAir,'aim assist locks aerial gunship')
// Eliminate all 6 hunter drones and destroy the gunship.
for(const d of w.s.drones)w.hurtUnit(d,9999,{})
w.hurtUnit(gs,9999,{})
run(.2,p2)
assert.equal(m.state,'complete','mission 2 completes')
assert.ok(st().objectives.find(o=>o.id==='hq_intact').done,'hq intact bonus')
assert.ok(m.progress.unlocked>=3,'mission 3 unlocked after mission 2')
// Verify failure condition when HQ is destroyed.
m.start('first-flight',{quick:true});run(3.2,p2)
w.hurtUnit(w.s.hq,99999,{source:'enemy'});run(.1,p2)
assert.equal(m.state,'failed','hq destruction fails mission 2')
console.log('PASS missions37 mission 2')

// ---- Mission 3: Stolen Arsenal --------------------------------------------------------
const sp3=m.start('arsenal',{quick:true})
assert.ok(sp3&&m.active&&m.id==='arsenal')
const p3=sp3.pos.clone()
run(3.2,p3);assert.equal(m.state,'active')
assert.equal(w.s.caches.length,7,'seven weapons caches')
assert.equal(w.s.aa.length,6,'six AA batteries')
assert.equal(w.s.vipers.length,2,'two allied fighter pilots')
finite()
// Destroy 2 outer caches -> triggers 3 escaping weapons convoys.
w.hurtUnit(w.s.caches[0],9999,{});w.hurtUnit(w.s.caches[1],9999,{});run(.2,p3)
assert.equal(w.s.convoyLaunched,true,'convoys launched after 2 caches')
assert.equal(w.s.convoys.length,3)
assert.equal(st().objectives.find(o=>o.id==='convoys').hidden,false)
// Destroy 3rd cache -> triggers 2 Syndicate assault gunships.
w.hurtUnit(w.s.caches[2],9999,{});run(.2,p3)
assert.equal(w.s.gunshipsLaunched,true,'gunships launched after 3 caches')
assert.equal(w.s.gunships.length,2)
// Destroy 4th outer cache -> unlocks North Stronghold.
w.hurtUnit(w.s.caches[3],9999,{});run(.2,p3)
assert.equal(w.s.northUnlocked,true,'north stronghold unlocked')
// Intercept all 3 convoys (0 escaped bonus), clear AA, gunships, and north caches.
for(const tr of w.s.convoys)w.hurtUnit(tr,9999,{})
for(const t of w.s.aa)w.hurtUnit(t,9999,{})
for(const g of w.s.gunships)w.hurtUnit(g,9999,{})
for(let i=4;i<7;i++)w.hurtUnit(w.s.caches[i],9999,{})
run(.3,p3)
assert.equal(st().objectives.find(o=>o.id==='zero_escape').done,true,'zero escape bonus')
assert.ok(w.boss&&w.boss.type==='gunship','command gunship spawned after 7 caches')
// Defeat Command Gunship to complete Mission 3.
w.hurtUnit(w.boss,9999,{});run(.2,p3)
assert.equal(m.state,'complete','mission 3 completes')
assert.ok(st().objectives.find(o=>o.id==='vipers').done,'both allied pilots survived bonus')
// Verify failure condition when both allied pilots are lost.
m.start('arsenal',{quick:true});run(3.2,p3)
for(const v of w.s.vipers)w.hurtUnit(v,9999,{source:'enemy'})
run(.1,p3)
assert.equal(m.state,'failed','losing both allied pilots fails mission 3')
m.clear();assert.equal(m.active,false)
console.log('PASS missions37 mission 3')

// ---- Mission 4: Syndicate Factories ---------------------------------------------------
{
 const sp=m.start('factories',{quick:true});assert.ok(sp&&m.id==='factories')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 assert.equal(w.s.factories.length,4);assert.equal(w.s.civs.length,4)
 // Clear perimeter defenses first so clean_order bonus earns!
 for(const d of w.s.defenses)w.hurtUnit(d,9999,{})
 for(const f of w.s.factories)w.hurtUnit(f,9999,{})
 run(.3,p);assert.equal(w.s.raiderWave,true)
 for(const r of w.s.raiders)w.hurtUnit(r,9999,{})
 run(.2,p);assert.equal(m.state,'complete','mission 4 completes')
 assert.ok(st().objectives.find(o=>o.id==='clean_order').done,'clean order bonus')
 assert.ok(st().objectives.find(o=>o.id==='zero_civ').done,'zero civilian loss bonus')
 // Verify reckless factory bombing spawns retaliation drones
 m.start('factories',{quick:true});run(3.2,p)
 w.hurtUnit(w.s.factories[0],9999,{});run(.2,p)
 assert.equal(w.s.reckless,1,'reckless factory destruction triggers retaliation')
 console.log('PASS missions37 mission 4')
}

// ---- Mission 5: Fortress Compound -----------------------------------------------------
{
 const sp=m.start('compound',{quick:true});assert.ok(sp&&m.id==='compound')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 assert.equal(w.s.perimeter.length,10);assert.equal(w.s.silos.length,3)
 for(const d of w.s.perimeter)w.hurtUnit(d,9999,{})
 for(const s of w.s.silos)w.hurtUnit(s,9999,{})
 for(const b of w.s.suits)w.hurtUnit(b,9999,{})
 run(.2,p);assert.equal(w.s.reactorOpen,true,'reactor opens after silos')
 w.hurtUnit(w.s.reactor,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 5 completes')
 console.log('PASS missions37 mission 5')
}

// ---- Mission 6: Flying Fortress -------------------------------------------------------
{
 const sp=m.start('flying-fortress',{quick:true});assert.ok(sp&&m.id==='flying-fortress')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 const z0=w.s.fort.pos.z;run(1,p);assert.ok(w.s.fort.pos.z>z0,'fortress moves forward')
 for(const e of w.s.escorts)w.hurtUnit(e,9999,{})
 for(const wp of w.s.fort.weakPoints)w.hurtUnit(wp,9999,{})
 run(.2,p);assert.equal(st().objectives.find(o=>o.id==='weakpoints').done,true)
 w.hurtUnit(w.s.fort,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 6 completes')
 console.log('PASS missions37 mission 6')
}

// ---- Mission 7: Arctic Battle ---------------------------------------------------------
{
 const sp=m.start('arctic-battle',{quick:true});assert.ok(sp&&m.id==='arctic-battle')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 assert.equal(w.s.cannon.shielded,true)
 for(const a of w.s.aa)w.hurtUnit(a,9999,{})
 for(const r of w.s.reactors)w.hurtUnit(r,9999,{})
 run(.2,p);assert.equal(w.s.cannon.shielded,false,'cannon unshielded')
 w.hurtUnit(w.s.cannon,9999,{});run(.2,p)
 assert.ok(w.boss&&w.boss.name==='Cobalt Titan','cobalt titan spawns')
 w.hurtUnit(w.boss,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 7 completes')
 console.log('PASS missions37 mission 7')
}

// ---- Mission 8: Lost Destroyer --------------------------------------------------------
{
 const sp=m.start('lost-destroyer',{quick:true});assert.ok(sp&&m.id==='lost-destroyer')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 for(const j of w.s.jammers)w.hurtUnit(j,9999,{})
 for(const t of w.s.turrets)w.hurtUnit(t,9999,{})
 run(.2,p);assert.ok(w.boss&&w.boss.type==='submarine','leviathan submarine spawns')
 w.hurtUnit(w.boss,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 8 completes')
 console.log('PASS missions37 mission 8')
}

// ---- Mission 9: On Defense ------------------------------------------------------------
{
 const sp=m.start('on-defense',{quick:true});assert.ok(sp&&m.id==='on-defense')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 assert.equal(w.s.stations.length,4)
 for(const u of w.s.support)w.hurtUnit(u,9999,{})
 w.hurtUnit(w.boss,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 9 completes')
 assert.ok(st().objectives.find(o=>o.id==='grid_intact').done,'all 4 substations intact')
 console.log('PASS missions37 mission 9')
}

// ---- Mission 10: Reactor Siege --------------------------------------------------------
{
 const sp=m.start('reactor-siege',{quick:true});assert.ok(sp&&m.id==='reactor-siege')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 // Fly through a Tesla Shield Gate -> activates shieldT
 p.copy(w.s.gates[0].pos);run(.1,p)
 assert.ok(w.s.shieldT>10,'tesla shield activated')
 assert.ok(st().objectives.find(o=>o.id==='tesla_use').done)
 w.hurtUnit(w.s.lockPod,9999,{})
 for(const u of w.s.wave1)w.hurtUnit(u,9999,{})
 run(.2,p);assert.equal(w.s.wave2On,true)
 for(const u of w.s.wave2)w.hurtUnit(u,9999,{})
 run(.2,p);assert.equal(w.s.wave3On,true);assert.ok(w.boss)
 w.hurtUnit(w.boss,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 10 completes')
 console.log('PASS missions37 mission 10')
}

// ---- Mission 11: Island Attack --------------------------------------------------------
{
 const sp=m.start('island-attack',{quick:true});assert.ok(sp&&m.id==='island-attack')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 for(const c of w.s.couplings)w.hurtUnit(c,9999,{})
 for(const j of w.s.jets)w.hurtUnit(j,9999,{})
 run(.2,p);assert.equal(w.s.cannon.shielded,false);assert.ok(w.boss&&w.boss.name==='Commander Vane')
 // Test Commander Vane friendly-fire bonus on cannon
 w.hurtUnit(w.s.cannon,100,{source:'commander_beam'})
 assert.ok(st().objectives.find(o=>o.id==='bait_shot').done,'commander beam bait bonus')
 w.hurtUnit(w.s.cannon,9999,{});w.hurtUnit(w.boss,9999,{});run(.2,p)
 assert.equal(m.state,'complete','mission 11 completes')
 console.log('PASS missions37 mission 11')
}

// ---- Mission 12: Space Tether ---------------------------------------------------------
{
 const sp=m.start('space-tether',{quick:true});assert.ok(sp&&m.id==='space-tether')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 for(const c of w.s.collectors)w.hurtUnit(c,9999,{})
 run(.2,p);assert.equal(w.s.stage,2)
 for(const f of w.s.controls)w.hurtUnit(f,9999,{})
 run(.2,p);assert.equal(w.s.stage,3);assert.equal(w.s.spireTimerOn,true)
 for(const cp of w.s.couplings)w.hurtUnit(cp,9999,{})
 run(.2,p);assert.equal(m.state,'complete','mission 12 completes')
 console.log('PASS missions37 mission 12')
}

// ---- Mission 13: Victor Von Doom (200 HP, Dragon & Doombots) --------------------------
{
 const sp=m.start('showdown',{quick:true});assert.ok(sp&&m.id==='showdown')
 const p=sp.pos.clone();run(3.2,p);assert.equal(m.state,'active')
 const doom=w.boss
 assert.ok(doom&&doom.name==='VICTOR VON DOOM','victor von doom boss present')
 assert.equal(doom.maxHp,200,'victor von doom has exact 200 HP')
 assert.ok(w.s.dragon&&w.s.dragon.alive,'doomfire dragon present')
 assert.equal(w.s.vanguard.length,6,'6 vanguard doombots/drones present')
 // Verify mystic armor makes 200 HP genuinely tough & triggers Phase 2 & 3 summons!
 const hp0=doom.hp
 w.hurtUnit(doom,100,{})
 assert.ok(hp0-doom.hp<25,'mystic armor mitigates raw damage ('+(hp0-doom.hp)+')')
 // Push Doom to Phase 2 (<66% HP) -> raises Aura of Haazareth + summons reinforcements
 w.hurtUnit(doom,600,{});run(.2,p)
 assert.equal(doom.phase,2,'doom enters phase 2')
 assert.equal(doom.shieldOn,true,'aura of haazareth force field raised')
 assert.equal(w.s.summons.length,2,'phase 2 summons drones')
 // Shield mitigates damage heavily (0.03x)
 const shHp=doom.hp;w.hurtUnit(doom,100,{});assert.ok(shHp-doom.hp<5,'mystic force field absorbs strike')
 // Push Doom to Phase 3 (<34% HP) -> summons Phase 3 elite Doombots
 doom.shieldOn=false;w.hurtUnit(doom,600,{});run(.2,p)
 assert.equal(doom.phase,3,'doom enters phase 3')
 assert.equal(w.s.summons.length,4,'phase 3 summons elite doombots')
 // Exercise Doom AI & Dragon AI for several seconds
 run(8,p);finite()
 // Defeat vanguard, dragon, summons, and Victor Von Doom!
 for(const u of w.s.vanguard)w.hurtUnit(u,9999,{})
 for(const u of w.s.summons)w.hurtUnit(u,9999,{})
 w.hurtUnit(w.s.dragon,9999,{})
 doom.shieldOn=false;w.hurtUnit(doom,99999,{})
 run(.2,p)
 assert.equal(m.state,'complete','mission 13 completes')
 assert.ok(st().objectives.find(o=>o.id==='summons').done,'summons bonus')
 console.log('PASS missions37 mission 13 (Victor Von Doom 200 HP)')
}

// ---- Unlock All helper (used by secret cheat code) ------------------------------------
m.progress.unlocked=1
m.unlockAll()
assert.equal(m.progress.unlocked,13,'unlockAll unlocks all 13 missions')
m.clear();assert.equal(m.active,false)
console.log('PASS missions37 all 13 missions + unlockAll')
