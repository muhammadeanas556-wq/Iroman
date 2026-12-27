import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {detectDeviceProfile} from './device-tier.js'

// Mobile-aware, throttled on-demand asset loader with real progress reporting,
// automatic retry, and LRU GPU disposal across mission transitions.
export const models={}
const pending=new Map(),settled=new Set(),lastUsed=new Map()
let urlMap=null,loader=null,useTick=0
const CORE=['demon','cyclops','gargoyle','lurker','brute']
const BOSS_KEYS=new Set(['doom','fireDragon','iceDragon','forestGolem','doomreaver','hellforged','malgorath','heavyTank'])

const isMobileOrLow=()=>{
 try{const p=detectDeviceProfile();return !!(p.isMobile||p.tier==='low')}catch{return false}
}
const yieldFrame=()=>new Promise(r=>{
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>r())
 else setTimeout(r,0)
})

async function getUrls(){
 if(!urlMap)urlMap=(await import('./assets37-urls.js')).default
 if(!loader)loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 return urlMap
}

function disposeSceneResources(obj){
 if(!obj)return
 obj.traverse(o=>{
  if(o.isMesh){
   o.geometry?.dispose?.()
   for(const m of [].concat(o.material||[])){
    if(!m)continue
    for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','aoMap']){
     m[k]?.dispose?.()
    }
    m.dispose?.()
   }
  }
 })
}

// Evict ALL unused mission GLBs from previous missions on mobile/low-RAM devices so
// entering or switching missions NEVER accumulates GPU memory or crashes iPhone Safari.
export function evictUnusedMissionAssets(keepKeys=[]){
 const keep=new Set(keepKeys||[])
 const cachedKeys=Object.keys(models).filter(k=>!keep.has(k))
 if(!cachedKeys.length)return 0
 const mobile=isMobileOrLow()
 // On mobile/low-end, evict all unused models; on desktop, cap cache at 14 models to prevent VRAM bloat across mission switches.
 const maxKeep=mobile?0:14
 if(!mobile&&Object.keys(models).length<=maxKeep)return 0
 cachedKeys.sort((a,b)=>(lastUsed.get(a)||0)-(lastUsed.get(b)||0))
 const toEvict=mobile?cachedKeys:cachedKeys.slice(0,Math.max(0,Object.keys(models).length-maxKeep))
 let evicted=0
 for(const k of toEvict){
  const g=models[k]
  if(g?.scene)disposeSceneResources(g.scene)
  delete models[k]
  settled.delete(k)
  pending.delete(k)
  lastUsed.delete(k)
  evicted++
 }
 return evicted
}

export function loadOne(k,{timeoutMs=35000,retries=2}={}){
 if(typeof document==='undefined'||models[k]){
  if(models[k])lastUsed.set(k,++useTick)
  return Promise.resolve(models[k]||null)
 }
 if(pending.has(k))return pending.get(k)
 const mobile=isMobileOrLow()
 const p=(async()=>{
  const urls=await getUrls()
  const u=urls[k];if(!u){settled.add(k);return null}
  let lastErr=null
  for(let attempt=0;attempt<=retries;attempt++){
   try{
    const g=await Promise.race([
     loader.loadAsync(u),
     new Promise((_,rej)=>setTimeout(()=>rej(new Error('Asset load timeout: '+k)),timeoutMs))
    ])
    const castShadow=!mobile
    g.scene.traverse(o=>{
     if(o.isMesh){
      o.castShadow=castShadow
      o.receiveShadow=!mobile
      o.frustumCulled=true
      o.visible=true
      o.geometry?.computeBoundingSphere?.()
      o.userData.sharedTemplateGeo=true
      if(mobile){
       for(const m of [].concat(o.material||[])){
        if(!m)continue
        for(const slot of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','aoMap']){
         if(m[slot])m[slot].anisotropy=1
        }
       }
      }
     }
    })
    models[k]=g
    settled.add(k)
    lastUsed.set(k,++useTick)
    return g
   }catch(e){
    lastErr=e
    if(attempt<retries)await new Promise(r=>setTimeout(r,350*(attempt+1)))
   }
  }
  console.warn('mission asset failed',k,lastErr)
  settled.add(k)
  pending.delete(k)
  return null
 })()
 pending.set(k,p)
 return p
}

export async function loadMissionAssets(keys=CORE,opts={}){
 if(typeof document==='undefined')return models
 const mobile=isMobileOrLow()
 const onProgress=opts.onProgress
 // On mobile/low-end devices, load ONLY the specific assets required by the chosen mission
 // (never preload all 5 extra CORE monsters on top of mission models — prevents iPhone Safari OOM crash!).
 const coreList=opts.includeCore===false?[]:(mobile?[]:CORE)
 const rawList=[...new Set([...coreList,...(keys||[])])]
 if(mobile)evictUnusedMissionAssets(rawList)
 const need=rawList.filter(k=>!models[k])
 const total=rawList.length
 let loaded=total-need.length
 let failed=0
 onProgress?.({loaded,total,pct:total?Math.round((loaded/total)*100):100,key:null,failed})
 if(!need.length)return models

 // Throttle concurrent GLB fetches & parses on mobile (2 at a time + frame yield) so
 // the loading UI stays silky smooth and never spikes mobile RAM!
 const concurrency=mobile?2:5
 let cursor=0
 async function worker(){
  while(cursor<need.length){
   const k=need[cursor++]
   const res=await loadOne(k)
   if(!res)failed++
   loaded++
   onProgress?.({loaded,total,pct:Math.min(100,Math.round((loaded/total)*100)),key:k,failed})
   if(mobile)await yieldFrame()
  }
 }
 await Promise.all(Array.from({length:Math.min(concurrency,need.length)},worker))
 return models
}

export const hasModel=k=>!!models[k]
export const isSettled=k=>settled.has(k)||!!models[k]
export const getAssetStats=()=>({cached:Object.keys(models).length,keys:Object.keys(models)})

// A skinned clone with its own materials, so hit flashes stay per unit (marked for clean disposal on mission exit).
export function instance(k){
 const src=models[k];if(!src)return null
 lastUsed.set(k,++useTick)
 const scene=clone(src.scene),mats=[]
 scene.traverse(o=>{
  if(o.isMesh){
   o.frustumCulled=false
   o.visible=true
   o.userData.sharedTemplateGeo=true
   o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()
   o.userData.clonedMats=true
   for(const m of [].concat(o.material)){
    if(!m)continue
    m.depthWrite=true;m.depthTest=true
    if(m.opacity>=0.95)m.transparent=false
    if('emissive' in m){m.emissive=new T.Color(0xff7a3a);m.emissiveIntensity=0}
    mats.push(m)
   }
  }
 })
 return {scene,mats,clips:src.animations}
}
export const plain=k=>{
 if(!models[k])return null
 lastUsed.set(k,++useTick)
 const sc=clone(models[k].scene)
 sc.traverse(o=>{if(o.isMesh)o.userData.sharedTemplateGeo=true})
 return sc
}
