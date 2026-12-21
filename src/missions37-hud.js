import {Vector3} from 'three'

// DOM layer for the mission framework. It is created lazily and only touches
// the document when one exists, so the logic modules also run under Node.
export function missionHud(camera){
 if(typeof document==='undefined'||!camera)return null
 const root=document.createElement('div')
 root.id='ms37';root.hidden=true
 root.innerHTML=`
  <section class="ms-card ms-intro" hidden><span></span><h2></h2><p></p><small></small></section>
  <aside class="ms-panel" hidden><div class="ms-head"><span></span><b></b></div><div class="ms-section-label">PRIMARY OBJECTIVES</div><ul class="ms-main"></ul><button type="button" class="ms-side-toggle" aria-expanded="false">+ SECONDARY OBJECTIVES <span></span></button><ul class="ms-side" hidden></ul></aside>
  <div class="ms-prompt" hidden></div>
  <div class="ms-alert" hidden></div>
  <div class="ms-boss" hidden><span></span><i><u></u></i><small></small></div>
  <section class="ms-card ms-result" hidden><span></span><h2></h2><dl></dl><p></p><nav></nav></section>
  <section class="ms-select" hidden><div><h2>Missions</h2><p>Choose an operation.</p><ol></ol><button type="button" class="ms-close">Back</button></div></section>`
 document.body.appendChild(root)
 const q=s=>root.querySelector(s)
 const intro=q('.ms-intro'),panel=q('.ms-panel'),prompt=q('.ms-prompt'),alertEl=q('.ms-alert'),boss=q('.ms-boss')
 const sideToggle=q('.ms-side-toggle')
 const result=q('.ms-result'),select=q('.ms-select'),mainList=q('.ms-main'),sideList=q('.ms-side')
 const marks=Array.from({length:6},()=>{
  const m=document.createElement('div');m.className='ms-mark';m.hidden=true
  m.innerHTML='<i></i><span></span>';root.appendChild(m);return m
 })
 const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
 const p=new Vector3()
 let rows=new Map(),introTimer=0,bossLast='',sideExpanded=false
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
  result.hidden=true;select.hidden=true;boss.hidden=true;bossLast='';sideExpanded=false
  sideToggle.setAttribute('aria-expanded','false')
  text(intro.children[0],'MISSION '+String(index+1).padStart(2,'0'))
  text(intro.children[1],def.title);text(intro.children[2],def.briefing)
  text(intro.children[3],def.location)
  intro.hidden=false;introTimer=0
  document.body.classList.add('ms37-on')
 }
 function paint(state){
  // state: {phaseLabel,time,objectives,prompt,alert,boss,marks,eye}
  panel.hidden=false
  text(panel.firstElementChild.children[0],'OBJECTIVES  /  '+state.phaseLabel)
  const t=Math.floor(state.time);text(panel.firstElementChild.children[1],Math.floor(t/60)+':'+String(t%60).padStart(2,'0'))
  for(const o of state.objectives)row(o.kind==='main'?mainList:sideList,o)
  const hasSide=state.objectives.some(o=>o.kind!=='main'&&!o.hidden)
  sideToggle.hidden=!hasSide
  sideList.hidden=!hasSide||!sideExpanded
  sideToggle.setAttribute('aria-expanded',String(sideExpanded))
  text(sideToggle.firstChild,'')
  sideToggle.firstChild.textContent=(sideExpanded?'− ':'+ ')+'SECONDARY OBJECTIVES'
  const sideCount=state.objectives.filter(o=>o.kind!=='main'&&!o.hidden).length
  text(sideToggle.lastElementChild,String(sideCount))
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
   if(introTimer>state.introSeconds){intro.hidden=true}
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
  text(result.children[0],state.success?'MISSION COMPLETE':'MISSION FAILED')
  text(result.children[1],state.title)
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
 function list(entries,onPick,onClose){
  const ol=select.querySelector('ol');ol.textContent=''
  entries.forEach((e,i)=>{
   const li=document.createElement('li');li.dataset.locked=e.locked?'1':'0'
   li.innerHTML='<b></b><div><strong></strong><small></small></div><em></em>'
   li.children[0].textContent=String(i+1).padStart(2,'0')
   li.querySelector('strong').textContent=e.title
   li.querySelector('small').textContent=e.locked?'Locked  /  Complete the previous mission':e.location
   li.lastElementChild.textContent=e.best?e.best:''
   if(!e.locked){li.tabIndex=0;li.onclick=()=>{select.hidden=true;onPick(e.id)}}
   ol.appendChild(li)
  })
  root.hidden=false;select.hidden=false
  select.querySelector('.ms-close').onclick=()=>{select.hidden=true;if(!document.body.classList.contains('ms37-on'))root.hidden=true;onClose?.()}
 }
 sideToggle.addEventListener('click',()=>{
  sideExpanded=!sideExpanded
  sideList.hidden=!sideExpanded
  sideToggle.setAttribute('aria-expanded',String(sideExpanded))
  sideToggle.firstChild.textContent=(sideExpanded?'− ':'+ ')+'SECONDARY OBJECTIVES'
 })
 function clear(){
  root.hidden=true;intro.hidden=panel.hidden=prompt.hidden=alertEl.hidden=boss.hidden=result.hidden=select.hidden=true
  for(const m of marks)m.hidden=true
  document.body.classList.remove('ms37-on')
 }
 return {begin,paint,finish,list,clear,get open(){return !select.hidden},root,
  dispose(){root.remove()}}
}
