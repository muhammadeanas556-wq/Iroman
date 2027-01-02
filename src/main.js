import {CEILING} from './altitude36.js'
import {touch33} from './touch33.js'
import {carrier33} from './carrier33.js'
import {deck33} from './deck33.js'
import {invasion33} from './invasion33.js'
import {makeMissions} from './missions37.js'
import {createAvengerSelect} from './age-of-ultron/select-ui.js'
import {createAvengerController} from './age-of-ultron/hero-powers.js'
import {createFreeFlightDistricts,generateDistrictLots} from './freeflight-districts.js'
import {createMission13Hud} from './age-of-ultron/hud.js'
import {getAvengerById} from './age-of-ultron/roster.js'
import {loadAvengerAssets} from './age-of-ultron/assets.js'
import {createWorldInteriors} from './interiors/world-interiors.js'
import {gamepad32} from './gamepad32.js'
import {makeOptions,readOptions} from './settings32.js'
import {getPresetBudget} from './device-tier.js'
import {createAdaptiveGraphics,probeGpuCapabilities} from './adaptive-graphics.js'
import {arcs} from './arc31.js'
import {works} from './hydro30.js'
import {mountExpand,mountView} from './sl/controls.js'
import {makeManual} from './manual.js'
import * as T from 'three'
import {createHero} from './hero.js'
import {runway as deck,runwayIntact} from './runway.js'
import {createBuildings} from './buildings.js'
import {harbor} from './harbor.js'
import {createCity} from './city.js'
import {makeView} from './view.js'
import {makeCourse} from './course.js'
import {effects} from './effects.js'
import {equipment} from './modules22.js'
import {audio} from './sound.js'
import {terrain} from './terrain.js'
import {makePier} from './pier25.js'
import {makeRain} from './street.js'
import {aftermath} from './aftermath.js'

