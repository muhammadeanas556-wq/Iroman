import {Vector3} from 'three'

// DOM layer for the mission framework. It is created lazily and only touches
// the document when one exists, so the logic modules also run under Node.
export function missionHud(camera){
 if(typeof document==='undefined'||!camera)return null
 const root=document.createElement('div')
 root.id='ms37';root.hidden=true
 root.innerHTML=`
  <section class="ms-card ms-intro" hidden>
   <span class="ms-intro-kicker"></span>
   <h2 class="ms-intro-title"></h2>
   <div class="ms-intro-main"><strong>MAIN OBJECTIVE</strong><b class="ms-intro-headline"></b></div>
   <p class="ms-intro-desc"></p>
   <ul class="ms-intro-sec"></ul>
   <small class="ms-intro-loc"></small>
  </section>
  <aside class="ms-panel" hidden><div class="ms-head"><span></span><b></b></div><div class="ms-primary-lbl">MAIN TARGET</div><ul class="ms-main"></ul><div class="ms-side-lbl" hidden>SECONDARY</div><ul class="ms-side"></ul></aside>
  <div class="ms-jarvis" hidden><i>JARVIS</i><span></span></div>
  <div class="ms-prompt" hidden></div>
  <div class="ms-alert" hidden></div>
  <div class="ms-boss" hidden><span></span><i><u></u></i><small></small></div>
  <section class="ms-card ms-result" hidden><span></span><h2></h2><div class="ms-unlock-banner" hidden><strong>NEW MISSION UNLOCKED</strong><span></span></div><dl></dl><p></p><nav></nav></section>
  <section class="ms-loading" hidden role="status" aria-live="polite">
   <div class="ms-load-box">
    <span class="ms-load-kicker">PREPARING MISSION</span>
    <h2 class="ms-load-title">Loading Mission</h2>
    <div class="ms-load-bar"><i></i></div>
    <div class="ms-load-meta"><small class="ms-load-stage">Preparing Mission</small><b class="ms-load-pct">0%</b></div>
    <p class="ms-load-err" hidden></p>
    <div class="ms-load-actions" hidden><button type="button" class="primary ms-load-retry">Retry</button><button type="button" class="ms-load-cancel">Back</button></div>
   </div>
  </section>
  <section class="ms-select" hidden><div><div class="ms-select-head"><div><h2>Missions</h2><p class="ms-select-sub">Choose an operation.</p></div></div><ol></ol><div class="ms-brief" hidden><span class="ms-brief-kicker"></span><h3 class="ms-brief-title"></h3><small class="ms-brief-loc"></small><p class="ms-brief-desc"></p><ul class="ms-brief-objs"></ul><div class="ms-brief-actions"><button type="button" class="ms-brief-back">All Missions</button><button type="button" class="primary ms-brief-deploy">Deploy Mission</button></div></div><div class="ms-select-foot"><button type="button" class="ms-close">Back</button><button type="button" class="ms-cheat-toggle" aria-expanded="false">Cheat Code</button></div><form class="ms-cheat-form" hidden><input type="text" class="ms-cheat-input" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="text" enterkeyhint="go" placeholder="Enter cheat code" aria-label="Cheat code"><button type="submit" class="primary ms-cheat-submit">Apply</button><small class="ms-cheat-msg" role="status" aria-live="polite"></small></form></div></section>`
 document.body.appendChild(root)
 const q=s=>root.querySelector(s)
 const intro=q('.ms-intro'),panel=q('.ms-panel'),prompt=q('.ms-prompt'),alertEl=q('.ms-alert'),boss=q('.ms-boss'),jarvisEl=q('.ms-jarvis'),sideLbl=q('.ms-side-lbl')
 const introKicker=q('.ms-intro-kicker'),introTitle=q('.ms-intro-title'),introHeadline=q('.ms-intro-headline'),introDesc=q('.ms-intro-desc'),introSec=q('.ms-intro-sec'),introLoc=q('.ms-intro-loc')
 const result=q('.ms-result'),unlockBanner=q('.ms-unlock-banner'),select=q('.ms-select'),selectSub=q('.ms-select-sub'),mainList=q('.ms-main'),sideList=q('.ms-side')
 const briefBox=q('.ms-brief'),briefKicker=q('.ms-brief-kicker'),briefTitle=q('.ms-brief-title'),briefLoc=q('.ms-brief-loc'),briefDesc=q('.ms-brief-desc'),briefObjs=q('.ms-brief-objs'),briefBack=q('.ms-brief-back'),briefDeploy=q('.ms-brief-deploy')
 const cheatToggle=q('.ms-cheat-toggle'),cheatForm=q('.ms-cheat-form'),cheatInput=q('.ms-cheat-input'),cheatMsg=q('.ms-cheat-msg')
 const LOCK_SVG='<svg class="ms-ico ms-ico-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
 const CHECK_SVG='<svg class="ms-ico ms-ico-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
 const loading=q('.ms-loading'),loadKicker=q('.ms-load-kicker'),loadTitle=q('.ms-load-title'),loadFill=q('.ms-load-bar i'),loadStage=q('.ms-load-stage'),loadPct=q('.ms-load-pct'),loadErr=q('.ms-load-err'),loadActs=q('.ms-load-actions'),loadRetry=q('.ms-load-retry'),loadCancel=q('.ms-load-cancel')
 const marks=Array.from({length:3},()=>{
  const m=document.createElement('div');m.className='ms-mark';m.hidden=true
  m.innerHTML='<i></i><span></span>';root.appendChild(m);return m
 })
 panel.firstElementChild.onclick=()=>{panel.dataset.min=panel.dataset.min==='1'?'0':'1'}
 const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
 const p=new Vector3()
 let rows=new Map(),introTimer=0,bossLast=''
 function row(list,o){
  let li=rows.get(o.id)
  if(!li){
   li=document.createElement('li');li.innerHTML='<i></i><span></span><em></em>'
   list.appendChild(li);rows.set(o.id,li)
  }
  li.hidden=!!o.hidden
  li.dataset.state=o.failed?'failed':o.done?'done':'open'
  text(li.children[1],o.text)
  text(li.children[2],o.max>1&&!o.done?o.count+' / '+o.max:'')
 }
 function begin(def,index){
  root.hidden=false;rows=new Map();mainList.textContent=sideList.textContent=''
  result.hidden=true;select.hidden=true;boss.hidden=true;bossLast=''
  const mainObjs=(def.objectives||[]).filter(o=>(o.kind||'main')==='main'&&!o.hidden)
  const sideObjs=(def.objectives||[]).filter(o=>o.kind==='side'&&!o.hidden)
  text(introKicker,'MISSION '+String(index+1).padStart(2,'0')+'  ·  BRIEFING')
  text(introTitle,def.title)
  text(introHeadline,mainObjs[0]?.text||def.title)
  text(introDesc,def.briefing||def.location||'')
  introSec.textContent=''
  for(const o of sideObjs.slice(0,3)){
   const li=document.createElement('li');li.textContent='• '+o.text;introSec.appendChild(li)
  }
  introSec.hidden=!sideObjs.length
  text(introLoc,def.location||'')
  intro.hidden=false;introTimer=0
  document.body.classList.add('ms37-on')
 }
 let jarvisTimer=0
 function sayJarvis(msg,sec=4.2){
  if(!jarvisEl||!msg)return
  text(jarvisEl.lastElementChild,msg)
  jarvisEl.hidden=false
  jarvisTimer=sec
 }
 function paint(state){
  // state: {phaseLabel,time,objectives,prompt,alert,boss,marks,eye}
  panel.hidden=false
  text(panel.firstElementChild.children[0],state.phaseLabel||'OBJECTIVES')
  const t=Math.floor(state.time);text(panel.firstElementChild.children[1],Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  for(const o of state.objectives)row(o.kind==='main'?mainList:sideList,o)
  const hasSide=state.objectives.some(o=>o.kind!=='main'&&!o.hidden)
  sideList.hidden=!hasSide
  if(sideLbl)sideLbl.hidden=!hasSide
  if(jarvisEl&&!jarvisEl.hidden){
   jarvisTimer-=state.dt||0.016
   if(jarvisTimer<=0)jarvisEl.hidden=true
  }
  if(state.prompt){prompt.hidden=false;text(prompt,state.prompt)}else prompt.hidden=true
  if(state.alert){alertEl.hidden=false;text(alertEl,state.alert.text);alertEl.dataset.level=state.alert.level}else alertEl.hidden=true
  if(state.boss){
   boss.hidden=false
   text(boss.children[0],state.boss.name)
   boss.children[1].firstElementChild.style.width=(100*Math.max(0,state.boss.hp)).toFixed(1)+'%'
   text(boss.children[2],state.boss.hint||'')
   boss.dataset.phase=state.boss.phase??1
  }else boss.hidden=true
  if(!intro.hidden){
   introTimer+=state.dt
   if(introTimer>Math.max(5.0,Math.min(7.5,(state.introSeconds||3)+3.0))){intro.hidden=true}
  }
  // Project waypoints. Off-screen ones clamp to the edge.
  for(let i=0;i<marks.length;i++){
   const m=marks[i],w=state.marks[i]
   if(!w){m.hidden=true;continue}
   p.copy(w.pos);const dist=p.distanceTo(state.eye)
   p.project(camera)
   if(!Number.isFinite(p.x+p.y)){m.hidden=true;continue}
   const back=p.z>1
   let x=back?-p.x:p.x,y=back?-p.y:p.y
   if(back&&!x&&!y)x=1
   const limit=Math.max(1,Math.abs(x)/.9,Math.abs(y)/.78)
   m.hidden=false
   m.dataset.kind=w.kind||'main'
   m.dataset.edge=limit>1||back?'1':'0'
   m.style.left=(50+50*x/limit)+'%'
   m.style.top=(50-50*y/limit)+'%'
   text(m.lastElementChild,(w.label?w.label+'  ':'')+Math.round(dist)+' m')
  }
 }
 function finish(state,buttons){
  intro.hidden=true;boss.hidden=true;prompt.hidden=true;alertEl.hidden=true
  for(const m of marks)m.hidden=true
  result.dataset.outcome=state.success?'win':'loss'
  text(result.children[0],state.success?'MISSION COMPLETED':'MISSION FAILED')
  text(result.children[1],state.title)
  if(state.success&&state.unlockedNext){
   unlockBanner.hidden=false
   text(unlockBanner.lastElementChild,'Mission '+String(state.unlockedNext.number).padStart(2,'0')+' — '+state.unlockedNext.title)
  }else{
   unlockBanner.hidden=true
  }
  const dl=result.querySelector('dl');dl.textContent=''
  for(const [k,v] of state.stats){
   const d=document.createElement('div');d.innerHTML='<dt></dt><dd></dd>'
   d.children[0].textContent=k;d.children[1].textContent=v;dl.appendChild(d)
  }
  text(result.querySelector('p'),state.note||'')
  const nav=result.querySelector('nav');nav.textContent=''
  for(const b of buttons){
   const el=document.createElement('button');el.type='button';el.textContent=b.label
   if(b.primary)el.className='primary'
   el.onclick=b.run;nav.appendChild(el)
  }
  result.hidden=false
 }
 function list(entries,onPick,onClose,opts={}){
  const ol=select.querySelector('ol');ol.textContent=''
  ol.hidden=false;briefBox.hidden=true
  const doneCount=entries.filter(e=>e.completed).length
  text(selectSub,`Campaign Progress: ${doneCount} / ${entries.length} Operations Completed`+(opts.cheatUnlocked?'  ·  All Unlocked':''))
  function showBriefing(e){
   ol.hidden=true;briefBox.hidden=false
   text(briefKicker,'OPERATION '+String(e.number).padStart(2,'0')+(e.completed?'  ·  COMPLETED':''))
   text(briefTitle,e.title)
   text(briefLoc,e.location||'')
   text(briefDesc,e.briefing||'')
   briefObjs.textContent=''
   for(const obj of (e.objectives||[])){
    const item=document.createElement('li')
    item.dataset.kind=obj.kind||'main'
    item.textContent=(obj.kind==='side'?'[BONUS] ':'[PRIMARY] ')+obj.text
    briefObjs.appendChild(item)
   }
   briefDeploy.onclick=()=>{select.hidden=true;ol.hidden=false;briefBox.hidden=true;onPick(e.id)}
   briefBack.onclick=()=>{briefBox.hidden=true;ol.hidden=false}
  }
  entries.forEach((e,i)=>{
   const num=e.number??(i+1)
   const status=e.status||(e.locked?'locked':e.completed?'completed':'unlocked')
   const li=document.createElement('li')
   li.dataset.id=e.id
   li.dataset.locked=e.locked?'1':'0'
   li.dataset.status=status
   li.setAttribute('aria-disabled',e.locked?'true':'false')
   li.innerHTML='<b></b><div class="ms-meta"><strong></strong><small></small></div><div class="ms-state"></div>'
   li.children[0].textContent=String(num).padStart(2,'0')
   li.querySelector('strong').textContent=e.title
   li.querySelector('small').textContent=e.locked?'Complete Previous Mission to Unlock':e.location
   const st=li.querySelector('.ms-state')
   if(e.locked){
    st.innerHTML=LOCK_SVG+'<span class="ms-badge ms-badge-locked">LOCKED</span>'
   }else if(status==='completed'){
    st.innerHTML=CHECK_SVG+'<span class="ms-badge ms-badge-done">COMPLETED</span>'+(e.best?'<em class="ms-best"></em>':'')
    if(e.best)st.querySelector('.ms-best').textContent=e.best
   }else{
    st.innerHTML='<span class="ms-badge ms-badge-open">UNLOCKED</span>'
   }
   if(!e.locked){
    li.tabIndex=0
    li.setAttribute('role','button')
    const pick=()=>showBriefing(e)
    li.onclick=pick
    li.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();pick()}}
   }
   ol.appendChild(li)
  })
  cheatToggle.onclick=()=>{
   const show=cheatForm.hidden
   cheatForm.hidden=!show
   cheatToggle.setAttribute('aria-expanded',show?'true':'false')
   if(show){
    cheatMsg.textContent=''
    cheatMsg.dataset.state=''
    cheatInput.value=''
    setTimeout(()=>cheatInput.focus(),30)
   }
  }
  cheatForm.onsubmit=ev=>{
   ev.preventDefault()
   const res=opts.onCheatSubmit?opts.onCheatSubmit(cheatInput.value):false
   const ok=typeof res==='object'&&res!==null?Boolean(res.ok):Boolean(res)
   const msg=typeof res==='object'&&res!==null&&res.message?res.message:(ok?'ALL MISSIONS UNLOCKED':'Invalid cheat code')
   if(ok){
    cheatInput.value=''
    cheatInput.blur()
    cheatMsg.dataset.state='ok'
    cheatMsg.textContent=msg
   }else{
    cheatMsg.dataset.state='err'
    cheatMsg.textContent=msg
   }
  }
  root.hidden=false;select.hidden=false
  select.querySelector('.ms-close').onclick=()=>{
   cheatForm.hidden=true
   cheatToggle.setAttribute('aria-expanded','false')
   select.hidden=true
   if(!document.body.classList.contains('ms37-on'))root.hidden=true
   onClose?.()
  }
 }
 function showLoading(title,kicker='PREPARING MISSION'){
  root.hidden=false;select.hidden=true;result.hidden=true;intro.hidden=true
  loadErr.hidden=true;loadActs.hidden=true
  text(loadKicker,kicker);text(loadTitle,title||'Loading Mission')
  text(loadStage,'Preparing Mission');text(loadPct,'0%')
  loadFill.style.width='0%'
  loading.hidden=false
 }
 function updateLoading(pct,stage){
  const p=Math.max(0,Math.min(100,Math.round(pct||0)))
  loadFill.style.width=p+'%'
  text(loadPct,p+'%')
  if(stage)text(loadStage,stage)
 }
 function showLoadingError(msg,onRetry,onCancel){
  loadErr.hidden=false;loadActs.hidden=false
  text(loadErr,msg||'Failed to load mission assets. Check your connection and retry.')
  text(loadStage,'Loading Failed')
  loadRetry.onclick=()=>{loadErr.hidden=true;loadActs.hidden=true;onRetry?.()}
  loadCancel.onclick=()=>{hideLoading();onCancel?.()}
 }
 function hideLoading(){
  loading.hidden=true
  if(!document.body.classList.contains('ms37-on')&&select.hidden&&result.hidden)root.hidden=true
 }
 function clear(){
  root.hidden=true;intro.hidden=panel.hidden=prompt.hidden=alertEl.hidden=boss.hidden=result.hidden=select.hidden=loading.hidden=true
  if(jarvisEl)jarvisEl.hidden=true
  for(const m of marks)m.hidden=true
  document.body.classList.remove('ms37-on')
 }
 return {begin,paint,finish,list,clear,sayJarvis,showLoading,updateLoading,showLoadingError,hideLoading,
  get open(){return !select.hidden},get loadingOpen(){return !loading.hidden},root,
  dispose(){root.remove()}}
}
