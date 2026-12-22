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

assert.equal(registry.length,1);assert.equal(m.active,false)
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
for(let t=0;t<130;t+=1/30){
 m.update(1/30,P2);seen.add(tank.act);phase.add(tank.phase)
 if(t>25&&!d1&&(d1=true))w.hurtUnit(tank,200,{point:new V(tank.pos.x-sin(tank.yaw)*4,tank.pos.y+2.4,tank.pos.z-cos(tank.yaw)*4)})
 if(t>45&&!d2&&(d2=true))w.hurtUnit(tank,200,{point:new V(tank.pos.x-sin(tank.yaw)*4,tank.pos.y+2.4,tank.pos.z-cos(tank.yaw)*4)})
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