import {createStats} from './stats.js'
import {flightMoves} from './stunts.js'
import {maneuvers} from './aero.js'
import {assemblyDuration,latches} from './assembly.js'
import {prepare19} from './assets19.js'
import {prepareMark85, HULKBUSTER_SUIT, MARK1_SUIT, WARMACHINE_SUIT, MARK50_SUIT, MARK50_NANO_SUIT, STORMBREAKER_SUIT} from './mark85.js'
import {createTonyArmorSystem, loadSavedSuitSlot, saveSelectedSuitSlot} from './tony-armor.js'
import {createHelicarrierDefense} from './helicarrier-defense.js'
import {preloadM15Assets, M15_CORE_KEYS, setMission15Renderer} from './mission15/assets15.js'
import {createArmanCombat} from './arman-combat.js'
import {createStormbreaker} from './stormbreaker.js'
import {createMark50Nano} from './mark50-nano.js'
import {createIronManCharge} from './ironman-charge.js'
import {createTargetLock} from './target-lock.js'
import {createMinimap} from './minimap.js'
import {createUnderwaterWorld} from './underwater.js'
import {createLaunchBay} from './launch-bay.js'
import {createFallingGrab} from './falling-grab.js'
import {createCustomizationSystem} from './customization.js'
import {hangar} from './hangar.js'
import {createCrowd} from './pedestrians.js'
const V=T.Vector3,clamp=T.MathUtils.clamp,by=id=>document.getElementById(id)
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-dt*k))
const up=new V(0,1,0),down=new V(0,-1,0)
const canvas=by('game')
import {suits,roster,PLAYABLE} from './suits.js'
import {pilotActions} from './pilot-actions.js'
import {initOfflinePwa} from './offline-pwa.js'
async function launch(){
 const bootBox=by('bootStatus'),bootLabel=by('bootLabel'),bootFill=by('bootFill'),bootRetry=by('bootRetry')
 function bootStep(pct,msg){
   if(bootLabel)bootLabel.textContent=`${msg} ${pct}%`
   if(bootFill)bootFill.style.width=`${pct}%`
   const st=by('start')?.querySelector('span')
   if(st&&by('start')?.disabled)st.textContent=`Loading ${pct}%`
 }
 if(bootRetry)bootRetry.onclick=()=>location.reload()
 try{
 bootStep(12,'Initializing WebGL & sky...')
 const offlinePwa=initOfflinePwa()
 const model=readOptions()
 const withBootTimeout=(p,ms,fb=null)=>Promise.race([Promise.resolve(p).catch(()=>fb),new Promise(r=>setTimeout(()=>r(fb),ms))])
 const [view]=await Promise.all([makeView(canvas,model.video),prepare19(),withBootTimeout(prepareMark85(()=>import('./mark85-url.js').then(m=>m.default)),6000,null)])
 if(!view)throw new Error('3D renderer failed to initialize')
 bootStep(46,'Building city & terrain...')
 const {scene,camera}=view
 const city=createCity(scene),districtLots=generateDistrictLots(city.lots.length+1),blocks=createBuildings(scene,[...city.lots,...districtLots]),hero=createHero(scene)
 view.weather.city(city,blocks)
 const port=harbor(scene)
 const works30=works(scene)
 const land=terrain(scene,city)
 const underwaterWorld=createUnderwaterWorld(scene)
 const launchBay=createLaunchBay(scene,hero)
 scene.userData.ground=land.ground
 scene.userData.walks=city.walks
 bootStep(72,'Preparing Iron Man & Hangar...')
 // Build the ride meshes while road textures decode. Crossing the northern
 // district boundary during boost should only switch visibility.
 const rain=makeRain(scene,city)
 const pier=makePier(scene)
 view.primePark(pier)
 scene.userData.rain=await withBootTimeout(rain,4000,null)
 pier.paint(city)
 bootStep(88,'Finalizing audio & showcase...')
 const fx=effects(scene,hero),sound=audio(),course=makeCourse(scene)
 sound.prepare()
 // Start the audio graph on a real gesture while the button is still down.
 // Direct keyboard/gamepad actions retain the normal init path.
 by('menu').addEventListener('pointerdown',()=>sound.init(),{once:true,passive:true})
 const debris=aftermath(scene,land,blocks,sound,city)
 const districts=createFreeFlightDistricts(scene,{fx,sound,debris})
 const crowd=createCrowd(scene,city),aero=maneuvers(scene,sound),bay=hangar(scene,hero,roster)
 function alarm(p,r){pier.alarm(p,r);return crowd.alarm(p,r)}
 scene.userData.alarm=alarm
 let lighting=null
 function setLighting(value){
   lighting=value
   const sunset=lighting??launchAssist
   view.sunset(sunset)
   const label=lighting==null?'Auto':sunset?'Sunset':'Day'
   by('lightMode').querySelector('span').textContent=label
   by('lightMode').setAttribute('aria-label','City light · '+label)
   by('lightMode').title='City light [N] · '+label+' · Auto selects sunset at the launch deck'
   by('lightMode').classList.toggle('evening',!!lighting)
   if(mode==='play')notify(sunset?'Sunset':'Daylight',1.14)
   if(mode==='pause')view.render(time,pos,0,0,vel)
 }
 let suitTime=-1,latchIndex=0
 function suitUp(){
   if(mode!=='home'||bay.isOverview)return
   sound.init()
   suitTime=0;latchIndex=0
 }
 function lockSuit(){
   suitTime=-1;hero.assembly.close()
 }
 let zoom=0,zoomTarget=0,displayYaw=2.76,grab=null,poseFlash=0
 const stepping=DEBUG&&location.hash==='#capture'
 const keys=new Set(),pressed=(...k)=>k.some(c=>keys.has(c))
 const home=new V(0,78,324),pos=home.clone(),vel=new V()
 let mode='home',time=0,suit=0,yaw=0,pitch=-.066,turn=0,bank=0,flying=true,landed=false
 let lmb=false,rmb=false,boost=0,aim=0,fire=0,shotDelay=0,hand=0,shockCD=0,power=1,lockedOut=false
 let shake=0,glare=0,notice=0,hints=0,kit=suits[0],ramDelay=0,hitCount=0
 let since=0,frameCount=0,scale=1,shakeTime=0,lastfps=60
 let wingCarry=false
 let deckLoad=0,launchAssist=false,tracking=0,opening=0,launchChase=0,launchAge=5
 const launchTip='Hold W + Shift   /   Lean and launch',jumpTip='Take off with Space, then tap U'
 const padLaunch='Left stick ↑ + RB   /   Lean and launch',psLaunch=padLaunch.replace('RB','R1')
 const padJump='Take off with A, then LB + LT',psJump='Take off with ✕, then L1 + L2'
 let touch,carrier,deckFight,helicarrierDefense,tonyArmor,invasion,missions,stormbreaker,mark50Nano,ironmanCharge,targetLock,interiors,encounterVisible=false
 const hintFor=(keys,ps,xbox)=>touch?.enabled?(keys===launchTip?'Push the stick fully forward to launch':'Tap Lift, then Moves'): document.body.dataset.input==='gamepad'?document.body.dataset.pad==='ps'?ps:xbox:keys
 let practiceStart=false,padOpen=true,nextPadCheck=0
 let brace=0,braceTimer=0,preload=0,lastGust=-20
 let winding=false,queuedShot=false,orbit=0,orbitHold=0,ramTargetCD=0
 let hoverView=0,camDist=5.3,offset=.8,wasBoost=false,diving=false
 let glideAge=2,glidePose=0,glideSide=1,glidePrep=0,rollPulse=false,scuff=0,rollView=0
 let landing=0,braking=0,lastSpeed=0,strafe=0,kneel=0,dropView=2,impactAge=2,flare=0,plantView=0
 let rupture=null,ruptureCD=0,stutter=0,sprint=0,gripTravel=0,underwater=false,wasUnderwater=false
 const heading=new V(),lateral=new V()
 const gear=equipment({scene,hero,pos,vel,eye,camera,trace,heading,notify,fx,sound,
   recharge:inc=>{power=Math.min(1,power+inc)}})
 const customization=createCustomizationSystem({
  roster,
  getSuitSlot:()=>suit,
  onSelectSuit:s=>{const idx=PLAYABLE.indexOf(s);if(idx>=0)setSuit(idx,true)},
  onInspectTransform:(yawOff,zMul)=>{turn+=yawOff*0.25;if(hero?.root)hero.root.rotation.y=yawOff;camDist=5.3/Math.max(0.7,zMul)},
  sound,
  notify
})
if(by('customizeBtn'))by('customizeBtn').onclick=()=>{customization.toggle();sound.click()}
const fallingGrab=createFallingGrab({scene,pos,vel,eye,heading,blocks,carrier:()=>carrier,city,notify,sound,fx,ensureFly:()=>{if(!flying){flying=true;landed=launchAssist=false;preload=0;pos.y+=.15}}})
 const externalFight=()=>!!(deckFight?.active||invasion?.active&&!invasion.won||missions?.fighting)
 const actions=pilotActions({externalFight,externalRay:(...args)=>deckFight?.ray(...args)??missions?.ray(...args),
  externalTarget:(...args)=>invasion?.target(...args)??missions?.target(...args),scene,camera,fx,land,trace,sound,notify,alarm:scene.userData.alarm,interceptHit:gear.intercept,
  city,hero,pos,vel,heading,lateral,eye,pressed,breakAt,debris,
  rebound:()=>flying&&!diving&&aero.spring(pos,vel,direction(yaw,0),true),
   kick:(amount,light,hold=0)=>{shake=Math.max(shake,amount);glare=Math.max(glare,light);stutter=Math.max(stutter,hold)},
  knocked:()=>{
    by('retry').firstElementChild.textContent=missions?.active?'Retry mission':invasion.active?'Retry invasion':actions.incidents.active?'Retry patrol':'Retry encounter'
    document.body.classList.add('knocked');gear.clear();clearKeys()
    flying=false;landed=true;diving=false;vel.setScalar(0)
    if(document.pointerLockElement===canvas)document.exitPointerLock()
  }})
 const stats=createStats({pos,vel,city,actions,blocks,enabled:!stepping,click:()=>sound.click()})
 const acro=flightMoves(sound)
 let boostLift=0,flightAngle=0,roofTone=0,tonyWallBump=0
 function overview(on){
   if(mode!=='home')return
   if(on)lockSuit()
   if(on&&zoomTarget)inspect()
   if(!on){
     bay.restoreEquippedPod?.()
     camera.clearViewOffset()
     hero.setSuit(suit)
   }
   document.body.classList.toggle('overview',on);bay.overview(on)
   gallery.setView(on?'list':'grid')
   by('gallery').title=on?'Back to menu [G]':'Hangar [G]'
   document.querySelector('.picker').setAttribute('aria-label',on?'Select armor':'Equipped armor')
   // G can follow a pause-menu click before the browser blurs its hidden
   // button. Keep Enter on the visible hangar controls in that same frame.
   if(on)by('gallery').focus({preventScroll:true})
   else if(document.activeElement?.matches('#next,#prev,#gallery'))document.activeElement.blur()
 }
 const shade=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{driveLight:{value:new T.Color()},ports:{value:new T.Vector4()}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 v;

     uniform vec3 driveLight;
     uniform vec4 ports;
     float pool(vec2 p){
       float a=dot(p,p);
       return exp(-34.*a)+.62*exp(-154.*a);
     }
     void main(){
       vec2 p=v-.5;
       float rim=1.-smoothstep(.14,.5,length(p));
       float beam=pool(p-ports.xy)+pool(p-ports.zw);
       vec3 wash=driveLight*beam;
       float light=clamp(dot(wash,vec3(.3,.55,.15)),0.,1.);
       gl_FragColor=vec4(vec3(.005,.01,.025)+wash,rim*light*.72);
     }`
 }))
 scene.add(shade);shade.rotation.x=-Math.PI*.5
 function contact(){
   const hit=trace(pos.clone().addScaledVector(up,.17),down,7.1,0,true)
   shade.visible=!!hit
   if(!hit)return
   shade.position.copy(hit.point).addScaledVector(hit.normal,.032)
   const d=Math.max(0,hit.distance-.17)
   // Project both ports onto the already traced contact surface. This
   // reacts to the actual boot spacing under preload and near the street.
   const fade=1-T.MathUtils.smoothstep(d,.32,4.6)
   const start=opening>0?T.MathUtils.smoothstep(opening,.72,.95):0
   const power=fade*(flying?.56+1.24*start:Math.min(.95,preload*8+.082*tracking*sprint*T.MathUtils.smoothstep(deck.spawnZ-pos.z,12,23)))
   const glow=shade.material.uniforms.driveLight.value,ports=shade.material.uniforms.ports.value
   shade.scale.set(1.37+d*.51+power*.77,1.14+d*.49+power*.86,1)
   shade.quaternion.setFromUnitVectors(new V(0,0,1),hit.normal)
   glow.setRGB(0,0,0)
   if(power>.001){
     glow.setHex(suit===0&&flying&&boost<.4&&opening<.8?0xffab45:kit.color)
     if(!suit)glow.lerp(new T.Color(0x20edff),Math.max(start,Math.min(1,preload*9)))
     glow.multiplyScalar(power)
     shade.updateWorldMatrix(true,false)
     for(let i=0;i<2;i++){
       const point=shade.worldToLocal(hero.feet[i].getWorldPosition(new V()))
       ports.setComponent(i*2,point.x);ports.setComponent(i*2+1,point.y)
     }
   }
   shade.visible=power>.001
 }
 const direction=(a,b)=>new V(-Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b))
 function eye(){return pos.clone().addScaledVector(up,1.03)}
 function notify(text,seconds=2){by('status').textContent=text;notice=seconds}
 function setSuit(n,init=false){
   if(mode!=='home')return
   lockSuit()
   if(!init){sound.init();sound.click();poseFlash=1}
   const at=((n%PLAYABLE.length)+PLAYABLE.length)%PLAYABLE.length;suit=PLAYABLE[at];kit=suits[suit]
   if(!init)saveSelectedSuitSlot(suit)
   tonyArmor?.setSelectedSuit?.(suit)
   hero.setSuit(suit);bay.select(at);fx.tint(suit?kit.color:null,kit);sound.suit(suit)
   if(by('boostStat')){
     by('boostStat').textContent=Math.round(kit.boost*3.6)
     by('forceStat').textContent=kit.damage.toFixed(2)
     by('timeStat').textContent=(1/kit.charge).toFixed(1)
   }
   by('suitName').textContent=by('suitHud').textContent=kit.title.toUpperCase()
   by('suitLabel').textContent=String(PLAYABLE.indexOf(suit)+1).padStart(2,'0')+' / '+PLAYABLE.length
   by('spec').textContent=kit.spec
   const detail=by('driveInfo')
   if(detail){
     detail.hidden=!kit.tip
     detail.querySelector('dt').textContent=kit.spec
     detail.querySelector('dd').textContent=kit.tip||''
   }
   stormbreaker?.reset?.()
   syncStormUI()
 }
 function syncStormUI(){
   const on=suit===STORMBREAKER_SUIT
   for(const id of ['stormSkill','thunderSkill','touchStorm','touchThunder']){
     const el=by(id)
     if(el)el.hidden=!on
   }
 }
 function trace(o,d,max,r=0,terrain=false,body=false,skipInvasion=false){
   const skipTower=body&&interiors?.bypassBuildingCollision?.(o)
   let hit=skipTower?null:blocks.ray(o,d,max,r)
   hit=works30.ray(o,d,hit?.distance??max,r)??hit
   const road=city.ray?.(o,d,hit?.distance??max,r,body)
   if(road&&(!hit||road.distance<hit.distance))hit=road
   const vessel=port.ray(o,d,hit?.distance??max,r)
   if(vessel&&(!hit||vessel.distance<hit.distance))hit=vessel
   const ride=pier.ray(o,d,hit?.distance??max,r)
   if(ride&&(!hit||ride.distance<hit.distance))hit=ride
   const distHit=districts.ray(o,d,hit?.distance??max,r)
   if(distHit&&(!hit||distHit.distance<hit.distance))hit=distHit
   const span=hit?.distance??max
   if(carrier&&o.y+r+span*Math.max(0,d.y)>=carrier.root.position.y-165)
     hit=carrier.ray(o,d,span,r)??hit
   hit=carrier?.rubbleRay?.(o,d,hit?.distance??max,r)??hit
   if(!skipInvasion&&invasion?.active)hit=invasion.ray(o,d,hit?.distance??max,r,body)??hit
   if(missions?.active)hit=missions.ray(o,d,hit?.distance??max,r,body)??hit
   if(terrain&&d.y<-.0001){
     const end=Math.min(hit?.distance??max,(-10.2+r-o.y)/d.y+.01)
     let start=Math.max(0,(r-o.y)/d.y)
     if(start<=end){
       const floorAt=t=>land.ground(o.x+d.x*t,o.z+d.z*t)
       let at=start
       while(at<end&&o.y+d.y*at>floorAt(at)+r+.0001)at=Math.min(end,at+.45)
       if(o.y+d.y*at<=floorAt(at)+r+.0001){
         let lo=Math.max(start,at-.45)
         for(let i=0;i<9;i++){const b=(lo+at)*.5;if(o.y+d.y*b>floorAt(b)+r)lo=b;else at=b}
         hit={distance:at,point:o.clone().addScaledVector(d,at),normal:up.clone(),ground:true}
       }
     }
   }
   return hit
 }
 const projectiles=arcs(scene,actions.aimTrace,(hit,axis,scale)=>{
   const target=hit.point,n=hit.normal??up
   fx.wave(target,7);fx.hit(target,n,1.3);fx.flash(target,0xffac41,1.6,.105)
   actions.incidents.area(target,6,54*scale,axis,'pulse')
   if(breakAt(target,8.75*scale,axis))debris.hit(target,n,1.1)
   sound.impact(false,'salvo')
   shake=Math.max(shake,.062*Math.min(1,45/Math.max(1,pos.distanceTo(target))))
 })
 targetLock=createTargetLock({getMissions:()=>missions,incidents:actions.incidents,getDeckFight:()=>deckFight,getInvasion:()=>invasion,notify})
 const armanCombat=createArmanCombat({
   actions,fx,sound,notify,kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},debris,
   getMissions:()=>missions,getHeroPos:()=>pos,getHeroVel:()=>vel,
   getYaw:()=>yaw,setYaw:v=>{yaw=v},
   isFlying:()=>flying,setFlying:v=>{flying=v},isLanded:()=>landed,
   isTonyHuman:()=>isTonyHuman(),getKitDamage:()=>kit?.damage??1
 })
 const mmEnemies=[]
 const minimap=createMinimap({
   ground:(x,z)=>land.ground(x,z),
   getEnemies:()=>{
     mmEnemies.length=0
     if(missions?.active&&missions.world){
       const mw=missions.world
       if(mw.marks){
         for(const mk of mw.marks){
           if(mk?.pos)mmEnemies.push({pos:mk.pos,icon:mk.kind==='primary'?'primary':(mk.kind==='side'?'side':'main'),name:mk.label||'OBJECTIVE'})
         }
       }
       if(mw.units){
         for(const u of mw.units){
           if(!u||u.team==='ally'||!u.pos)continue
           const isServer=u.type==='server'||u.type==='jammer'||u.type==='silo'||u.type==='reactor'
           const isFactory=u.type==='factory'||u.type==='depot'
           const isRobot=!!(u.robotKind||u.type==='turret'||u.type==='apc'||u.type==='tank'||(u.type==='soldier'&&u.model?.realGlb&&!u.K))
           const isGiant=!!(u.giant||u.boss||u.spec?.boss)
           const isFlying=!!(u.flying||u.spec?.flying||u.type==='dragon'||u.type==='drone'||u.type==='jet'||u.type==='gunship')
           const icon=isServer?'server':isFactory?'factory':isGiant?'boss':isFlying?'flying':isRobot?'robot':'monster'
           if(!u.alive){
             if(isServer||isFactory)mmEnemies.push({pos:u.pos,icon,done:true,name:u.name||icon})
             continue
           }
           mmEnemies.push({pos:u.pos,giant:isGiant,flying:isFlying,icon,name:u.name||icon.toUpperCase()})
         }
       }
     }
     if(actions?.incidents?.active&&actions.incidents.living){
       for(const e of actions.incidents.living()){
         if(e?.pos)mmEnemies.push({pos:e.pos,giant:false,flying:!!e.flying,icon:e.flying?'flying':'robot',name:'HOSTILE'})
       }
     }
     return mmEnemies
   }
 })
 stormbreaker=createStormbreaker(scene,{hero,fx,sound,aimTrace:actions.aimTrace,breakAt,debris,incidents:actions.incidents,
   getMissions:()=>missions,getDeckFight:()=>deckFight,getInvasion:()=>invasion,
   getPilotPos:()=>pos,getPilotVel:()=>vel,getPilotForward:()=>direction(yaw,0),getCameraPos:()=>camera.position,
   setPilotHeading:(ny,np,alpha=1)=>{const dy=Math.atan2(Math.sin(ny-yaw),Math.cos(ny-yaw));yaw+=dy*alpha;pitch=pitch+(np-pitch)*alpha},
   enableFlight:()=>{flying=true;landed=diving=false;preload=0},
   targetLock,
   nudgePilot:(fwd,dist)=>{if(!trace(eye(),fwd,dist+.45,.38,false,true))pos.addScaledVector(fwd,dist)},
   kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},notify})
 ironmanCharge=createIronManCharge({fx,sound,trace,breakAt,debris,incidents:actions.incidents,
   getMissions:()=>missions,getDeckFight:()=>deckFight,getInvasion:()=>invasion,targetLock,
   kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},notify})
 mark50Nano=createMark50Nano(scene,{hero,fx,sound,aimTrace:actions.aimTrace,breakAt,debris,incidents:actions.incidents,
   getMissions:()=>missions,getDeckFight:()=>deckFight,getInvasion:()=>invasion,
   getPilotPos:()=>pos,getPilotVel:()=>vel,getPilotForward:()=>direction(yaw,0),getCameraPos:()=>camera.position,
   setPilotHeading:(ny,np,alpha=1)=>{const dy=Math.atan2(Math.sin(ny-yaw),Math.cos(ny-yaw));yaw+=dy*alpha;pitch=pitch+(np-pitch)*alpha},
   enableFlight:()=>{flying=true;landed=diving=false;preload=0},
   targetLock,
   getHealth:()=>actions.stats?.().hp??100,
   healPilot:amt=>actions.heal?.(amt),
   kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},notify})
 function chargeIronMan(){
   if(mode!=='play'||actions.dead||pier.riding)return
   const axis=invasion.active?camera.getWorldDirection(new V()):heading
   if(ironmanCharge.trigger(pos,direction(yaw,0),axis)){
     flying=true;landed=diving=false;preload=0
   }
 }
 const _aimDir=new V(),_aimWorldPt=new V(),_aimProj=new V(),sharedAimTarget=new V()
 function computeAimTarget(maxRange=680){
   camera.getWorldDirection(_aimDir)
   const sight=actions.sight(camera.position,_aimDir,maxRange)
   if(sight?.point)sharedAimTarget.copy(sight.point)
   else sharedAimTarget.copy(camera.position).addScaledVector(_aimDir,maxRange)
   return {axis:_aimDir,sight,target:sharedAimTarget}
 }
 function throwStormbreaker(){
   if(mode!=='play'||actions.dead||pier.riding||suit!==STORMBREAKER_SUIT)return
   const {axis,sight}=computeAimTarget(420)
   stormbreaker.triggerThrow(eye(),axis,sight?sight.point:null)
 }
 function heavyStormbreaker(){
   if(mode!=='play'||actions.dead||pier.riding||suit!==STORMBREAKER_SUIT)return
   const fwd=direction(yaw,0)
   const {axis}=computeAimTarget(240)
   stormbreaker.triggerHeavy(pos,fwd,axis)
 }
 if(by('stormSkill')){
   by('stormSkill').addEventListener('pointerdown',e=>e.stopPropagation())
   by('stormSkill').addEventListener('click',e=>{e.stopPropagation();throwStormbreaker()})
 }
 if(by('thunderSkill')){
   by('thunderSkill').addEventListener('pointerdown',e=>e.stopPropagation())
   by('thunderSkill').addEventListener('click',e=>{e.stopPropagation();heavyStormbreaker()})
 }
 carrier=carrier33(scene,{notify,ground:land.ground,lots:city.lots,roof:(o,d,l)=>blocks.ray(o,d,l),
   collapse:(p,r,d,lot)=>{
     const n=blocks.damage(p,r,d,{id:lot.id},true)
     if(n){hitCount+=n;view.shadow();debris.hit(p,up,1.3)}
     return n
   },
   surface:(p,r,d)=>{
     const n=land.damage(p,r)+city.damage(p,r,d)
     if(n){hitCount+=n;view.shadow()}
     return n
   },
   impact:(p,r,d)=>{debris.hit(p,up,2);if(p.distanceToSquared(pos)<640**2)sound.impact(true)},
   spark:(p,s)=>fx.flash(p,0xff9638,s,.15)})
 interiors=createWorldInteriors(scene,{carrier,getIronManClone:()=>hero.mark85?.statue?.(27)||null,sound,notify})
 deckFight=deck33(scene,carrier,{notify,dead:()=>actions.dead,
   hurt:(n,from,d)=>actions.hurt(n,d??pos.clone().sub(from).normalize()),
   sound:name=>sound.combat(name),spark:(p,c)=>fx.flash(p,c,1,.1),
   hit:(p,n,sc,cont)=>fx.hit(p,n,sc,cont),
   envDamage:(p,r,d)=>{if(carrier.damage(p,r,d)){hitCount++;view.shadow()}}})
 helicarrierDefense=createHelicarrierDefense(scene,carrier,{notify,fx,sound,dead:()=>actions.dead,
   hurt:(n,d)=>actions.hurt(n,d),
   hurtMissionUnit:(u,dmg,info)=>missions?.world?.hurtUnit?.(u,dmg,info)})
 tonyArmor=createTonyArmorSystem(hero,{sound,fx,notify,
   onArmorRemoving:()=>{flying=false;diving=false;boost=0;launchAssist=false;preload=0;lmb=rmb=false;fx.laserTo(null)},
   onArmorRemoved:()=>{flying=false;diving=false;boost=0;launchAssist=false;preload=0;lmb=rmb=false;fx.laserTo(null)},
   onArmorEquipped:()=>{if(!landed){flying=true;diving=false;vel.y=Math.max(vel.y*.22,1.5)}}
 })
 const isTonyHuman=()=>!avengerCtrl.isCustomHero&&tonyArmor&&!tonyArmor.armored
 function syncMissionHelicarrier(spawnPos){
   if(!carrier)return
   if(missions?.active&&!missions.inCity&&spawnPos){
     if(missions.id==='cage_match'){
       carrier.root.visible=false
       return
     }
     carrier.root.visible=true
     carrier.setAnchor(spawnPos.x-95,spawnPos.y+128,spawnPos.z-135)
   }else{
     carrier.root.visible=true
     carrier.restoreHome()
   }
   carrier.reset()
   helicarrierDefense?.reset?.()
 }
 invasion=invasion33(scene,{camera,notify,ground:land.ground,quality:()=>model.video.preset,
   phone:()=>touch?.enabled??false,
   block:(o,d,l,r)=>blocks.ray(o,d,l,r),
   support:(o,d,l)=>blocks.ray(o,d,l,0)??city.ray(o,d,l,0,true),
   impact:p=>{if(p.distanceToSquared(pos)<430**2)sound.impact(true)},
   wall:(o,d,l,r)=>trace(o,d,l,r,true,true,true),
   hurt:(n,d)=>actions.hurt(n,d),crater:(p,r,d)=>breakAt(p,r,d,true,'invasion'),
   touchdown:(p,d)=>{city.roadCut(p,5.6);city.damage(p,5.4,d);alarm(p,36)},
   boom:(p,n,s)=>debris.hit(p,n,s),cue:name=>sound.combat(name)})
 missions=makeMissions(scene,{camera,notify,fx,sound,breakAt,debris,
   cityBlock:(o,d,l,r)=>blocks.ray(o,d,l,r),
   cityDamage:(p,r,d)=>blocks.damage(p,r,d),
   cityGround:(x,z)=>land.ground(x,z),
   getIronManClone:()=>hero.mark85?.statue?.(27)||null,
   updateMission13Hud:st=>mission13Hud.update({...st,cooldowns:avengerCtrl.cooldowns,rage:avengerCtrl.rage}),
   hurt:(n,d)=>{const loss=actions.hurt(((suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)?mark50Nano.onIncomingDamage(n,d):n)*avengerCtrl.damageScale,d);if(loss>0){avengerCtrl.animator?.hit?.(n>=16);shake=Math.max(shake,Math.min(.22,n*.007));fx.flash(eye(),0xff5533,2.5,.1)}return loss},boom:(p,n,s)=>debris.hit(p,n,s),
   kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},
   teleport:(p,y)=>placeAt(p,y),launch:id=>launchMission(id),hangar:()=>{menu(true);overview(true)},exit:()=>menu(true)})
 const avengerCtrl=createAvengerController({scene,hero,fx,sound,aimTrace:actions.aimTrace,breakAt,debris,kick:(a,l)=>{shake=Math.max(shake,a);glare=Math.max(glare,l)},notify})
 const mission13Hud=createMission13Hud({onTriggerSlot:idx=>{
   if(mode==='play'&&avengerCtrl.active)avengerCtrl.triggerSlot(idx,{origin:eye(),forward:heading,pos})
 }})
 const avengerSelect=createAvengerSelect({
   getIronManModel:()=>hero.mark85?.statue?.(27)||null,
   onStart:heroId=>launchAgeOfUltron(heroId),
   onCancel:()=>missions.openSelect()
 })
 let missionLoading=false
 const nextFrame=()=>new Promise(r=>typeof requestAnimationFrame==='function'?requestAnimationFrame(()=>r()):setTimeout(r,0))
 async function launchAgeOfUltron(heroId='ironman'){
   if(mode==='boot'||missionLoading)return
   if(!missions.isUnlocked('age_of_ultron')){notify('Mission locked  /  Complete previous mission to unlock',2.4);return}
   missionLoading=true
   const def=getAvengerById(heroId)
   const meta=missions.getDef('age_of_ultron')
   const kicker='MISSION '+String((meta?.index??12)+1).padStart(2,'0')+'  /  '+def.name.toUpperCase()
   missions.loading.show(meta?.def?.title||'Age of Ultron',kicker)
   missions.loading.update(6,'Preparing Mission')
   await nextFrame()
   try{
     let mPct=0,avDone=false
     const report=()=>{
       const pct=Math.min(82,Math.round(8+mPct*0.58+(avDone?16:0)))
       missions.loading.update(pct,avDone?'Loading Enemies & Environment':'Loading Avengers & Battlefield Assets')
     }
     const isMob=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent||'')||(navigator.maxTouchPoints>1&&innerWidth<1024)
     const wantAvKeys=isMob?[...new Set([def.modelKey,'loki',(def.id==='thor'||def.id==='cap')?'mjolnir':null,def.id==='cap'?'capShield':null].filter(Boolean))]:['thor','cap','hulk','widow','hawkeye','loki','mjolnir','capShield']
     await Promise.all([
       missions.hasAssetsFor('age_of_ultron')?(mPct=100,Promise.resolve()):missions.ensureAssets('age_of_ultron',{
         onProgress:({loaded,total,pct})=>{mPct=pct;missions.loading.update(Math.min(80,Math.round(8+pct*0.58+(avDone?16:0))),`Loading Battlefield Assets (${loaded} / ${total})`)}
       }),
       loadAvengerAssets(wantAvKeys).then(()=>{avDone=true;report()})
     ])
     missions.loading.update(86,'Initializing Physics & Squad')
     await nextFrame()
     if(mode!=='play')play()
     actions.clear();course.clear()
     if(invasion.active)invasion.reset()
     reset(false)
     const spawn=missions.start('age_of_ultron',{heroId:def.id,heroName:def.name})
     syncMissionHelicarrier(spawn?.pos)
     missions.loading.update(94,'Preparing Graphics')
     await nextFrame()
     if(spawn)placeAt(spawn.pos,spawn.yaw)
     avengerCtrl.activate(def.id,missions.world)
     mission13Hud.show(def.id)
     if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
     missions.loading.update(100,'Starting Mission')
     missions.loading.hide()
     missionLoading=false
   }catch(err){
     console.error('Age of Ultron load failed:',err)
     missionLoading=false
     missions.loading.error('Failed to load Age of Ultron assets.',()=>launchAgeOfUltron(heroId),()=>missions.openSelect())
   }
 }
 function placeAt(p,yw){
   clearKeys();gear.clear();clearMotion()
   pos.copy(p);pos.y+=.021;yaw=yw;pitch=-.06;flying=false;landed=true;diving=false;vel.set(0,0,0);camDist=5;offset=.5
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   hints=0;stats.anchor();view.shadow()
 }
 async function launchMission(id){
   if(mode==='boot'||missionLoading)return
   if(!missions.isUnlocked(id)){notify('Mission locked  /  Complete previous mission to unlock',2.4);return}
   if(id==='age_of_ultron'){avengerSelect.open();return}
   missionLoading=true
   avengerCtrl.deactivate();mission13Hud.hide()
   const meta=missions.getDef(id)
   const kicker='MISSION '+String((meta?.index??0)+1).padStart(2,'0')
   missions.loading.show(meta?.def?.title||id,kicker)
   missions.loading.update(6,'Preparing Mission')
   await nextFrame()
   try{
     if(id==='cage_match'){
       setMission15Renderer(view?.renderer)
       await preloadM15Assets(M15_CORE_KEYS,{
         onProgress:({loaded,total,pct})=>{
           const scaled=Math.min(82,Math.round(8+pct*0.74))
           missions.loading.update(scaled,`Loading Helicarrier & Aircraft (${loaded} / ${total})`)
         }
       })
     }else if(!missions.hasAssetsFor(id)){
       await missions.ensureAssets(id,{
         onProgress:({loaded,total,pct})=>{
           const scaled=Math.min(82,Math.round(8+pct*0.74))
           missions.loading.update(scaled,`Loading Enemies & Vehicles (${loaded} / ${total})`)
         }
       })
     }else{
       missions.loading.update(82,'Cached Assets Ready')
     }
     missions.loading.update(88,'Initializing Physics & Environment')
     await nextFrame()
     if(mode!=='play')play()
     actions.clear();course.clear()
     if(invasion.active)invasion.reset()
     reset(false)
     const spawn=missions.start(id)
     syncMissionHelicarrier(spawn?.pos)
     missions.loading.update(95,'Preparing Graphics')
     await nextFrame()
     if(defInCity()){
       // Always launch city missions from Stark Tower (exact same interior/deck as Free Roam!)
       const towerPos=new V(deck.x,deck.top+.17,deck.spawnZ)
       placeAt(towerPos,0)
       flying=false;landed=true;launchAssist=true;vel.setScalar(0)
       launchBay.resetOpen()
     }else if(spawn){
       placeAt(spawn.pos,spawn.yaw)
     }
     if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
     missions.loading.update(100,'Starting Mission')
     missions.loading.hide()
     missionLoading=false
     function defInCity(){return !!missions?.inCity&&!!padOpen}
   }catch(err){
     console.error('Mission load failed:',id,err)
     missionLoading=false
     missions.loading.error('Failed to load mission assets. Tap Retry to try again.',()=>launchMission(id),()=>missions.openSelect())
   }
 }
 function breakAt(p,r,d,continuous=false,source='',contact=null){
   try{
     alarm(p,27+r)
     const envOnly=source==='stormbreaker_env'
     const stormPct=envOnly&&contact?.pct>0?contact.pct:0
     const hitSet=envOnly&&contact?.hitSet?contact.hitSet:null
     const directHit=envOnly?contact?.directHit||null:contact
     // Always allow Stormbreaker to damage elevated ship-like structures (Meridian Skyport Helicarrier)
     // and destructible mission structures (when not hitting an enemy unit already handled by applyStormbreakerAttack).
     const extra=(source==='carrier'?0:carrier.damage(p,r,d,stormPct,hitSet))+
       (envOnly||source==='invasion'||!invasion.active?0:invasion.damage(p,r,d,directHit))+
       (envOnly||!deckFight.active?0:deckFight.damage(p,r,d))+
       (envOnly?0:(helicarrierDefense?.damage?.(p,r,d*18)||0))+
       (missions.active&&(!envOnly||!directHit?.unit)?missions.damage(p,r,d,directHit,continuous):0)
     const objects=works30.damage(p,r,stormPct,hitSet)+city.damage(p,r,d)+port.damage(p,r,d,stormPct,hitSet)+pier.damage(p,r,stormPct,hitSet)+districts.damage(p,r,d,stormPct,hitSet)
     const surface=land.damage(p,r,continuous)
     const bldgPulse=directHit?.building?directHit:null
     const n=blocks.damage(p,r,d,bldgPulse,continuous,stormPct,hitSet)+objects+surface
     if(n){hitCount+=n;view.shadow()}
     return n+extra
   }catch(err){
     console.warn('Destruction event recovered safely:',err)
     return 0
   }
 }
 function clearMotion(){
   acro.reset();boostLift=flightAngle=roofTone=0
   wingCarry=false;launchAssist=false;tracking=opening=0
   preload=brace=braceTimer=0;lastGust=-20;sprint=stutter=orbit=orbitHold=ramTargetCD=0;winding=queuedShot=false
   pos.copy(home);vel.set(0,0,0);yaw=0;pitch=-.066;turn=0;bank=0;boost=0
   flying=true;landed=false;diving=false
   deckLoad=0;launchChase=0;launchAge=5;scene.userData.sunAdapt=0
   aim=fire=glare=shake=ramDelay=0
   glideAge=2;glidePrep=glidePose=rollView=scuff=0;glideSide=1;rollPulse=false
   landing=braking=lastSpeed=strafe=kneel=flare=plantView=0;dropView=impactAge=2
   aero.reset();hoverView=0;wasBoost=false;fx.clear();notice=0;by('status').textContent=''
 }
 function reset(jump=true,patrol=actions.incidents.active,invade=invasion.active){
   if(invasion.active)invasion.reset()
   encounterVisible=false;document.body.classList.remove('encounter33')
   stats.flush()
   projectiles.clear();stormbreaker?.reset?.();mark50Nano?.reset?.();ironmanCharge?.reset?.();targetLock?.clear?.();districts?.reset?.();actions.reset();gear.clear(true);clearMotion()
   power=1;lockedOut=false;shotDelay=shockCD=ruptureCD=0;rupture=null
   if(jump){
     if(missions.active){
       const s=missions.start(missions.id)
       syncMissionHelicarrier(s?.pos)
       if(s)placeAt(s.pos,s.yaw)
     }else if(invade){
       actions.clear();course.clear();invasion.start()
       hints=0;pos.set(-35,153,262);yaw=.222;pitch=-.045;camDist=6;offset=.58
       heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
     }else if(course.active)course.start(pos)
     else if(patrol){streetStart();pitch=-.075;actions.start(yaw)}
     else startFreeFlight()
   }
   if(lighting==null&&view.dusk&&!launchAssist)view.sunset(false)
   stats.anchor();view.shadow()
 }
 function checkPad(){
   nextPadCheck=time+1
   padOpen=runwayIntact(blocks)
   return padOpen
 }
 function deckFloor(){
   if(!checkPad())return null
   const floor=blocks.ray(new V(deck.x,deck.top+2,deck.spawnZ),down,2.4)
   return floor&&!floor.moving&&floor.normal.y>=.85?floor.point:null
 }
 function startFreeFlight(){
   if(practiceStart)return streetStart()
   const floor=deckFloor()
   if(floor)return startOnDeck(floor)
   // Keep the player's destruction when restarting without Restore city.
   streetStart()
   notify('Launch deck damaged   /   Starting at street level',3.3)
 }
 // This shortcut moves the pilot, never the world. Keep the current suit,
 // patrol health, cooldowns, battery, gate progress and all damage intact.
 function recallTower(){
   if(actions.busy||rupture)return notify(actions.holding?'Release the vehicle first':'Finish your move first',1.2)
   const floor=deckFloor()
   if(!floor)return notify('Launch deck damaged   /   Pause and restore city to rebuild',3.3)
   stats.flush();clearKeys();gear.clear();clearMotion()
   startOnDeck(floor)
   stats.anchor()
   // Discontinuous travel must not score a gate crossed by the teleport.
   if(course.active)course.update(0,eye(),camera)
 }
 function startOnDeck(floor){
   launchBay.resetOpen()
   deckLoad=0;launchAssist=true;tracking=1;hints=0;by('hints').style.opacity=0
   pos.copy(floor);pos.y+=.018
   vel.setScalar(0);yaw=0;pitch=.025;turn=bank=0
   flying=false;landed=true;camDist=3.21;offset=0
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   camera.fov=55;view.shadow()
   if(lighting==null&&!view.dusk)view.sunset(true)
   notify('PRESS ENTER TO LAUNCH',3.6)
 }
 function triggerLaunchSequence(){
   if(mode!=='play'||!launchAssist||!landed||flying||launchBay.active||isTonyHuman()||!padOpen||actions.dead||pier.riding)return false
   launchBay.playDeployment({
     onPlatformUpdate:(yWorld)=>{pos.set(deck.x,yWorld+.018,deck.spawnZ);vel.setScalar(0);flying=false;landed=true},
     onLocksReleased:()=>{deckLoad=.42;notify('Locks released  /  Doors opening',1.2)},
     onDoorsOpened:()=>{opening=.55},
     onLaunchBoost:()=>{
       if(mode!=='play'||!launchAssist)return
       flying=true;landed=launchAssist=false;preload=deckLoad=0
       boost=1;opening=1;launchAge=0
       vel.copy(direction(yaw,.125)).multiplyScalar(Math.min(kit.boost,54))
       pos.y+=.045
       aero.ignition(pos,heading,vel,suit?kit.color:null)
       notify('Airborne',.78)
     }
   })
   notify('Stark Tower Launch Bay  /  Deploying armor',1.8)
   return true
 }
 function streetStart(){
   launchBay.resetOpen()
   launchAssist=false;tracking=opening=0
   pos.set(0,.021,320);yaw=-.575;pitch=.166;flying=false;landed=true
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   camDist=4.26;offset=.82;view.shadow()
 }
 function clearKeys(){touch?.clear();deckLoad=0;gear.release(true);fallingGrab.release(true);preload=0;keys.clear();lmb=rmb=winding=queuedShot=false}
 function requestLock(){
   if(stepping||touch?.enabled||document.body.dataset.input==='gamepad')return
   if(document.pointerLockElement!==canvas){
     try{canvas.requestPointerLock?.()?.catch?.(()=>{})}catch{}
   }
 }
 function play(route=false,renew=false,patrol=false,practice=false,invade=invasion.active){
   if(mode==='boot')return
   if((route||patrol||invade&&!invasion.active)&&missions?.active)missions.clear()
   manual.hide()
   sound.init();sound.click()
   clearKeys()
   if(mode==='home'){
     customization.close();lockSuit();overview(false);bay.restoreEquippedPod?.();scene.add(hero.root);camera.clearViewOffset();camera.fov=61
     hero.setSuit(suit)
     document.body.classList.remove('inspecting')
     scene.userData.speedLines=0;by('flash').style.opacity=0
     hero.root.visible=true;grab=null
   }
   minimap.setVisible(!pier.riding)
   if(route||patrol||invade)practiceStart=false
   else if(mode==='home'||renew&&practice)practiceStart=practice
   if(mode==='home'||patrol)hints=12
   if(renew){carrier.reset();deckFight.reset();works30.reset();blocks.reset();city.reset();port.reset();pier.reset();land.reset();debris.reset();crowd.reset();hitCount=0;padOpen=true;course.clear();reset(true,patrol||actions.incidents.active,invade)}
   if(route){actions.clear();reset(false);course.start(pos)}
   else if(patrol&&!actions.incidents.active){course.clear();streetStart();pitch=-.075;actions.start(yaw)}
   else if(mode==='home'&&!renew)startFreeFlight()
   if(mode==='home'){setLighting(lighting);pose(.016);cameraFrame(.016)}
   mode='play';document.body.dataset.mode=mode;stats.anchor();syncStormUI()
  // Push browser history guard when entering play so accidental mobile/PC Back gestures pause instead of exiting the mission!
  try{if(!history.state?.aegisPlay)history.pushState({aegisPlay:true},'')}catch{}
   resetExitConfirm()
   if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
   if(!actions.dead)requestLock()
 }
 let exitConfirmTimer=null,exitConfirmArmed=false
 function resetExitConfirm(){
   exitConfirmArmed=false
   if(exitConfirmTimer){clearTimeout(exitConfirmTimer);exitConfirmTimer=null}
   const hBtn=by('hangar')
   if(hBtn){
     const sp=hBtn.querySelector('span')
     if(sp)sp.textContent=missions?.active?'Exit mission':'Main menu'
     else hBtn.textContent=missions?.active?'Exit mission':'Main menu'
     hBtn.classList.remove('confirm-exit')
   }
 }
 function pause(){
   if(mode!=='play')return
   if(pier.riding)leaveRide()
   mode='pause';document.body.dataset.mode=mode;clearKeys();stats.flush()
   minimap.setVisible(false)
   resetExitConfirm()
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   by('meridian').disabled=carrier.falling||carrier.wrecked||actions.dead||missions?.active
   by('meridian').querySelector('small').textContent=missions?.active?'Finish or exit mission first':carrier.falling||carrier.wrecked?'Skyport down':'Visit the skyport'
   by('restart').querySelector('span').textContent=missions?.active?'Restart mission':invasion.active?'Restart invasion':'Restore city'
   by('start').firstElementChild.textContent='Resume'
   by('start').querySelector('small').textContent='Continue playing'
   by('course').querySelector('small').textContent=course.active?'Leave the course':'Race the clock'
   by('course').querySelector('span').textContent=course.active?'Free flight':'Gate run'
   sound.update(false,0,0,false)
 }
 function menu(intentional=false){
   // CRITICAL MISSION LIFECYCLE GUARD: Never allow unintended return to main menu during an active mission
   // (e.g., from explosions, combat events, destruction, or accidental callbacks). Only intentional exits may leave!
   if(mode==='play'&&missions?.active&&!intentional){
     console.warn('[AEGIS Guard] Blocked unintended menu() call during active mission:',missions.id)
     return
   }
   avengerCtrl.deactivate();mission13Hud.hide();avengerSelect.close()
   missions?.clear()
   carrier?.restoreHome?.()
   tonyArmor?.forceArmored?.(suit)
   if(pier.riding)leaveRide()
   clearKeys();course.clear();actions.clear();reset(false)
   mode='home';document.body.dataset.mode=mode
   minimap.setVisible(false)
   manual.hide()
   by('start').firstElementChild.textContent='Free flight'
   by('start').querySelector('small').textContent='Explore the city'
   by('course').querySelector('small').textContent='Race the clock'
   by('course').querySelector('span').textContent='Gate run'
   scene.userData.speedLines=0;by('flash').style.opacity=0
   bay.scene.add(hero.root);hero.root.visible=true
   by('zoom').lastElementChild.textContent='Inspect suit'
   zoom=zoomTarget=0;displayYaw=2.76
   sound.update(false,0,0,false)
 }
 const manual=makeManual({mode:()=>mode,pause,play,click:()=>sound.click(),alive:()=>!actions.dead})
 const gallery=mountView(by('gallery').parentNode,{onChange:({view})=>{overview(view==='list');sound.click()}})
 const fullscreen=mountExpand(by('full').parentNode,{onChange:async({expanded})=>{
   try{
     if(expanded)await document.documentElement.requestFullscreen()
     else await document.exitFullscreen()
   }catch{syncFullscreen()}
 }})
 function syncFullscreen(){fullscreen.setExpanded(!!document.fullscreenElement)}
 document.addEventListener('fullscreenchange',syncFullscreen)
 syncFullscreen()
 function mute(){
   const enabled=sound.toggle()
   syncMute(enabled);options.saveMute(!enabled)
 }
 function syncMute(enabled){
   by('sound').setAttribute('aria-pressed',String(enabled))
   by('sound').title=enabled?'Mute sound [M]':'Enable sound [M]'
   by('waves').setAttribute('d',enabled?'M15 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6')
 }
 by('start').onclick=()=>play()
 by('pier').onclick=()=>{if(mode==='home'){play();visitPier()}}
 function freeRoam(){return !actions.dead&&!course.active&&!actions.incidents.active&&!invasion.active&&!missions.active}
 function visitMeridian(){
   if(missions.active)return notify('Mission active  /  Leave it from the menu',1.8)
   if(carrier.falling||carrier.wrecked||actions.dead)return notify('Skyport down   /   Restore city',1.8)
   if(actions.busy||rupture)return notify('Finish your move first',1.2)
   stats.flush();clearKeys();gear.clear();clearMotion()
   const safe=carrier.deckAt(0,12)
   pos.copy(carrier.world(new V(0,safe?.035:12,12)))
   flying=!safe;landed=safe;pitch=-.08;camDist=5;offset=.55
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   hints=0;stats.anchor();view.shadow()
   if(lighting==null)view.sunset(false)
   if(course.active)course.update(0,eye(),camera)
 }
 by('meridian').onclick=()=>{play();visitMeridian()}
 by('invasion').onclick=()=>{
   if(missions?.active&&missions.fighting)return notify('Mission active  /  Exit mission first',1.8)
   play(false,true,false,false,true)
 }
 by('missions').onclick=()=>{sound.init();sound.click();missions.openSelect()}
 function visitPier(){
   if(!freeRoam())return notify('Northstar Pier   /   Switch to Free flight',2.1)
   if(actions.busy||rupture)return notify('Finish your move first',1.2)
   stats.flush();clearKeys();gear.clear();clearMotion()
   pier.stop();pos.set(-208,4.15,-987);pitch=.034;camDist=5;offset=.41
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   hints=0;stats.anchor();view.shadow()
 }
 const prompt=by('ride'),rideChoice=by('rideChoice')
 function rideInfo(){
   const pick=!pier.riding&&freeRoam()&&pier.offer(pos)
   const label=pier.riding?pier.name+'   /   Exit ride':pick?'Ride '+pier.title(pick):''
   rideChoice.hidden=!pick||!pier.atGate(pos)
   prompt.hidden=!label
   if(label&&prompt.lastElementChild.textContent!==label)prompt.lastElementChild.textContent=label
 }
 function board(){
   if(!freeRoam()||actions.busy||rupture||!pier.start(pier.offer(pos)))return
   stats.flush();clearKeys();gear.clear();clearMotion();stats.anchor()
   pier.seat(0,camera);pos.copy(camera.position);stats.anchor()
   hero.root.visible=shade.visible=false
   document.body.classList.add('riding')
   by('flash').style.opacity=0;scene.userData.speedLines=0
   rideInfo();sound.click();view.shadow()
 }
 function leaveRide(){
   const [x,z]=pier.gate(pier.riding)
   pier.stop();clearKeys();clearMotion()
   camera.up.copy(up);camera.fov=61
   hero.root.visible=true;document.body.classList.remove('riding')
   pos.set(x,2.4,z)
   heading.copy(direction(yaw,pitch));lateral.set(1,0,0)
   camDist=4;offset=.48;pitch=.1
   rideInfo();stats.anchor();sound.click();view.shadow()
 }
 by('patrol').onclick=()=>{
   if(missions?.active&&missions.fighting)return notify('Mission active  /  Exit mission first',1.8)
   play(false,false,true)
 }
 by('retry').onclick=()=>{
   if(missions?.active){launchMission(missions.id);return}
   play(false,true)
 }
 by('course').onclick=()=>{
   if(missions?.active&&missions.fighting)return notify('Mission active  /  Exit mission first',1.8)
   if(course.active){course.clear();play()}else play(true)
 }
 by('restart').onclick=()=>{
   if(missions?.active){launchMission(missions.id);return}
   play(false,true)
 }
 by('next').onclick=()=>setSuit(PLAYABLE.indexOf(suit)+1);by('prev').onclick=()=>setSuit(PLAYABLE.indexOf(suit)-1)
 by('hangar').onclick=()=>{
   if(missions?.active&&missions.fighting&&!exitConfirmArmed){
     exitConfirmArmed=true
     const hBtn=by('hangar'),sp=hBtn?.querySelector('span')
     if(sp)sp.textContent='Confirm exit mission?'
     else if(hBtn)hBtn.textContent='Confirm exit mission?'
     hBtn?.classList.add('confirm-exit')
     notify('Tap again to exit mission (progress will not be saved)',3.6)
     if(exitConfirmTimer)clearTimeout(exitConfirmTimer)
     exitConfirmTimer=setTimeout(resetExitConfirm,4000)
     return
   }
   resetExitConfirm()
   menu(true)
 }
 function inspect(){
   if(mode!=='home')return
   if(bay.isOverview)overview(false)
   zoomTarget=1-zoomTarget;by('zoom').lastElementChild.textContent=zoomTarget?'Full suit':'Inspect suit'
   document.body.classList.toggle('inspecting',!!zoomTarget)
 }
 by('zoom').onclick=inspect
 by('assemble').onclick=suitUp
 by('inspect').ondblclick=e=>{if(!bay.isOverview||bay.pick(e.clientX,e.clientY,camera)<0)inspect()}
 by('inspect').onpointerdown=e=>{grab=e.clientX;gripTravel=0;e.currentTarget.setPointerCapture(e.pointerId)}
 by('inspect').onpointermove=e=>{if(grab!==null){gripTravel+=Math.abs(e.clientX-grab);displayYaw+=(e.clientX-grab)*.012;grab=e.clientX}}
 by('inspect').onpointerup=e=>{
   if(grab===null||gripTravel>10||mode!=='home')return
   if(!bay.isOverview)return
   if(bay.pickArcReactor?.(e.clientX,e.clientY,camera)){
     bay.toggleHangarArmor();sound.click();return
   }
   const n=bay.pick(e.clientX,e.clientY,camera)
   if(n>=0){
     if(suit!==PLAYABLE[n])setSuit(n)
     bay.triggerHangarEquip(n)
   }
 }
 // Gameplay Arc Reactor tap/click interaction (touchscreen & unlocked mouse)
 let arcTapX=0,arcTapY=0,arcTapT=0
 canvas.addEventListener('pointerdown',e=>{
   if(mode!=='play'||document.pointerLockElement===canvas)return
   arcTapX=e.clientX;arcTapY=e.clientY;arcTapT=performance.now()
 },{passive:true})
 canvas.addEventListener('pointerup',e=>{
   if(mode!=='play'||document.pointerLockElement===canvas)return
   if(performance.now()-arcTapT<320&&Math.hypot(e.clientX-arcTapX,e.clientY-arcTapY)<14){
     tonyArmor?.checkArcReactorHit?.(e.clientX,e.clientY,camera)
   }
 },{passive:true})
 by('inspect').onlostpointercapture=()=>grab=null
 by('lightMode').onclick=()=>{setLighting(lighting==null?true:lighting?false:null);sound.click()}
 function confirmSuit(){
   if(mode!=='home'||!bay.isOverview)return
   sound.click()
   bay.triggerHangarEquip(PLAYABLE.indexOf(suit),()=>{
     overview(false);by('start').focus({preventScroll:true})
   })
 }
 by('equipArmor').onclick=confirmSuit
 function changeWeather(){
   const w=view.weather
   const name=w.next(mode!=='play')
   const caption=w.label==='Auto'?'Weather':w.label
   const ui=by('weatherMode')
   ui.dataset.weather=name
   ui.querySelector('span').textContent=caption
   ui.title='Weather [O] · '+w.label
   ui.setAttribute('aria-label','Weather · '+w.label)
   if(mode==='play')notify('Weather · '+w.label,1.4)
   if(mode==='pause')view.render(time,pos,0,0,vel)
   sound.click()
 }
 by('weatherMode').onclick=changeWeather
 const qOrder=['low','medium','high','ultra']
 function syncQualityBtn(){
   const el=by('qualityMode');if(!el)return
   const p=model.video.preset||'ultra'
   const lbl=p[0].toUpperCase()+p.slice(1)
   el.querySelector('span').textContent=lbl
   el.title='Graphics quality · '+lbl+' (click to switch Low / Medium / High / Ultra)'
 }
 syncQualityBtn()
 if(by('qualityMode'))by('qualityMode').onclick=()=>{
   const cur=qOrder.indexOf(model.video.preset)
   const next=qOrder[(cur+1)%qOrder.length]
   options.preset(next);syncQualityBtn();sound.click()
   if(mode==='play')notify('Graphics · '+next[0].toUpperCase()+next.slice(1),1.5)
 }
 by('sound').onclick=mute
 document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement&&mode==='play'&&!actions.dead){
   if(document.activeElement?.closest?.('#m13Hud, .m13-bar, #touchHud'))return
   pause()
  }
 })
 addEventListener('blur',()=>{clearKeys();if(mode==='play'&&!missions?.active)pause()})
 addEventListener('popstate',()=>{
  if(missionLoading){
   try{history.pushState({aegisPlay:true},'')}catch{}
   return
  }
  if(mode==='play'){
   try{history.pushState({aegisPlay:true},'')}catch{}
   pause()
   return
  }
  if(mode==='pause'&&missions?.active){
   try{history.pushState({aegisPlay:true},'')}catch{}
   play()
  }
 })
 addEventListener('beforeunload',e=>{
  if(!stepping&&missions?.active&&missions.fighting){
   e.preventDefault();e.returnValue=''
  }
 })
 addEventListener('contextmenu',e=>e.preventDefault())
 let cheatBuf=''
 addEventListener('keydown',e=>{
   let k=e.code
   if(mode==='play'&&e.shiftKey&&!keys.has('ShiftLeft')&&!keys.has('ShiftRight'))keys.add('ShiftLeft')
   const inTextField=e.target instanceof HTMLElement&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable)
   if(mode==='home'||missions?.selecting){
     if(inTextField){
       if(k==='Escape'&&missions?.selecting){e.preventDefault();document.querySelector('#ms37 .ms-close')?.click()}
       return
     }
     if(e.key&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key===e.key.toLowerCase()){
       cheatBuf=(cheatBuf+e.key).slice(-12)
       if(cheatBuf.endsWith('mrnobody12')){
         cheatBuf='';missions?.applyCheatCode?.('mrnobody12');sound.click()
         notify('CHEAT ACTIVATED  /  ALL MISSIONS UNLOCKED',3.4)
         if(missions?.selecting)return
       }
     }
     if(missions?.selecting){
       if(k==='Escape'){e.preventDefault();document.querySelector('#ms37 .ms-close')?.click()}
       return
     }
   }
   if(options.visible){if(k==='Escape'){e.preventDefault();options.close()}return}
   if(k==='Comma'&&!stats.open&&!by('guide').open&&!e.repeat&&!e.ctrlKey&&!e.metaKey){
     e.preventDefault();options.open();return
   }
   if(k==='F3'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     e.preventDefault()
     if(!e.repeat){meter.hidden=!meter.hidden;options.saveMeter(!meter.hidden);meter.textContent='FPS';frames=msTotal=0}
     return
   }
   if(stats.open)return
   if(['AltLeft','AltRight','Space','ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Tab','CapsLock'].includes(k)&&mode==='play')e.preventDefault()
   if(e.repeat)return
   if(by('guide').open){
     if(k==='KeyH'||k==='Escape'){e.preventDefault();manual.dismiss(k==='KeyH')}
     return
   }
   if(pier.riding&&k!=='KeyM'&&k!=='KeyN'&&k!=='KeyO'){
     if(k==='Enter'||k==='Escape'){e.preventDefault();leaveRide()}
     else if(k==='KeyP')pause()
     return
   }
   if(k==='KeyH'){manual.open();return}
   if(k==='KeyM'){mute();return}
   if(k==='KeyO'){if(!e.repeat)changeWeather();return}
   if(k==='KeyN'){if(mode==='play')setLighting(!view.dusk);else by('lightMode').click();return}
   if(mode==='home'&&k==='KeyY'){suitUp();return}
   if(mode==='home'&&(k==='KeyG'||k==='Escape'&&bay.isOverview)){overview(!bay.isOverview);return}
   if(mode==='home'&&bay.isOverview){
     if(k==='Backspace'&&!e.repeat&&!document.activeElement?.matches('input,textarea,[contenteditable]')){
       e.preventDefault();bay.toggleHangarArmor();sound.click();return
     }
     if(/^Digit[1-9]$/.test(k)){if(Number(k.slice(-1))<=PLAYABLE.length)setSuit(Number(k.slice(-1))-1);return}
     if(k==='ArrowLeft'||k==='ArrowRight'){
       e.preventDefault();setSuit(PLAYABLE.indexOf(suit)+(k==='ArrowRight'?1:-1));return
     }
     if(k==='Enter'&&(!document.activeElement?.matches('button')||document.activeElement.matches('#next,#prev,#gallery'))){
       e.preventDefault();confirmSuit();return
     }
   }
   if(mode!=='play'){
     if(k==='Enter'&&document.activeElement.tagName!=='BUTTON')play()
     if(mode==='pause'&&(k==='KeyP'||k==='Escape')){e.preventDefault();play()}
     return
   }
   if(actions.dead){
     if(k==='KeyR'||k==='Enter')by('retry').click()
     else if(k==='Escape'||k==='KeyP')pause()
     return
   }
   if(k==='Digit7'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){visitMeridian();return}
   if(k==='KeyG'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
     if(!isTonyHuman()&&!avengerCtrl.isCustomHero&&armanCombat.hasNearbyEnemy(flying?36:26)){armanCombat.heavyAttack();return}
     visitPier();return
   }
   if(k==='KeyY'&&freeRoam()&&pier.cycle(pos)){rideInfo();sound.click();return}
   if((k==='Enter'||k==='NumpadEnter')&&!e.repeat&&triggerLaunchSequence()){e.preventDefault();return}
   if(k==='Enter'){board();return}
   if((k==='KeyI'||k==='Home')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
     e.preventDefault();recallTower();return
   }
   if(interiors?.handleKey?.(k))return
   if(avengerCtrl.active){
     const hid=avengerCtrl.hero.id
     const ctx={origin:eye(),forward:heading,pos,vel}
     if(hid==='thor'){
       if(k==='Digit1'){if(avengerCtrl.triggerSlot(1,ctx))return} // 1: Lightning Attack ONLY
       if(k==='Digit2'){if(avengerCtrl.triggerThorThrow('mjolnir',ctx))return} // 2: Throw Mjolnir (25 HP)
       if(k==='Digit3'){if(avengerCtrl.triggerThorThrow('stormbreaker',ctx))return} // 3: Throw Stormbreaker (25 HP)
       if(k==='Tab'||k==='CapsLock'){if(avengerCtrl.triggerThorDualMelee(ctx))return} // TAB / CAPS: Jumping Hammer Slam (25 HP)
     }else if(hid==='cap'){
       if(k==='Digit1'){if(avengerCtrl.triggerSlot(1,ctx))return} // 1: Throw Vibranium Shield toward enemy & return (25 HP)
       if(k==='Digit2'){if(avengerCtrl.triggerThorThrow('mjolnir',ctx))return} // 2: Mjolnir Throw / Release (25 HP, matches Iron Man TAB)
       if(k==='Tab'||k==='CapsLock'){if(avengerCtrl.triggerThorDualMelee(ctx))return} // TAB: Mjolnir Dash/Strike Engage (25 HP, matches Iron Man CAPS)
     }else if(hid==='hulk'){
       if(k==='Digit1'){if(avengerCtrl.triggerSlot(2,ctx))return} // 1: Hulk Thunder Clap Smash
       if(k==='Digit2'&&landed){avengerCtrl.animator?.trigger('jump_prep',0.16,'both');vel.y=26;vel.addScaledVector(direction(yaw,0),14);pos.y+=.14;landed=false;shake=Math.max(shake,.14);return} // 2: Hulk Heavy Super Leap!
       if(k==='CapsLock'){if(avengerCtrl.triggerSlot(1,ctx))return}
     }else if(hid==='widow'){
       if(k==='Digit1'){if(avengerCtrl.triggerSlot(0,ctx))return} // 1: Shoot Pistols (12 HP)
       if(k==='Digit2'){if(avengerCtrl.triggerSlot(1,ctx))return} // 2: Widow's Bite
       if(k==='Tab'){if(avengerCtrl.triggerWidowDualShot(ctx))return} // TAB: Dual-Gun Synchronized Shot!
     }else if(hid==='hawkeye'){
       if(k==='Digit1'){if(avengerCtrl.triggerSlot(1,ctx))return} // 1: Explosive Arrow (AOE blast!)
       if(k==='Digit2'){if(avengerCtrl.triggerSlot(2,ctx))return} // 2: Electric Arrow (chain shock!)
     }
     if(k==='KeyQ'){if(avengerCtrl.triggerSlot(2,ctx))return}
     if(k==='KeyE'){if(avengerCtrl.triggerSlot(3,ctx))return}
     if(k==='KeyX'||(k==='KeyR'&&avengerCtrl.isCustomHero)){if(avengerCtrl.triggerSlot(4,ctx))return}
     if(k==='Space'&&!avengerCtrl.canFly&&landed){const shiftHeld=pressed('ShiftLeft','ShiftRight');if(hid==='hulk'&&shiftHeld){avengerCtrl.animator?.trigger('jump_prep',0.16,'both');vel.y=26;vel.addScaledVector(direction(yaw,0),15);pos.y+=.14;landed=false;shake=Math.max(shake,.15);fx.wave(pos,4.5);sound.impact(false);notify('HULK SUPER LEAP!',0.85);return}vel.y=hid==='hulk'?15:(avengerCtrl.hero.jumpPower||14);pos.y+=.1;landed=false;return}
     if(k==='KeyF'&&!avengerCtrl.canFly)return
   }
   if(k==='CapsLock'){
     if(avengerCtrl.isCustomHero){
       if(avengerCtrl.hero?.id==='thor')avengerCtrl.triggerSlot(2,{origin:eye(),forward:heading,pos})
     }else{
       if(suit===STORMBREAKER_SUIT)heavyStormbreaker()
       else if((suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)&&mark50Nano.weapon==='hammer')mark50Nano.triggerHammerSlam(pos,direction(yaw,0),heading)
       else chargeIronMan()
     }
     return
   }
   if((suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)&&!avengerCtrl.isCustomHero){
     if(k==='Digit7'){mark50Nano.selectWeapon(mark50Nano.targetWeapon==='repulsors'?'normal':'repulsors');return}
     if(k==='Digit8'){mark50Nano.selectWeapon(mark50Nano.targetWeapon==='cannons'?'normal':'cannons');return}
     if(k==='Digit9'){mark50Nano.selectWeapon(mark50Nano.targetWeapon==='blade'?'normal':'blade');return}
     if(k==='Digit0'){mark50Nano.selectWeapon(mark50Nano.targetWeapon==='shield'?'normal':'shield');return}
     if(k==='Minus'){mark50Nano.selectWeapon(mark50Nano.targetWeapon==='hammer'?'normal':'hammer');return}
     if(k==='Equal'){mark50Nano.selectWeapon('normal');return}
   }
   keys.add(k)
   if(k==='Digit5'){if(!isTonyHuman())gear.shield();return}
   if((k==='Tab'||k==='Digit0'||k==='Numpad0')&&suit===STORMBREAKER_SUIT&&!isTonyHuman()){throwStormbreaker();return}
   if(k==='Tab'&&suit!==STORMBREAKER_SUIT&&!avengerCtrl.isCustomHero){
     const picked=targetLock.selectNext(camera,eye(),heading)
     if(picked)return
   }
   if(k==='BracketRight'){targetLock.selectNext(camera,eye(),heading);return}
   if(k==='BracketLeft'){targetLock.selectPrev(camera,eye(),heading);return}
   if(k==='Digit6'){
     if(!actions.holding&&!actions.busy&&!diving&&!acro.name&&gear.attach()){
        if(!flying&&landed){fx.wash(pos,kit.color,.55,false);pos.y+=.045;vel.y=Math.max(vel.y,5)}
        flying=true;landed=launchAssist=false;preload=0
     }
     return
   }
   if(mode==='home'&&k==='KeyC'&&!e.repeat&&!document.activeElement?.matches('input,textarea,[contenteditable]')){
    e.preventDefault();customization.toggle();sound.click();return
  }
  if(k==='KeyK'&&!e.repeat&&!avengerCtrl.isCustomHero&&!document.activeElement?.matches('input,textarea,[contenteditable]')){
     e.preventDefault()
     if(!isTonyHuman()&&!actions.holding&&!actions.busy)fallingGrab.toggle()
     return
   }
   if(k==='Backspace'&&!e.repeat&&!avengerCtrl.isCustomHero&&!document.activeElement?.matches('input,textarea,[contenteditable]')){
     e.preventDefault()
     tonyArmor?.toggleArmor?.()
     return
   }
   if(k==='Space'&&!flying&&landed){
     if(isTonyHuman()){
       // GTA Vice City civilian jump (NO Iron Man flight takeoff without armor!)
       vel.y=8.4;landed=false;pos.y+=.04;preload=0
     }else{
       preload=.001
     }
   }
   // ARMAN Direct Combat Keys (always available)
   if(!isTonyHuman()&&!avengerCtrl.isCustomHero){
     if(k==='KeyJ'&&!e.repeat){armanCombat.lightAttack();return}
     if(k==='KeyZ'&&!e.repeat){armanCombat.heavyAttack();return}
     if(k==='KeyB'&&!e.repeat){armanCombat.dodge((+pressed('KeyD')-pressed('KeyA')),(+pressed('KeyW')-pressed('KeyS')));return}
     if(k==='KeyT'&&!e.repeat){armanCombat.toggleLockOn();return}
     if(k==='KeyY'&&!e.repeat&&missions?.active){armanCombat.finisher();return}
   }
   if(!isTonyHuman()&&['KeyL','Digit1','Digit2','Digit3','Digit4','Tab'].includes(k))actions.input(k,yaw,landed&&!flying)
   if(actions.state.action==='sweep'&&k!=='KeyR'&&k!=='KeyP'&&k!=='Escape'&&k!=='KeyH'&&k!=='KeyM')return
   if(actions.state.action==='backroll'&&(k==='KeyV'||k==='KeyF'))return
   if(k==='KeyV'&&landed&&!flying&&avengerCtrl.canFly&&!isTonyHuman()){
     const vault=pressed('KeyS')&&!actions.busy&&aero.spring(pos,vel,direction(yaw,0))
     flying=true;landed=false
     if(vault){pos.y+=.008;preload=0}
     else{vel.y=6;vel.addScaledVector(direction(yaw,0),12);pos.y+=.09}
   }
   if(flying&&!diving){
     if(k==='Space')acro.arm()
     const sign=+pressed('KeyD')-pressed('KeyA')
     if(!actions.busy&&!aero.busy&&(k==='KeyU'||k==='KeyV'&&sign)){
       if(!acro.begin(k,sign,vel,yaw,pos.y)&&acro.ceiling)notify('Too close to the flight ceiling',1.25)
       return
     }
     if(!acro.name)aero.key(k,pos,vel,heading,lateral)
   }
   if(k==='KeyU'&&!flying&&!manual.pinned)notify(hintFor(jumpTip,psJump,padJump),1.25)
   if(k==='KeyR'){
     if(!isTonyHuman()&&!avengerCtrl.isCustomHero&&missions?.active){armanCombat.dodge((+pressed('KeyD')-pressed('KeyA')),(+pressed('KeyW')-pressed('KeyS')));return}
     if(missions?.active){notify('Pause [Esc / P] to restart mission',1.6);return}
     if(invasion.active)play(false,true);else reset();return
   }
   if(k==='KeyX'&&!isTonyHuman()&&ruptureCD<=0&&actions.startAction('fracture')){
     rupture={age:0,stage:0}
     ruptureCD=6
     sound.click()
   }
   if(k==='KeyE'){
      if(!actions.holding&&!isTonyHuman()&&!avengerCtrl.isCustomHero&&armanCombat.hasNearbyEnemy(48)){armanCombat.toggleLockOn();return}
      if(flying){
        if(actions.holding)actions.input(k,yaw)
        else if(shockCD<=0&&actions.state.action!=='airdrop'){diving=true;vel.y=-62}
      }
    }
   if(k==='Escape'||k==='KeyP')pause()
   if(k==='KeyF'){
     if(!isTonyHuman()&&!avengerCtrl.isCustomHero&&armanCombat.hasNearbyEnemy(flying?36:26)){
       if(!e.repeat)armanCombat.lightAttack()
       return
     }
     diving=false
     flying=!flying
     if(flying){if(landed)depart(0);landed=false;vel.y=Math.max(vel.y,11);pos.y+=.12}
   }
   if(k==='KeyQ'){
     if(!isTonyHuman()&&!avengerCtrl.isCustomHero&&armanCombat.hasNearbyEnemy(22)){
       if(!e.repeat)armanCombat.blockAndCounter()
       return
     }
     if(shockCD<=0&&actions.startAction('shock')){
       const center=eye(),r=17*kit.damage
       if(breakAt(center,r,up.clone()))debris.hit(center,up,1.3,true)
       if(actions.incidents.active)actions.incidents.area(center,r,55*kit.damage,up,'shock')
       fx.wave(center,r);sound.impact(true)
       shake=.25;glare=.8;shockCD=3.6
     }
   }
 })
 addEventListener('keyup',e=>{if(pad.down(e.code)||touch?.down(e.code))return;keys.delete(e.code);if(!e.shiftKey){keys.delete('ShiftLeft');keys.delete('ShiftRight')}if(e.code==='Digit6')gear.release()})
 addEventListener('mousemove',e=>lookMove(e.movementX,e.movementY))
 function lookMove(mx,my){
   if(mode!=='play'||actions.dead)return
   if(pier.riding){pier.look(clamp(mx,-160,160),clamp(my,-160,160));return}
   const k=rmb?.00132:.00206
   const dx=clamp(mx,-160,160)
   yaw-=dx*k;turn=clamp(turn-dx*.009,-.7,.7)
   pitch=clamp(pitch-my*k,-1.43,1.43)
 }
 function shootButton(button,down){
   if(down&&(mode!=='play'||actions.dead||pier.riding))return
   if(down&&avengerCtrl.isCustomHero){
     if(button===0){const ctx={origin:eye(),forward:heading,pos,vel};if(avengerCtrl.hero?.id==='cap')avengerCtrl.triggerSlot(1,ctx);else avengerCtrl.triggerSlot(0,ctx)}
     if(button===2){const ctx={origin:eye(),forward:heading,pos,vel};if(avengerCtrl.hero?.id==='cap')avengerCtrl.triggerThorThrow('mjolnir',ctx);else avengerCtrl.triggerSlot(1,ctx)}
     return
   }
   if(down&&(suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)&&!avengerCtrl.isCustomHero&&button===0){
     if(mark50Nano.weapon==='blade'){mark50Nano.triggerBladeSlash();return}
     if(mark50Nano.weapon==='hammer'){mark50Nano.triggerHammerSlam(pos,direction(yaw,0),heading);return}
   }
   if(button===0){lmb=down;if(down&&actions.canFire)queuedShot=true}
   if(button===2)rmb=down
 }
 canvas.addEventListener('mousedown',e=>{
   if(mode!=='play'||actions.dead||pier.riding)return
   if(e.button===1){e.preventDefault();targetLock.selectNearestReticle(camera,eye(),heading);return}
   requestLock();shootButton(e.button,true)
 })
 addEventListener('mouseup',e=>{if(e.button===0)lmb=false;if(e.button===2)rmb=false})
 function depart(forward){
   boostLift=.22;vel.y=20
   if(forward)vel.addScaledVector(direction(yaw,0),forward*6.2)
   fx.wash(pos,kit.color,1,false);shake=Math.max(shake,.081)
   glare=Math.max(glare,.094)
 }
 function wallKick(side){
   if(!acro.rebound(vel,side))return
   aero.collide();braceTimer=.095
   fx.flash(eye(),kit.color,2.1,.12)
   shake=Math.max(shake,.083)
 }
 const _mDelta=new V(),_mDir=new V(),_mSlide=new V(),_mRayO=new V(),_mBase=new V(),_mVert=new V(),_mClose=new V(),_mCamTgt=new V(),_mSavedQ=new T.Quaternion(),_mFoot=new V(),_mObsDir=new V(),_mTmpD=new V()
 let _lastCamFov=-1
 function motion(dt){
   if(actions.dead){
     const y=(missions?.active&&!missions.inCity?missions.world.floor:land.ground(pos.x,pos.z))+.021
     if(pos.y>y+.01){
       vel.y=Math.max(-48,vel.y-31*dt)
       const h=trace(eye(),down,1.05-vel.y*dt,.1,true)
       if(h){pos.y=Math.max(h.point.y+.024,y);vel.y=0}
       else pos.y=Math.max(y,pos.y+vel.y*dt)
     }
     return
   }
   if(launchBay.active){
     if(pressed('Space')){launchBay.resetOpen()}
     else{
       pos.set(deck.x,launchBay.platformWorldY+.018,deck.spawnZ)
       vel.setScalar(0);flying=false;landed=true
       yaw=damp(yaw,0,10,dt);pitch=damp(pitch,.025,8,dt)
       heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
       return
     }
   }
   const priorAir=flying||!landed,fall=vel.y,approachSpeed=Math.hypot(vel.x,vel.z)
   let side=touch.side||pad.side||(+pressed('KeyD')-pressed('KeyA')),forward=touch.forward||pad.forward||(+pressed('KeyW')-pressed('KeyS'))
   acro.update(dt,flying&&!diving)
   if(acro.name&&actions.busy)acro.cancel()
   if(acro.near)wallKick(side)
   const climb=+pressed('Space')-pressed('KeyC','ControlLeft')
   const look=+pressed('ArrowLeft')-pressed('ArrowRight')
   yaw+=look*dt*1.96+aero.reversal(dt)
   pitch=clamp(pitch+(+pressed('ArrowUp')-pressed('ArrowDown'))*dt*1.46,-1.43,1.43)
   // The approach pad and the tunnel share a centerline. Arm on foot,
   // including after flying in from the river or landing on the open pad.
   const onDeck=!flying&&Math.abs(pos.x-deck.x)<4.4&&pos.z<=deck.apron&&pos.z>deck.exit&&Math.abs(pos.y-deck.top-.17)<.22
   if(onDeck&&hitCount&&time>=nextPadCheck)checkPad()
   if(!onDeck||Math.cos(yaw)<.68||!padOpen)launchAssist=false
   else if(!launchAssist&&landed&&pos.z>deck.lift&&Math.cos(yaw)>.86&&checkPad()){
     launchAssist=true;hints=0
     notify(hintFor(launchTip,psLaunch,padLaunch),3.4)
   }
   // Straight sprint pulls a slightly off-axis landing onto the centerline.
   // Strafing, aiming and manual turns keep full control.
   const runIn=launchAssist&&landed&&forward>.1&&Math.cos(yaw)>.86&&pressed('ShiftLeft','ShiftRight')&&!actions.busy&&!rmb&&!lmb&&Math.abs(side)<.25&&!look
   // Load against planted boots. Cancelling either key cancels the impulse.
   if(!runIn||climb!==0)deckLoad=0
   if(runIn&&climb===0){
     deckLoad=Math.min(1,deckLoad+dt/.43)
     forward=0
     const center=clamp(Math.atan2(pos.x-deck.x,5),-.45,.45)
     yaw+=Math.atan2(Math.sin(center-yaw),Math.cos(center-yaw))*(1-Math.exp(-dt*12))
     pitch=damp(pitch,.025,7,dt)
     if(deckLoad>=1){
       flying=true;landed=launchAssist=false;preload=deckLoad=0
       forward=1;opening=1;launchAge=0
       vel.copy(direction(yaw,.125)).multiplyScalar(Math.min(kit.boost,54))
       pos.y+=.045
       aero.ignition(pos,heading,vel,suit?kit.color:null)
       notify('Airborne',.78)
     }
   }
   heading.copy(direction(yaw,pitch));lateral.set(Math.cos(yaw),0,-Math.sin(yaw))
   if(flying)preload=0
   const rolling=actions.state.action==='backroll'
   if(rolling&&!rollPulse&&actions.state.phase>.079){
     rollPulse=true
     fx.flash(eye(),kit.color,3.8,.12);shake=Math.max(shake,.047)
   }
   if(!rolling)rollPulse=false
   if(!avengerCtrl.canFly&&flying){flying=false;preload=0}
  if((climb>0||preload>0)&&!flying&&!rolling&&avengerCtrl.canFly){
     preload+=dt
     if(preload>=.115||!landed&&preload<.02){
       const pushed=landed&&!launchAssist
       actions.startAction('launch');flying=true;landed=false;vel.y=10;preload=0
       if(pushed)depart(forward)
       if(vel.y>0)pos.y+=.035
     }
   }
   if(isTonyHuman()){
     // Ordinary human Tony Stark cannot fly, hover, or activate thrusters without armor!
     flying=false;diving=false;preload=0;launchAssist=false
   }
   // Ranged attacks own the arms. Keep steering and the flight motor live.
   const fast=pressed('ShiftLeft','ShiftRight')&&(!actions.busy||actions.rangedFire)
   sprint=damp(sprint,+(!flying&&fast),10,dt)
   if(climb>0)diving=false
   const skid=pressed('AltLeft','AltRight')
   aero.update(dt,flying&&!diving,skid,vel)
   const burning=flying&&((fast&&!lockedOut&&!skid)||aero.dash)&&!diving
   if(!flying||diving||acro.name||actions.busy&&!actions.rangedFire) aero.levelBank(dt)
   else aero.steer(dt,burning&&!lmb,side||-look,-turn,vel.length())
   if(burning&&!forward&&!side&&!climb)forward=1
   aero.trim(dt,!forward&&!climb&&!side&&!burning&&!lmb&&!rmb&&!actions.busy,skid,vel,lateral,heading,flying&&!diving)
   if(!wasBoost&&burning&&!aero.dash&&opening<.6){
     aero.ignition(pos,heading,vel,suit?kit.color:null)
     fx.flash(pos.clone().addScaledVector(up,.6),0x78f0ff,4.2,.14)
     fx.wave(pos.clone().addScaledVector(up,.6),5.2)
   }
   wasBoost=burning
   power=clamp(power+(burning?-kit.charge:.245)*dt,0,1)
   if(suit===1&&flying&&!burning&&vel.length()>32)power=Math.min(1,power+.44*dt)
   const cMult=customization.getMultipliers()
   if(cMult.energyRegen>1)power=Math.min(1,power+(cMult.energyRegen-1)*.14*dt)
   if(power===0)lockedOut=true
   if(power>.28)lockedOut=false
   boost=damp(boost,+burning,burning?9:5,dt)
   turn=damp(turn,0,7,dt)
   bank=damp(bank,(turn-side*.39+look*.37)*(flying?1:.18),7,dt)
   let dest=direction(yaw,flying?pitch:0).multiplyScalar(forward).addScaledVector(lateral,side*.96)
   if(flying)dest.y+=climb*.93
   if(dest.lengthSq()>1)dest.normalize()
   const runSpd=isTonyHuman()?3.9:avengerCtrl.isCustomHero?(avengerCtrl.hero.runSpeed||kit.run):kit.run
   const sprSpd=isTonyHuman()?7.4:avengerCtrl.isCustomHero?(avengerCtrl.hero.sprintSpeed||kit.sprint):kit.sprint
   const speed=underwater?(burning?24.5:12.5):(flying?(burning?kit.boost:kit.cruise):(fast?sprSpd:runSpd)*(forward<0?.72:1))
   dest.multiplyScalar(speed)
   // Spread wings conserve forward speed. A turn, brake, landing or losing
   // forward input lets the pilot stop normally. No thrust is added at rest.
   wingCarry=false
   if(kit.carry&&flying&&!burning&&forward>0&&!climb&&!skid&&!diving&&!aero.busy&&!acro.name&&!gear.latched&&(!actions.busy||actions.rangedFire)){
     const extra=Math.min(kit.boost,vel.dot(heading))-kit.cruise
     if(extra>0){
       dest.addScaledVector(heading,extra*kit.carry)
       wingCarry=extra>3
     }
   }
   if(flying&&cMult.flightSpeed!==1)dest.multiplyScalar(cMult.flightSpeed)
   actions.move(dest,dt)
   if(gear.latched&&(!flying||diving||acro.name||actions.holding||actions.busy&&!actions.rangedFire))gear.release()
   if(ironmanCharge?.active||stormbreaker?.charging||mark50Nano?.hammerActive){
     // Target-based Assault / Stormbreaker / Mark 50 Hammer owns velocity; motion() still sweeps collision cleanly.
   }else if(diving)vel.set(0,-91,0)
   else if(flying){
     if(gear.latched){
       // Retain lateral momentum, allow steering around building corners.
       vel.lerp(dest,1-Math.exp(-dt*1.84))
       gear.pull(dt)
     }else if(!acro.move(dt,vel,dest)&&!aero.move(dt,vel,dest,burning)){
       if(boostLift>0&&climb>=0)dest.y=Math.max(dest.y,8.5*boostLift/.22)
       // Cushion high-speed vertical descent as the boots approach the ground so Iron Man flares into landing.
       if(!diving&&climb<0&&vel.y<-20){
         const mFloor=missions?.active&&!missions.inCity?missions.world.floor:null
         const gHit=trace(eye(),down,4.2,0,true)
         const gDist=gHit?gHit.distance-1.03:(mFloor!==null?pos.y-mFloor:Infinity)
         if(gDist>0&&gDist<2.8){
           const cushion=T.MathUtils.smoothstep(2.8-gDist,0,2.6)
           dest.y=Math.max(dest.y,-22+cushion*5)
         }
       }
       const isHeavy=suit===HULKBUSTER_SUIT
       const rate=underwater?3.2:(burning?(kit.throttle*(isHeavy?.78:1)):(dest.lengthSq()<.01?(isHeavy?5.2:6.6):(isHeavy?4.6:5.8)))
       vel.lerp(dest,1-Math.exp(-dt*rate))
       if(underwater&&Math.abs(climb)<.05&&Math.abs(forward)<.05){vel.y+=.85*dt}
     }
   }
   else{
     const isHeavy=suit===HULKBUSTER_SUIT
     // GTA V weighty human acceleration & deceleration for civilian Tony Stark (no instant starts/stops!)
     const isHuman=isTonyHuman()
     const stopping=isHuman&&dest.lengthSq()<.01
     const gDamp=isHuman?(stopping?10.5:7.2):(isHeavy?11:15)
     vel.x=damp(vel.x,dest.x,gDamp,dt);vel.z=damp(vel.z,dest.z,gDamp,dt)
     vel.y=Math.max(-68,vel.y-(isHeavy?38:34)*dt)
   }
   boostLift=Math.max(0,boostLift-dt)
   landed=false
   _mDelta.copy(vel).multiplyScalar(dt)
   const deltaLenSq=_mDelta.lengthSq()
   if(deltaLenSq>1e-10){
     const len=Math.sqrt(deltaLenSq)
     _mDir.copy(_mDelta).multiplyScalar(1/len)
     let impact
     // Three vertical samples keep the boots and torso out of intact floors (zero allocation).
     for(const y of [.39,.975,1.56]){
       _mRayO.set(pos.x,pos.y+y,pos.z)
       const check=trace(_mRayO,_mDir,len+.004,.38,false,true)
       if(check&&(!impact||impact.distance>check.distance))impact=check
     }
     // Passive contact must never call breakAt or erase a load-bearing cell.
     // The capsule still slides along the tangent even with boost held.
     if(!impact)pos.add(_mDelta)
     else{
       const moved=Math.max(0,impact.distance-.009)
       pos.addScaledVector(_mDir,moved)
       if(impact.normal.y>.7&&vel.y<0){
         landed=true
         if(climb<0||!flying){flying=false;if(vel.y< -17){shake=.11;sound.impact()}}
       }
       const n=impact.normal,into=Math.min(0,vel.dot(n))
       if(isTonyHuman()&&Math.abs(n.y)<.64&&-into>2.2){
         tonyWallBump=Math.min(1,(-into-1.8)/5.5)
       }
       vel.addScaledVector(n,-into)
       // Static friction on a rolling deck. Do not accumulate a sideways
       // component from gravity while the pilot has no movement input.
       if(impact.vessel&&landed&&!flying&&!side&&!forward&&vel.lengthSq()<.36)vel.setScalar(0)
       if(flying&&!diving&&into<0&&!impact.moving){
         acro.contact(n,vel,lateral,-into)
         if(acro.name&&Math.abs(n.y)>.39)acro.cancel()
         if(Math.abs(n.y)<.64){
           aero.collide()
           if(-into>8&&ramDelay<=0){
             if(impact.building)blocks.scuff?.(impact,-into,.38)
             fx.scuff(impact.point,_mDir)
             sound.impact(false,'scrape')
             shake=Math.max(shake,Math.min(.11,-into*.0014))
             ramDelay=.37;braceTimer=.191
             vel.addScaledVector(n,Math.min(-into*.13,9))
           }
           wallKick(side)
         }
       }
       _mSlide.copy(vel).multiplyScalar(dt*(1-Math.min(1,moved/len)))
       const slideSq=_mSlide.lengthSq()
       if(slideSq>.000001){
         const travel=Math.sqrt(slideSq)
         _mSlide.multiplyScalar(1/travel)
         let edge=null
         for(const y of [.39,.975,1.56]){
           _mRayO.set(pos.x,pos.y+y,pos.z)
           const hit=trace(_mRayO,_mSlide,travel,.38,false,true)
           if(hit&&(!edge||hit.distance<edge.distance))edge=hit
         }
         pos.addScaledVector(_mSlide,edge?Math.max(0,edge.distance-.008):travel)
       }
     }
   }
   // A resting boot can still be closer to a roof than the collision
   // margin while gravity moves it less than a millimetre per tick. Test
   // support directly, including the first frame of a backward step.
   if(!landed&&!flying&&!priorAir&&vel.y<=0&&vel.y> -1.05){
     _mRayO.set(pos.x,pos.y+.39,pos.z)
     const under=trace(_mRayO,down,.042,.38,false,true)
     if(under&&under.normal.y>.7){
       pos.y+=.029-under.distance
       vel.y=0;landed=true
     }
   }
   // Ground & zero-slide enforcement: feet NEVER sink under ground or drift/slide when stopped!
   if(landed&&!flying&&!forward&&!side){
     const vHorizSq=vel.x*vel.x+vel.z*vel.z
     if(vHorizSq<(isTonyHuman()?.16:.045)){vel.x=0;vel.z=0}
   }
   if(isTonyHuman()){
     const gFloor=missions?.active&&!missions.inCity?missions.world.floor:land.ground(pos.x,pos.z)
     if(pos.y<gFloor+.018){pos.y=gFloor+.018;if(vel.y<0)vel.y=0;landed=true}
   }
   if(carrier.hover(pos,vel)||invasion.reject(pos,vel)){
     flying=true;landed=diving=false;preload=deckLoad=0
     if(acro.name)acro.cancel()
   }
   // Authoritative per-mission solid floor, wall, ceiling & closed-door enforcement (prevents falling/clipping through Helicarrier!)
   if(missions?.active&&missions.world?.enforcePlayerBounds){
     const mb=missions.world.enforcePlayerBounds(pos,vel)
     if(mb?.landed){
       landed=true
       if(climb<=0||!flying)flying=false
     }
   }
   const missionFloor=missions?.active&&!missions.inCity?missions.world.floor:null
   const interiorFloor=interiors?.floorAt?.(pos)??null
   const inWaterZone=missionFloor===null&&land.ground.isWater(pos.x,pos.z)&&!districts.isLand(pos.x,pos.z)
   let floor=interiorFloor??missionFloor??land.ground(pos.x,pos.z)
   if(!Number.isFinite(floor))floor=0
   if(!Number.isFinite(pos.y)){pos.y=floor+.05;vel.y=0}
   wasUnderwater=underwater
   underwater=inWaterZone&&pos.y<floor-.15
   if(underwater!==wasUnderwater){
     fx.wash(new V(pos.x,floor,pos.z),0x7ceeff,.72,false)
     underwaterWorld.spawnBubbles(pos,12)
     sound.impact(false)
   }
   if(inWaterZone){
     const seaFloor=floor+underwaterWorld.seaFloorOffset
     if(diving&&pos.y<=floor+.05){diving=false;vel.y=Math.max(vel.y*.32,-16);fx.wash(new V(pos.x,floor,pos.z),0x7ceeff,.95,false)}
     if(pos.y<seaFloor+.02){pos.y=seaFloor+.02;vel.y=Math.max(0,vel.y);landed=climb<=0}
     if(underwater){flying=true;landed=false}
   }else{
     if(diving&&(landed||pos.y<=floor+.03)){
       diving=false;vel.setScalar(0);pos.y=Math.max(floor+.08,pos.y)
       const p=eye(),r=12*kit.damage
       if(breakAt(p,r,down.clone()))debris.hit(p,up,1.7,true)
       actions.startAction('slam')
       if(actions.incidents.active)actions.incidents.area(p,r,100*kit.damage,down,'slam')
       fx.wave(p,r);fx.hit(p,up,2);sound.impact(true)
       shake=.32;glare=1;shockCD=3.6;flying=true
       floor=missionFloor??land.ground(pos.x,pos.z)
     }
     if(pos.y<floor-.12){pos.y=floor+.03;vel.y=Math.max(0,vel.y)}
     if(pos.y<=floor+.025){
       if(vel.y< -14&&missionFloor===null&&city.ground(pos.x,pos.z)===0){shake=.09;sound.impact()}
       pos.y=floor+.021;vel.y=Math.max(0,vel.y)
       if(climb<=0||rolling||preload>0){flying=false;landed=true}
     }
   }
   if(pos.y>CEILING){pos.y=CEILING;vel.y=Math.min(0,vel.y)}
   const maxX=(!missions?.active&&!invasion?.active)?2250:895
   if((!missions?.active||missions.inCity)&&(Math.abs(pos.x)>maxX||pos.z>895||pos.z< -1311)){
     pos.x=clamp(pos.x,-maxX,maxX);pos.z=clamp(pos.z,-1311,895)
     notify('City limits   /   R to return',1.4)
   }
   aim=damp(aim,+rmb,13,dt)
   const raised=((lmb||rmb||queuedShot)&&actions.canFire)||(rupture&&rupture.age<.5)
   fire=damp(fire,raised?1:0,raised?42:9,dt)
   landing=damp(landing,0,4.5,dt)
   if(landed&&priorAir&&fall<-2.5){
     if(fall< -8)alarm(pos,clamp(11-fall*.61,16,42))
     if(suit===2&&fall< -17){
       fx.wave(pos,11);sound.combat('absorb')
       actions.incidents.area(pos,9,28,up)
       city.gust(pos,10)
     }
     landing=clamp(-fall*.085,.35,1)
     boostLift=0
     if(!diving)fx.wash(pos,kit.color,.25+.71*landing,true)
   }
   // A shallow, fast arrival transfers momentum into a two-foot skid.
   // Pick the leading leg from lateral travel and keep it through recovery.
   const glideAllowed=actions.state.action==='idle'&&!lmb&&!rmb&&!diving
   if(priorAir&&landed&&!flying&&fall< -3&&approachSpeed>11&&glideAllowed){
     glideAge=0;glideSide=vel.dot(lateral)<-.7?-1:1
     shake=Math.max(shake,.063);alarm(pos,16)
   }
   let setup=0
   if(flying&&fall< -4&&approachSpeed>11&&glideAllowed){
     const dist=-fall*.345
     const floorHit=trace(eye(),down,dist+1.04,0,true)
     const gDist=floorHit&&floorHit.normal.y>.65?floorHit.distance-1.03:(missionFloor!==null?pos.y-missionFloor:Infinity)
     if(gDist>=0&&gDist<dist)setup=1-T.MathUtils.smoothstep(gDist,0,dist)
   }
   glidePrep=damp(glidePrep,setup,setup>glidePrep?22:14,dt)
   if(!glideAllowed||!landed||flying||climb>0)glideAge=2
   glideAge+=dt
   const driving=forward||side
   const skidWeight=1-T.MathUtils.smoothstep(glideAge,driving?.12:.31,driving?.339:.652)
   glidePose=damp(glidePose,skidWeight,skidWeight>glidePose?33:glideAllowed?18:35,dt)
   // C or free fall can end in a planted landing. Brief impact absorption plays
   // before directional movement interrupts the pose.
   if(landed&&!flying&&priorAir&&fall<-12&&Math.hypot(vel.x,vel.z)<9.5&&actions.state.action==='idle'&&climb<=0){
     impactAge=0;shake=Math.max(shake,.095)
     fx.shatter(pos.clone().addScaledVector(up,.17),up)
   }
   impactAge+=dt
   const moveInterrupt=(side||forward)&&impactAge>=.16
   const interrupt=!landed||flying||moveInterrupt||climb>0||preload||actions.state.action!=='idle'||lmb||rmb
   if(interrupt)impactAge=2
   const plant=T.MathUtils.smoothstep(impactAge,0,.117)*(1-T.MathUtils.smoothstep(impactAge,.41,.921))
   kneel=interrupt?damp(kneel,0,32,dt):plant
   let reach=0
   if((flying||!landed)&&!diving&&vel.y< -4.5&&approachSpeed<6&&!forward&&!side&&actions.state.action==='idle'){
     const dist=Math.max(2.2,-vel.y*.34)
     const ground=trace(eye(),down,dist+1.04,0,true)
     const gDist=ground&&ground.normal.y>.65?ground.distance-1.03:(missionFloor!==null?pos.y-missionFloor:Infinity)
     if(gDist>=0&&gDist<dist){
       const speedW=T.MathUtils.smoothstep(-vel.y,4.5,13)*(1-T.MathUtils.smoothstep(approachSpeed,3.5,6))
       reach=(1-T.MathUtils.smoothstep(gDist,0,dist))*speedW
     }
   }
   flare=damp(flare,reach,reach>flare?25:14,dt)
   const current=vel.length()
   braceTimer=Math.max(0,braceTimer-dt)
   const braced=braceTimer>0
   // The wings bleed speed in level flight. Do not interpret that drag
   // as an air brake while W is still held or the pilot pitches up.
   const trim=braced||wingCarry
   braking=damp(braking,trim?0:clamp((lastSpeed-current)/dt/160,0,1),trim?24:7,dt)
   strafe=damp(strafe,side,9,dt);lastSpeed=current
   shotDelay-=dt;ramDelay-=dt;shockCD-=dt;ramTargetCD-=dt
   if(burning&&actions.incidents.active&&ramTargetCD<=0&&current>33){
     const n=actions.incidents.area(eye(),2.15,78*kit.damage,heading,'ram')
     if(n){ramTargetCD=.23;fx.wave(eye(),3.2);sound.combat('hit');shake=.13}
   }
 }
 function pose(dt){
   hero.root.position.copy(pos);hero.root.rotation.y=yaw
   if(mode==='home'){
     hero.root.position.set(0,.028,0)
     hero.root.rotation.y=displayYaw+.045*Math.sin(time*.47)+.18*poseFlash
     if(suitTime>=0){
       suitTime+=dt
       while(latchIndex<latches.length&&suitTime>=latches[latchIndex])sound.latch(latchIndex++)
       if(suitTime>=assemblyDuration)lockSuit()
     }
     hero.update(dt,{time,suit,showcase:true,inspection:zoom,fly:1,assembly:suitTime})
     return
   }
   // Arm the wrist before emitting the bolt. Keep a short tap until contact.
   if((lmb||queuedShot)&&!rmb&&shotDelay<=0&&actions.canFire&&!winding&&mode==='play'){
     sound.prime(hand%2);actions.startAction('pulse');winding=queuedShot=true;shotDelay=.051
   }
   tracking=damp(tracking,+launchAssist,launchAssist?6:3.7,dt)
   opening=Math.max(0,opening-dt*1.52)
   launchAge=Math.min(5,launchAge+dt)
   const clearRun=flying&&vel.z< -16&&Math.abs(pos.x-deck.x)<4.4&&pos.y>deck.top&&pos.y<deck.top+8.9&&launchAge<2.6
   const funnel=clearRun?T.MathUtils.smoothstep(pos.z,deck.exit-5,deck.exit+61)*T.MathUtils.smoothstep(launchAge,.12,.362):0
   launchChase=damp(launchChase,funnel,funnel>launchChase?14:7.8,dt)
   const gate=deck.exit-pos.z
   const aperture=clearRun&&Math.cos(yaw)>.86?T.MathUtils.smoothstep(gate,-18,6)*(1-T.MathUtils.smoothstep(gate,8,55)):0
   scene.userData.inTunnel=Math.abs(pos.x-deck.x)<4.4&&pos.y>=deck.top-1&&pos.y<deck.top+8.9&&pos.z>deck.exit+10&&pos.z<deck.end
   scene.userData.sunAdapt=damp(scene.userData.sunAdapt||0,aperture,aperture>.05?17:6,dt)
   let contactSoon=braceTimer>0&&flying
   if(!contactSoon&&wasBoost&&vel.lengthSq()>32*32){
     _mObsDir.copy(vel).normalize()
     const obstacle=blocks.ray(eye(),_mObsDir,vel.length()*.15+.48,.24)
     contactSoon=!!obstacle&&obstacle.normal.dot(_mObsDir)<-.28
   }
   brace=damp(brace,+contactSoon,contactSoon?25:10,dt)
   const run=clamp(Math.hypot(vel.x,vel.z)/7,0,1)
   const spd=vel.length()
   const velPitch=spd>.5?Math.asin(clamp(vel.y/spd,-1,1)):0
   const actualPitch=spd>1.5?T.MathUtils.lerp(pitch,velPitch,T.MathUtils.smoothstep(spd,1.5,6)):pitch
   const ready=tracking*(1-T.MathUtils.smoothstep(vel.length(),.2,6)*(1-sprint))*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,2,9))
   const windup=0
   const runwayBound=0
   const cover=tracking*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,32,49))
   roofTone=cover
   const flatSpeed=Math.hypot(vel.x,vel.z)
   const ranged=['idle','pulse','beam','flame'].includes(actions.state.action)
   const freeFlight=flying&&!acro.name&&!aero.busy&&aero.drift<.15&&(!actions.busy||ranged)
   const freeLook=freeFlight&&flatSpeed>5
   const desiredYaw=freeLook?Math.atan2(-vel.dot(lateral),-vel.x*Math.sin(yaw)-vel.z*Math.cos(yaw)):0
   if(!flying||flatSpeed<1)flightAngle=0
   else flightAngle+=Math.atan2(Math.sin(desiredYaw-flightAngle),Math.cos(desiredYaw-flightAngle))*(1-Math.exp(-dt*12))
   flightAngle=Math.atan2(Math.sin(flightAngle),Math.cos(flightAngle))
   const circuit=acro.name==='Vertical loop',screw=acro.name==='Corkscrew'
   aero.front.move(dt,pos,heading)
   const chargeBoost=(ironmanCharge?.charging||stormbreaker?.charging)?1:0
   hero.update(dt,{time,transport:port.carry,deckLoad,deckAge:launchAge,kneel,flare,skate:glidePose,skateSide:glideSide,skatePrep:glidePrep,ready,windup,runwayBound,launchChase,
     glideWing:clearRun?T.MathUtils.smoothstep(launchAge,.04,.22)*(1-T.MathUtils.smoothstep(gate,8,66))*
       (1-.764*T.MathUtils.smoothstep(launchAge,.27,.54)*(1-T.MathUtils.smoothstep(gate,-64,-16))):0,
     cover,ignition:Math.max(opening,chargeBoost),chargeLift:Math.max(deckLoad*.62,Math.min(1,preload/.105)),arrest:aero.settle,brakeAge:aero.phase,carve:aero.carve,slip:aero.slip,surge:Math.max(aero.front.gain,chargeBoost),speed:vel.length(),
     shotDelay,winding,twinPulse:suit===11&&((winding?hand+1:hand)%3===0),shieldLife:gear.shieldLife,tetherTarget:gear.target,pathPitch:freeFlight&&ranged?actualPitch:undefined,sightPitch:pitch,
      pathYaw:flightAngle,loop:acro.loop,cork:acro.cork,wallKick:acro.kick,liftBurst:boostLift/.22,
     run:landed?run:0,fly:+(flying||chargeBoost),boost:Math.max(boost,chargeBoost),bank,aim,fire,pitch:circuit||screw?0:fire>.1||['chest','salvo','beam','flame'].includes(actions.state.action)?pitch:actualPitch,suit,
     chargePose:ironmanCharge?.pose||null,
     nanoPose:(suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)?mark50Nano?.getPoseOverride?.():null,
     ...actions.state,breach:brace,grounded:landed,sprint,turn,vy:vel.y,hand:winding?hand%2:Math.max(0,hand-1)%2,
     strafe,brake:braking,land:Math.max(landing,preload*.36*8),drift:aero.drift,roll:aero.roll,flip:aero.flip,spring:aero.rebound,dive:+diving,vertical:clamp(vel.y/20,-1,1)})
   if(preload>0){
     for(const foot of hero.feet){
       const sole=foot.getWorldPosition(_mFoot);sole.y+=.076
       fx.flash(sole,kit.color,.52+5.1*preload,.061)
     }
   }
   if(mode!=='home')contact()
   scuff-=dt
   if(glideAge<.32&&scuff<=0&&vel.lengthSq()>6){
     scuff=.042
     fx.scuff(hero.feet[glideSide>0?0:1].getWorldPosition(new V()),vel)
   }
 }
 function moveIsRanged(action){return ['pulse','beam','chest','salvo','flame','sweep','fracture','lift','carry','throw','airdrop'].includes(action)}
 function cameraFrame(dt){
   if(mode==='home'){
     zoom=damp(zoom,zoomTarget,8,dt);poseFlash=damp(poseFlash,0,5,dt)
     bay.update(camera,time,zoom,dt)
     return
   }else{
     const skill=actions.state,core=skill.action==='chest'?Math.sin(skill.phase*Math.PI):0
     const fight=skill.stance
     const sweepView=skill.action==='sweep'?T.MathUtils.smoothstep(skill.phase,.11,.38)*(1-T.MathUtils.smoothstep(skill.phase,.722,1)):0
     rollView=damp(rollView,skill.action==='backroll'?Math.sin(skill.phase*Math.PI):0,11,dt)
     if(skill.action==='airdrop')dropView=skill.phase*.94
     else dropView=Math.min(2,dropView+dt*(lmb||rmb||!flying||skill.action!=='idle'?3:1))
     const arch=T.MathUtils.smoothstep(dropView,.071,.572)*(1-T.MathUtils.smoothstep(dropView,1.035,1.54))
     const follow=T.MathUtils.smoothstep(dropView,.43,.814)
     if(['punch','cross','kick','uppercut','parry','block'].includes(skill.action))orbitHold=.52
     orbitHold-=dt
     const orbitWant=orbitHold>0&&!lmb&&!rmb&&!flying&&!moveIsRanged(skill.action)
     orbit=damp(orbit,+orbitWant,orbitWant?8:10,dt)
     const pushIn=tracking*sprint*T.MathUtils.smoothstep(deck.spawnZ-pos.z,8,31)
     const focusDrop=(1-fight)*(1-Math.max(aim,fire))*(1-orbit)*Math.max(kneel,.52*flare)
     plantView=damp(plantView,Math.max(0,focusDrop),focusDrop>plantView?10:13,dt)
     // Move into the over-shoulder view only after coasting to a stop.
     // Keep the entire visor-to-boots silhouette between the HUD corners.
     const idleAir=+(flying&&!diving&&!lmb&&!rmb&&skill.action==='idle'&&!aero.label)
     const focus=idleAir*(1-T.MathUtils.smoothstep(vel.length(),2,19))*(1-fight)*(1-arch)
     hoverView=damp(hoverView,focus,focus>hoverView?3.7:8,dt)
     const slideView=aero.carve*(1-aim)*(1-orbit),glide=slideView*(1-boost)
     // Track the last strides through the aperture. Release the narrow
     // lens as the feet clear the deck or the player aims.
     const runwayLens=pushIn*(1-aim)*(1-orbit)
     const tunnel=launchChase*(1-aim)*(1-orbit)*(1-fire)
     const desired=61-2.79*tunnel-8.95*runwayLens-4*glide+5.8*aero.front.gain-8*plantView-6*tracking+8*opening+boost*10+(ironmanCharge?.charging?10:stormbreaker?.charging?8:ironmanCharge?.state==='prep'?-4:0)-aim*14+fight*3-core*7+aero.drift*6+Math.sin(aero.flip*.5)**2*6+Math.min(3,vel.length()*.066)
     camera.fov=damp(camera.fov,desired,6,dt)
     const chase=boost*(1-tracking)*(1-aim)*(1-orbit)
     const hbCam=suit===HULKBUSTER_SUIT?1:0
     const humanCam=isTonyHuman()?1:0
     const humanSpdNorm=humanCam?Math.min(1,vel.length()/7.4):0
     if(humanCam)camera.fov=damp(camera.fov,54+5.5*humanSpdNorm,5.5,dt)
     const wantDist=humanCam?(3.25+.65*humanSpdNorm):(4.4+2.15*hbCam+1.17*tunnel+.39*opening+1.49*sweepView+.47*rollView-.493*glidePose-.97*hoverView-1.82*glide-.873*chase-1.19*tracking-.424*pushIn-.45*boost-1.45*aim+fight*.75+core*.48+(actions.holding?1.18:0)+Math.min(.95,vel.length()*.022)*(1-tracking))
     camDist=damp(camDist,wantDist,humanCam?5.2:6,dt)
     const wantOff=humanCam?.42:(.79*(1-sweepView)*(1-tracking)+.35*hbCam+.168*hoverView-.73*glide-.24*aero.slip*(1-aim)+aim*.13-.74*boost-.34*fight+.68*core)
     offset=damp(offset,wantOff,humanCam?5.5:6,dt)
     _mBase.copy(pos).addScaledVector(up,1.34+.82*hbCam+.174*opening*opening)
     _mVert.crossVectors(lateral,heading)
     _mBase.y-=.526*rollView+.388*glidePose+.393*hoverView+.186*glide+.223*chase+.436*tracking+.04*opening-.17*pushIn+.37*plantView
     _mBase.y+=.331*tunnel
     _mBase.y+=.32*sweepView+.39*fight+(actions.holding?.39:0)+Math.min(.018,vel.length()*.0015)*-Math.cos(4*Math.PI*(hero.stridePhase-.094))*(landed&&!actions.busy?1:0)
     const rise=.113*tracking*(1-Math.max(aim,fire))*(1-T.MathUtils.smoothstep(deck.spawnZ-pos.z,1,14))
     _mDelta.copy(heading).multiplyScalar(-camDist-.46*tunnel+.45*opening*(1-tracking)).addScaledVector(lateral,offset).addScaledVector(_mVert,.48+boost*.16+rise*camDist)
     // Track a vertical landing over the leading shoulder. This uses
     // the same wall sweep as flight and returns to aim on any action.
     if(plantView>.001){
       _mClose.copy(direction(yaw,-.035)).multiplyScalar(-2.11).addScaledVector(lateral,1.98)
       _mDelta.lerp(_mClose,plantView)
     }
     // Track both silhouettes for melee, moving the camera to the flank.
     // Re-use the regular wall sweep and return to the reticle when aiming.
     if(orbit>.001){
       const angle=orbit*1.04
       _mClose.copy(direction(yaw,-.084)).multiplyScalar(-4.05*Math.cos(angle))
       _mClose.addScaledVector(lateral,3.54*Math.sin(angle)+.44);_mClose.y+=.39
       _mDelta.lerp(_mClose,Math.min(1,orbit*2.15))
     }
     if(arch>0){
       _mClose.copy(direction(yaw,0)).multiplyScalar(-3.04+follow*1.6).addScaledVector(lateral,4.14)
       _mClose.y=6.05*arch+follow*1.41
       _mDelta.lerp(_mClose,arch)
     }
     // Side dolly follows a full loop without flipping the horizon.
     const pass=acro.name==='Vertical loop'?Math.sin(acro.phase*Math.PI)**2:0
     if(pass){
       _mClose.copy(direction(yaw,0)).multiplyScalar(-3).addScaledVector(lateral,11.8)
       _mClose.y=1.48
       _mDelta.lerp(_mClose,pass)
     }
     // Smooth cinematic front-left wrist activation camera showing Tony's face & supplied wristband
     const wCam=tonyArmor?.wristCameraWeight||0
     if(wCam>.001){
       _mClose.copy(direction(yaw,0)).multiplyScalar(2.15).addScaledVector(lateral,-1.32)
       _mClose.y=0.22
       _mDelta.lerp(_mClose,wCam)
     }
     const len=_mDelta.length();_mDelta.multiplyScalar(1/(len||1))
     const wall=trace(_mBase,_mDelta,len,.18,true)
     const wantD=(wall&&!wall.moving)?Math.max(.18,wall.distance-.08):len
     camWallDist=wantD<camWallDist?damp(camWallDist,wantD,26,dt):damp(camWallDist,wantD,10,dt)
     const d=Math.min(len,camWallDist)
     camera.position.copy(_mBase).addScaledVector(_mDelta,d)
     const camInWater=(!missions?.active||missions.inCity)&&land.ground.isWater(camera.position.x,camera.position.z)&&!districts.isLand(camera.position.x,camera.position.z)
     const camFloor=missions?.active&&!missions.inCity?missions.world.floor:(land.ground(camera.position.x,camera.position.z)+(camInWater?underwaterWorld.seaFloorOffset:0))
     camera.position.y=Math.max(camera.position.y,camFloor+.21)
     hero.root.visible=d>.78
     camera.rotation.set(pitch-rise-0.0405*runwayLens+shake*Math.sin(shakeTime*83)*.047,yaw,bank*(.13+aero.drift*.27)-.26*aero.slip*(1-aim)+.062*Math.sin(aero.roll)+shake*Math.cos(shakeTime*95)*.045,'YXZ')
     if(wCam>.001){
       _mSavedQ.copy(camera.quaternion)
       _mCamTgt.set(pos.x,pos.y+1.46,pos.z)
       camera.lookAt(_mCamTgt)
       camera.quaternion.slerp(_mSavedQ,1-wCam)
     }
     if(pass>.001){
       _mSavedQ.copy(camera.quaternion)
       camera.lookAt(eye())
       camera.quaternion.slerp(_mSavedQ,1-Math.min(1,pass*3.4))
     }
     if(plantView>.001){
       _mSavedQ.copy(camera.quaternion)
       _mCamTgt.copy(pos).addScaledVector(up,.646).addScaledVector(heading,.286)
       camera.lookAt(_mCamTgt)
       camera.quaternion.slerp(_mSavedQ,1-plantView)
     }
     if(arch>0){
       _mSavedQ.copy(camera.quaternion)
       _mCamTgt.copy(eye()).addScaledVector(_mTmpD.copy(direction(yaw,0)),1.81+1.23*follow)
       _mCamTgt.y-=1.95*T.MathUtils.smoothstep(dropView,.336,.598)+2.26*follow
       camera.lookAt(_mCamTgt)
       camera.quaternion.slerp(_mSavedQ,1-arch)
     }
     if(orbit>.001){
       _mSavedQ.copy(camera.quaternion)
       _mCamTgt.copy(eye()).addScaledVector(_mTmpD.copy(direction(yaw,0)),.91)
       camera.lookAt(_mCamTgt)
       camera.quaternion.slerp(_mSavedQ,1-orbit)
     }
   }
   if(Math.abs(camera.fov-_lastCamFov)>.01){_lastCamFov=camera.fov;camera.updateProjectionMatrix()}
   camera.updateMatrixWorld()
 }
 function activateRift(dt){
   ruptureCD-=dt
   if(!rupture)return
   const r=rupture
   r.age+=dt
   if(r.age<.31){
     for(const palm of hero.palms)fx.flash(palm.getWorldPosition(new V()),0xffbd63,1.4+r.age*4,.075)
     return
   }
   if(!r.hit){
     r.hit=actions.aimTrace(camera.position,heading,370,0,true)
     const target=r.hit?.point??eye().addScaledVector(heading,370)
     for(const palm of hero.palms)fx.shot(palm.getWorldPosition(new V()),target,false)
     if(!r.hit){rupture=null;ruptureCD=.6;return}
     r.dir=heading.clone()
     fx.hit(target,r.hit.normal,2.7);fx.wave(target,17)
     debris.hit(target,r.hit.normal,1.65,true)
     alarm(target,56)
     if(r.hit.building)city.gust(target,25)
     shake=.185;glare=.53;sound.impact(true)
     if(actions.incidents.active)actions.incidents.area(target,14,135*kit.damage,r.dir,'fracture')
     if(!r.hit.building){breakAt(target,13*kit.damage,r.dir);rupture=null;return}
   }
   if(r.age>=.31+r.stage*.095){
     const removed=blocks.damage(r.hit.point,6+r.stage*11,r.dir,r.hit,true)
     if(removed){view.shadow();hitCount+=removed;shake=Math.max(shake,.066)}
     if(++r.stage>=8)rupture=null
   }
 }
 function shoot(){
   if(isTonyHuman()||!actions.canFire){winding=queuedShot=false;fx.laserTo(null);return}
   if(!rmb)fx.laserTo(null)
   if(!rmb&&(!winding||shotDelay>0))return
   const isMark1=suit===MARK1_SUIT
   const isWarMachine=suit===WARMACHINE_SUIT
   const isHulkbuster=suit===HULKBUSTER_SUIT
   const rotary=rmb&&(suit===26||isWarMachine),orb=(!rmb&&suit===26)||(rmb&&isMark1)
   if(rotary){fx.laserTo(null);if(shotDelay>0)return}
   if(orb&&rmb&&shotDelay>0)return
   const laser=rmb&&!rotary&&!orb
   const maxSight=isMark1&&!rmb?58:(invasion.active?1560:680)
   const {sight,target:aimPt}=computeAimTarget(maxSight)
   const end=aimPt.clone()
   const emitter=rotary?(hero.spine.getObjectByName('cascade')||hero.spine):orb&&!isMark1?hero.limbs[hand%2].elbow.getObjectByName('bracer'):null
   const a=isWarMachine&&rotary
     ?hero.spine.localToWorld(new V(.28,.34,-.16))
     :isHulkbuster&&laser
       ?pos.clone().addScaledVector(up,2.22).addScaledVector(heading,.58)
       :laser
         ?hero.palms[0].getWorldPosition(new V()).lerp(hero.palms[1].getWorldPosition(new V()),.5)
         :emitter?emitter.localToWorld(new V(0,0,rotary?-.34:0)):hero.palms[hand%2].getWorldPosition(new V())
   const d=end.clone().sub(a).normalize()
   if(orb){
     const dmgMul=isMark1?1.5:1
     const col=isMark1?0xff7a22:kit.color
     if(!projectiles.launch(a,end,kit.damage*dmgMul,col))return
     sound.combat('orb');fx.flash(a,col,isMark1?2.1:1.55,.09)
     if(isMark1)shake=Math.max(shake,.055)
     hand++;winding=queuedShot=false;shotDelay=isMark1?.52:.46
     return
   }
   let hit=actions.aimTrace(a,d,a.distanceTo(end)+.5,sight?.enemy?.09:0,true)
   // Keep the exact picked point on thin grazing surfaces even if the second
   // (wrist) ray rounds past it. Real cover in front of the wrist still wins.
   if(sight?.unit&&!hit)hit=sight
   const target=hit?.point??end
   if(laser){
     fx.laserTo(target)
     if(isHulkbuster&&shotDelay<=0)fx.flash(a,0x7ef4ff,2.2,.1)
   }else if(rotary){
     projectiles.volley(a,target,hit?.normal,isWarMachine?0xffaa44:kit.color,!!hit,emitter)
     if(isWarMachine&&hand%6===0){
       projectiles.launch(hero.spine.localToWorld(new V(-.26,.34,-.14)),target,kit.damage*1.2,0xff2620)
     }
   }else if(isMark1){
     // Dual Wrist Flamethrowers: roaring continuous fire streams from both wrists!
     fx.shot(a,target,false)
     fx.shot(hero.palms[(hand+1)%2].getWorldPosition(new V()),target,false)
     fx.flash(a,0xff6a18,1.5,.09)
   }else if(isHulkbuster){
     // Heavy Repulsor Cannons: massive cyan-white blast + shockwave
     fx.shot(a,target,false)
     fx.flash(a,0x7ef4ff,1.9,.09)
   }else{
     fx.shot(a,target,false)
     if(underwater)underwaterWorld.spawnBubbles(a,5)
     if(isWarMachine)fx.flash(a,0xffb454,.85,.05)
   }
   if(shotDelay>0)return
   hand++
   winding=queuedShot=false
   const twin=suit===11&&!laser&&hand%3===0
   if(twin)fx.shot(hero.palms[hand%2].getWorldPosition(new V()),target,false)
   if(rotary){
     sound.combat('cascade')
     fx.flash(a,isWarMachine?0xffaa44:kit.color,.68,.069)
   }else sound.shot(laser||isMark1,(hand-1)%2,a.distanceTo(target))
   const dmgScale=isHulkbuster?(laser?1.65:1.85):isMark1?0.78:isWarMachine&&!rotary?0.62:1
   const radScale=isHulkbuster?(laser?1.45:1.6):isMark1?1.15:isWarMachine&&!rotary?0.7:1
   if(hit?.enemy){
     actions.incidents.damage(hit.enemy,(rotary?10:twin?50:laser?12:25)*kit.damage*dmgScale,d,laser?'beam':'pulse',target)
     fx.hit(target,hit.normal,isHulkbuster?.42:.24);fx.flash(target,isMark1?0xff6a18:kit.color,isHulkbuster?1.8:1.05,.08);sound.combat('hit')
     if(isHulkbuster&&(!laser||hand%4===0))fx.wave(target,laser?5.5:7.5)
     shake=Math.max(shake,isHulkbuster?.085:laser?.009:.044)
   }else if(hit){
     const hitRadius=laser?(1.65*kit.damage*radScale):((rotary?2.45:twin?6.7:3.88)*kit.damage*radScale)
     if(breakAt(target,hitRadius,d,laser,'',hit))debris.hit(target,hit.normal,isHulkbuster?1.6:laser?.88:1.1)
     fx.hit(target,hit.normal,isHulkbuster?1.4:laser?.8:1,laser)
     if(isMark1)fx.flash(target,0xff6a18,1.5,.1)
     if(isHulkbuster&&(!laser||hand%4===0))fx.wave(target,laser?5.5:7.5)
     sound.impact()
     shake=Math.max(shake,isHulkbuster?.075:laser?.009:.037)
   }
   shotDelay=(isMark1?.085:isWarMachine?(rotary?.068:.075):isHulkbuster?(laser?.085:.34):(rotary?.073:laser?.092:.151))*customization.getMultipliers().fireDelayScale
 }
 function setText(el,text){
   const next=String(text)
   if(el.textContent!==next)el.textContent=next
 }
 function hud(dt){
   hints-=dt;notice-=dt
   const status=by('status')
   if(notice<=0||(!launchAssist&&[launchTip,padLaunch,psLaunch].includes(status.textContent))||(flying&&[jumpTip,padJump,psJump].includes(status.textContent)))setText(status,'')
   manual.update(dt,acro.name||aero.label||(glidePose>.45?'Skid':''),flying&&!diving,landed&&!flying)
   by('hints').style.opacity=!manual.pinned&&hints>0&&!course.active&&!launchAssist?1:0
   setText(by('km'),Math.round(vel.length()*3.6))
   setText(by('alt'),Math.round(Math.max(0,pos.y+5)))
   by('charge').style.transform='scaleX('+power+')'
   by('charge').style.background=lockedOut?'#ff7626':''
   const stormLabel=suit===STORMBREAKER_SUIT&&stormbreaker.active?(stormbreaker.state==='heavy_lightning'?'Thunder strike':'Stormbreaker'):null
   setText(by('stance'),(stormLabel||acro.name||aero.label||actions.label||(gear.latched?'Tether':null)||(underwater?'Underwater':null)||(glidePose>.45?'Skid':null)||(diving?'Diving':flying?(wingCarry?'Glide':boost>.36?'Boost':vel.length()>3?'Flight':'Hover'):(landed?'Ground':'Free fall'))).toUpperCase())
   by('pulse').classList.toggle('hot',lmb&&!rmb);by('laser').classList.toggle('hot',rmb)
   by('burst').classList.toggle('hot',shockCD>3.12)
   setText(by('burst').lastElementChild,shockCD>0?shockCD.toFixed(1):'Q')
   by('rift').classList.toggle('hot',!!rupture)
   setText(by('rift').lastElementChild,ruptureCD>0?ruptureCD.toFixed(1):'X')
   if(suit===STORMBREAKER_SUIT){
     const sb=by('stormSkill'),tb=by('touchStorm')
     const hb=by('thunderSkill'),thb=by('touchThunder')
     const st=stormbreaker.state
     const throwActive=['drawing','holding','preparing','throwing','flight','hitting','returning'].includes(st)
     const throwLbl=st==='flight'?'REC':st==='returning'?'RET':stormbreaker.throwCooldown>0?stormbreaker.throwCooldown.toFixed(1):'TAB'
     if(sb){sb.classList.toggle('hot',throwActive);setText(sb.lastElementChild,throwLbl)}
     if(tb){tb.classList.toggle('charged',throwActive);setText(tb.lastElementChild,throwLbl==='TAB'?'Storm':throwLbl)}
     const heavyActive=st==='heavy_lightning'
     const heavyLbl=heavyActive?'BOLT':stormbreaker.heavyCooldown>0?stormbreaker.heavyCooldown.toFixed(1):'CAPS'
     if(hb){hb.classList.toggle('hot',heavyActive);setText(hb.lastElementChild,heavyLbl)}
     if(thb){thb.classList.toggle('charged',heavyActive);setText(thb.lastElementChild,heavyLbl==='CAPS'?'Thunder':heavyLbl)}
   }
   scene.userData.speedLines=boost*boost;by('flash').style.opacity=glare
   const ret=by('reticle')
   const retVis=(1-plantView)*(1-orbit)*(1-tracking*(1-Math.max(aim,fire)))
   if(retVis>0.01&&mode==='play'){
     const {sight:retSight,target:retWorld}=computeAimTarget(680)
     _aimProj.copy(retWorld).project(camera)
     if(_aimProj.z<1&&Number.isFinite(_aimProj.x+_aimProj.y)){
       const rx=clamp(50+_aimProj.x*50,4,96),ry=clamp(50-_aimProj.y*50,4,96)
       const dScale=retSight?clamp(1.12-retSight.distance*0.0012,0.82,1.12):1
       ret.style.left=rx+'%'
       ret.style.top=ry+'%'
       ret.style.opacity=String(retVis)
       ret.style.transform='translate(-50%,-50%) scale('+((1-.34*aim)*dScale)+')'
     }else{
       ret.style.opacity='0'
     }
   }else{
     ret.style.opacity='0'
   }
 }
 const meter=by('meter19')
 let msTotal=0,frames=0
 const perfQuery=new URLSearchParams(location.search)
 const perfMode=perfQuery.get('perf')==='1'
 meter.hidden=perfQuery.get('fps')!=='1'&&!perfMode&&!model.video.meter
 let recovery=0,lastVideo=''
 const gpuProbe=probeGpuCapabilities()
 let webglLost=false
 const adaptiveGraphics=createAdaptiveGraphics({
   onScale:nextScale=>{scale=nextScale;view.scale(scale)},
   onAutoAdjust:(reason)=>{
     if(!model.video.autoMode)return
     const order=['ultra','high','medium','low']
     const idx=order.indexOf(model.video.preset)
     if(idx>=0&&idx<order.length-1){
       options.preset(order[idx+1],true)
     }
   },
   onContextLost:()=>{
     webglLost=true
     try{fx.clear();debris.reset()}catch{}
     notify('WebGL context lost  /  Restoring graphics...',2.6)
   },
   onContextRestored:()=>{
     webglLost=false
     lastVideo='';graphics(model.video)
     notify('Graphics restored',1.8)
   }
 })
 adaptiveGraphics.bindContextGuard(canvas)
 function graphics(v){
   const key=JSON.stringify({...v,meter:false})
   if(lastVideo===key)return
   lastVideo=key
   scale=1;since=frameCount=recovery=0
   adaptiveGraphics.reset(1)
   view.configure(v)
   fx.quality(v.preset);hero.quality?.(v.preset)
   if(mode==='pause')view.render(time,pos,0,0,vel)
 }
 const options=makeOptions({model,sound,graphics,muted:syncMute,
   onPreset:()=>syncQualityBtn(),
   meter:on=>{meter.hidden=!on;msTotal=frames=0},
   before:()=>{if(mode==='play')pause();clearKeys()}})
 const pad=gamepad32({mode:()=>mode,riding:()=>!!pier.riding,dead:()=>actions.dead,
   overview:()=>bay.isOverview,pause,rotate:angle=>{displayYaw+=angle},aim:lookMove,shoot:shootButton,
   options:()=>model.controls,changed:(label,family)=>options.connection(label,family)})
 touch=touch33({canvas,mode:()=>mode,aim:lookMove,shoot:shootButton,pause,
   riding:()=>!!pier.riding,dead:()=>actions.dead,options:()=>model.controls})
 graphics(model.video)
 const savedSlot=loadSavedSuitSlot(PLAYABLE)
 setSuit(Math.max(0,PLAYABLE.indexOf(savedSlot)),true);menu()
 pose(.8);cameraFrame(.01);view.showcase(bay.scene)
 function preflight(){
   return view.warm?.(hero.root,()=>mode==='home',deck,
     ()=>touch.enabled?[]:[deckFight.preflight(),...invasion.prepare()])
 }
 if(!stepping)setTimeout(()=>{if(mode==='home')preflight()},3200)
 bootStep(100,'Ready')
 if(bootBox)bootBox.hidden=true
 by('start').disabled=false;by('start').firstElementChild.textContent='Free flight'
 document.body.dataset.mode=mode
 function drawMeter(dt){
   if(meter.hidden)return
   if(mode==='pause'||document.hidden){frames=msTotal=0;meter.textContent='PAUSED';return}
   msTotal+=dt*1000;frames++
   if(msTotal<500)return
   const ms=msTotal/frames
   const info=view.renderer.info
   const heapMb=performance?.memory?.usedJSHeapSize?Math.round(performance.memory.usedJSHeapSize/1048576):null
   const extra=perfMode?`<span>Calls ${info.render.calls} · Geo ${info.memory.geometries} · Tex ${info.memory.textures}${heapMb!=null?' · '+heapMb+'MB':''}</span>`:''
   if(perfMode&&(info.memory.geometries>1200||info.memory.textures>320||(heapMb&&heapMb>550))){
     console.warn('[AEGIS Perf Warning] High resource usage:',{geo:info.memory.geometries,tex:info.memory.textures,heapMb})
   }
   meter.innerHTML='<strong>'+Math.round(1000/ms)+' FPS</strong><span>'+ms.toFixed(1)+' ms</span><span>'+canvas.width+' × '+canvas.height+'</span>'+extra
   frames=msTotal=0
 }
 let prev=null,shadowCooldown=0,camWallDist=5.3,simTick=0
 function frame(stamp){
   try{
   if(prev===null)prev=stamp
   const raw=clamp((stamp-prev)*.001,0,.05);prev=stamp
   if(webglLost)return
   pad.poll(raw)
   drawMeter(raw)
   if(!stepping&&mode==='play'&&model.video.adaptive&&!document.hidden&&(model.video.autoMode||model.video.preset==='low'||model.video.preset==='medium')){
     const minRes=getPresetBudget(model.video.preset).adaptiveFloor||52
     const floorRatio=Math.min(1,minRes/Math.max(40,model.video.resolution))
     scale=adaptiveGraphics.sample(raw,{active:true,video:model.video,floorRatio})
     lastfps=adaptiveGraphics.fps
   }
   // Cap simulation step to 50 ms; apply subtle cinematic slow-motion (0.55x) during Iron Man armor assembly,
   // restoring 1.0x normal gameplay speed automatically as soon as suit-up completes!
   const cineSlow=(mode==='play'&&tonyArmor?.animating)?.55:1
   const dt=Math.min(.05,Math.max(.0001,raw))*(stutter>0?.11:cineSlow)
   if(mode==='play')stutter=Math.max(0,stutter-raw)
   if(shadowCooldown>0)shadowCooldown=Math.max(0,shadowCooldown-raw)
   if(mode!=='pause'){
     time+=dt
     const lightCpu=model.video.preset==='low'||touch?.enabled
     const offCityMission=mode==='play'&&!!(missions?.active&&!missions.inCity)
     if(mode==='play'&&!offCityMission)districts.update(dt,pos,!missions?.active&&!invasion?.active)
     if(mode==='play'&&!offCityMission&&(!lightCpu||Math.hypot(pos.x-858,pos.z+1116)<650))works30.update(dt)
     const nearRides=mode==='play'&&!offCityMission&&!pier.riding&&pier.near(pos)
     if(mode==='play'&&!offCityMission&&!nearRides&&(!lightCpu||Math.hypot(pos.x-820,pos.z-250)<750))pier.update(dt,pos,+view.dusk)
     if(pier.riding){
       carrier.update(dt,pos,false);deckFight.update(dt,pos)
       const end=pier.seat(dt,camera)
       const speed=Math.min(45,camera.position.distanceTo(pos)/Math.max(dt,.001))
       pos.copy(camera.position)
       city.update(dt,time,land.ground);crowd.update(dt,pos,land.ground);pier.drawGuests(pos,camera)
       port.update(dt,pos,vel,false);debris.update(dt,camera)
       if(blocks.update(dt))view.shadow()
       sound.update(false,speed,0,true,{altitude:pos.y,suit,grounded:false,ride:pier.riding})
       view.render(time,pos,0,0,vel)
       if(end)leaveRide()
       return
     }
     if(mode==='play'){
       const stepState={kit,flying,beam:rmb,yaw,pitch}
       gear.tick(dt);projectiles.update(dt);stormbreaker.update(dt)
       mark50Nano.update(dt,(suit===MARK50_SUIT||suit===MARK50_NANO_SUIT)&&!avengerCtrl.isCustomHero)
       ironmanCharge.update(dt,pos,vel,(ny,np,alpha=1)=>{
         const dy=Math.atan2(Math.sin(ny-yaw),Math.cos(ny-yaw))
         yaw+=dy*alpha
         pitch=pitch+(np-pitch)*alpha
       })
       actions.update(dt,stepState);yaw=stepState.yaw;pitch=stepState.pitch
       let left=dt,subCount=0
       const maxSubs=nearRides?3:(lightCpu?2:3)
       const maxStep=nearRides?1/100:(lightCpu?1/40:1/60)
       while(left>1e-6&&subCount<maxSubs){
         const step=(subCount===maxSubs-1||left-maxStep<.002)?left:Math.min(left,maxStep)
         subCount++
         if(nearRides){
           pier.update(step,pos,+view.dusk)
           pier.separate(pos,vel)
         }
         carrier.update(step,pos,!flying&&landed)
         motion(step)
         if(nearRides&&pier.separate(pos,vel))pos.y=Math.max(pos.y,land.ground(pos.x,pos.z)+.021)
         left-=step
       }
       if(!actions.dead){
         deckFight.update(dt,pos)
         helicarrierDefense?.update?.(dt,pos,missions.active?missions.world.units:null)
         if(invasion.active)invasion.update(dt,pos)
         if(missions.active){try{missions.update(dt,pos,{flying,vel,boost,landed})}catch(err){console.warn('[AEGIS Guard] Mission frame recovered:',err)}}
   try{armanCombat.update(dt)}catch(err){console.warn('[AEGIS Guard] Combat frame recovered:',err)}
         if(avengerCtrl.active)avengerCtrl.update(dt,pos,{speed:vel.length(),flying,airborne:!landed&&!flying,vy:vel.y,yaw,sprint})
         interiors?.update(dt,pos,time)
       }
       if(externalFight()!==encounterVisible){
         encounterVisible=!encounterVisible
         document.body.classList.toggle('encounter33',encounterVisible)
       }
       shakeTime+=dt;shake*=Math.exp(-dt*5.5);glare*=Math.exp(-dt*5)
     }
     port.update(dt,pos,vel,flying,!flying&&landed)
     port.separate(pos,vel)
     scene.userData.classicFlight=mode==='play'&&!invasion.active&&!course.active&&!actions.incidents.active
     pose(dt);if(mode==='play'){const wb=tonyWallBump;tonyWallBump=0;tonyArmor?.update?.(Math.min(.05,Math.max(.0001,raw)),time,{speed:Math.hypot(vel.x,vel.z),vx:vel.x,vz:vel.z,yaw,forward:(pressed('KeyW')?1:0)-(pressed('KeyS')?1:0),side:(pressed('KeyD')?1:0)-(pressed('KeyA')?1:0),vy:vel.y,landed,sprint:pressed('ShiftLeft','ShiftRight'),flying,wallBump:wb})}cameraFrame(Math.min(.05,Math.max(.0001,raw)))
     targetLock?.update(camera,eye(),mode==='play'&&!actions.dead&&!pier.riding)
     const showMap=mode==='play'&&!pier.riding
     minimap.setVisible(showMap)
     if(showMap)minimap.update(dt,pos.x,pos.z,yaw)
     if(mode==='play'){
       actions.render(dt,yaw);if(!actions.dead)activateRift(dt);shoot();gear.draw();fallingGrab.update(dt,yaw);course.update(dt,eye(),camera,notify,sound.click);hud(dt);rideInfo()
     }else{
       view.showcase(bay.scene)
       return
     }
     try{fx.update(dt,camera,boost)}catch(err){console.warn('[AEGIS Guard] FX recovered:',err)}
     try{launchBay.update(dt)}catch(err){console.warn('[AEGIS Guard] LaunchBay recovered:',err)}
     try{const wIn=!missions?.active||missions.inCity?land.ground.isWater(pos.x,pos.z)&&!districts.isLand(pos.x,pos.z):false;underwaterWorld.update(dt,pos,camera.position,land.ground(pos.x,pos.z),wIn,vel.length(),time)}catch(err){console.warn('[AEGIS Guard] Underwater recovered:',err)}
     if(flying&&pos.y<10&&vel.lengthSq()>34*34&&time-lastGust>.18){
       crowd.alarm(pos,14);pier.alarm(pos,14);lastGust=time
     }
     simTick++
     if(!offCityMission&&(!lightCpu||(simTick&1)===0)){try{city.update(lightCpu?dt*2:dt,time,land.ground,pos,vel)}catch(err){console.warn('[AEGIS Guard] City recovered:',err)}}
     if(!offCityMission&&(!lightCpu||(simTick%3)===1)){try{crowd.update(lightCpu?dt*3:dt,pos,land.ground);if(!lightCpu||Math.hypot(pos.x-820,pos.z-250)<700)pier.drawGuests(pos,camera)}catch{}}
     try{if(!offCityMission&&blocks.update(dt)&&shadowCooldown<=0){view.shadow();shadowCooldown=.085}}catch(err){console.warn('Building update recovered:',err)}
     stats.update(dt,flying,landed,port.carry)
     try{debris.update(dt,camera)}catch(err){console.warn('Debris update recovered:',err)}
     sound.update(flying,vel.length(),boost,mode==='play',{spill:works30.flood.open?Math.max(0,1-Math.hypot(pos.x-858,pos.z+1116)/260):0,laser:rmb&&suit!==26&&actions.canFire,pulse:lmb&&!rmb&&actions.canFire,flame:actions.state.action==='flame',stride:hero.stridePhase,drift:aero.drift,dive:+diving,roll:aero.roll,turn,grounded:landed,suit,altitude:pos.y,action:actions.state.action,vertical:vel.y,charge:Math.max(deckLoad,Math.min(1,preload/.105)),cover:roofTone,glide:wingCarry,runway:launchAssist&&pressed('ShiftLeft','ShiftRight')&&pressed('KeyW')})
     view.render(time,pos,Math.min(1,vel.length()/110),turn,vel)
   }
   }catch(err){
     __telemetry.errors++;__telemetry.lastErr=err?.message||String(err)
     console.warn('[AEGIS Guard] Frame recovered:',err)
   }finally{
     if(!stepping)requestAnimationFrame(frame)
   }
 }
 addEventListener('resize',()=>{if(mode==='pause')view.render(time,pos)})
// Mobile Stability Guards (iOS Safari & Android Chrome): prevent edge-swipe auto-back, pull-to-refresh, and uncaught crashes!
const __telemetry={fps:60,errors:0,lastErr:null,mobile:/iPhone|iPad|iPod|Android/i.test(navigator.userAgent||'')}
if(DEBUG)window.__AEGIS_TELEMETRY=__telemetry
addEventListener('touchstart',e=>{
  if(mode!=='play'||!e.touches?.length)return
  if(e.target instanceof HTMLElement&&e.target.closest('button,input,select,a'))return
  const x=e.touches[0].clientX
  if(x<36||x>innerWidth-36)e.preventDefault()
},{passive:false})
addEventListener('error',e=>{__telemetry.errors++;__telemetry.lastErr=e.message;if(DEBUG)console.warn('[AEGIS Guard] Recovered runtime error:',e.message)})
addEventListener('unhandledrejection',e=>{__telemetry.errors++;__telemetry.lastErr=String(e.reason);if(DEBUG)console.warn('[AEGIS Guard] Recovered rejection:',e.reason);e.preventDefault()})
 if(DEBUG)window.pilot={missions,launchMission,launchAgeOfUltron,avengerSelect,avengerCtrl,interiors,tonyArmor,helicarrierDefense,stormbreaker,mark50Nano,ironmanCharge,targetLock,adaptiveGraphics,gpuProbe,chargeIronMan,throwStormbreaker,heavyStormbreaker,preflight,touch,carrier,deckFight,invasion,visitMeridian,sound,options,pad,fx,projectiles,works30,pier,stats,acro,bay,launchBay,fallingGrab,port,actions,setSuit:(slot,init)=>setSuit(Math.max(0,PLAYABLE.indexOf(slot)),init),city,crowd,aero,menu,land,blocks,debris,hero,view,course,keys,pos,vel,reset,trace,breakAt,play,pause,pose,motion,cameraFrame,shoot,step(sec){frame(prev+sec*1000)},
  look(a,b){yaw=a;pitch=b}, setFly(v){flying=v},state:()=>({mode,suit,dusk:view.dusk,wingCarry,launchAssist,kneel,flare,brace,glideAge,glidePose,glidePrep,glideSide,combat:actions.stats(),equipment:gear.stats(),hitCount,drift:aero.drift,roll:aero.roll,flip:aero.flip,spring:aero.rebound,arrest:aero.settle,brakeAge:aero.phase,carve:aero.carve,slip:aero.slip,surge:aero.front.gain,maneuver:acro.name||aero.label,position:pos.toArray(),speed:vel.length(),flying,landed,power,boost,shockCD,time,yaw,pitch,scale,lastfps,render:{...scene.userData.frameInfo},mem:{...view.renderer.info.memory}})}
 if(!stepping){
   // Pre-compile city shaders asynchronously only on capable desktops after menu settles
   if(!touch?.enabled&&gpuProbe?.tier!=='low')setTimeout(()=>{try{if(mode==='home'&&!bay.isOverview)view.renderer.compileAsync?.(scene,camera)}catch{}},4500)
   requestAnimationFrame(frame)
 }
 }catch(err){
   console.error('[AEGIS Boot Error]',err)
   if(bootLabel)bootLabel.textContent='Startup failed: '+(err?.message||'WebGL/asset error')
   if(bootFill)bootFill.style.background='#ff4d4d'
   if(bootRetry)bootRetry.hidden=false
   const st=by('start')?.querySelector('span')
   if(st)st.textContent='Load failed'
 }
}
launch()
